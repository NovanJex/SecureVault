import { common, bundleManager, Want } from '@kit.AbilityKit';
import { webview } from '@kit.ArkWeb';
import { pasteboard } from '@kit.BasicServicesKit';
import { picker, fileIo } from '@kit.CoreFileKit';
import { util } from '@kit.ArkTS';
import { hilog } from '@kit.PerformanceAnalysisKit';
import nativeCore from 'libsecurevault_napi.so';

const DOMAIN = 0x0000;
const TAG = 'HarmonyBridge';

interface InvokePayload {
  cmd: string;
  args?: Object;
}

interface ClipboardPayload {
  text?: string;
}

interface DialogFilter {
  name?: string;
  extensions?: string[];
}

interface SaveDialogPayload {
  filters?: DialogFilter[];
  defaultPath?: string;
}

interface OpenDialogPayload {
  filters?: DialogFilter[];
  multiple?: boolean;
}

interface OpenUrlPayload {
  url?: string;
}

interface ExportWriteArgs {
  path?: string;
  content?: string;
}

interface ExportReadArgs {
  path?: string;
}

interface BinaryWriteArgs {
  path?: string;
  dataB64?: string;
}

interface KdbxExportArgs {
  path?: string;
  itemsJson?: string;
  password?: string;
}

interface KdbxImportArgs {
  path?: string;
  password?: string;
}

interface OkEnvelope {
  ok: boolean;
  data?: Object | string | number | boolean | null;
  error?: string;
}

const DATA_DIR_COMMANDS: string[] = [
  'save_vault_file',
  'load_vault_file',
  'save_vault_base_file',
  'load_vault_base_file',
  'clear_vault_base_file',
  'list_vault_backups',
  'restore_vault_backup',
  'webdav_upload'
];

const CONFIG_DIR_COMMANDS: string[] = [
  'get_webdav_config',
  'save_webdav_config',
  'clear_webdav_config'
];

function makeOk(data: Object | string | number | boolean | null): string {
  const env: OkEnvelope = { ok: true, data: data };
  return JSON.stringify(env);
}

function makeErr(message: string): string {
  const env: OkEnvelope = { ok: false, error: message };
  return JSON.stringify(env);
}

function injectStringField(argsJson: string, key: string, value: string): string {
  const trimmed = argsJson.trim();
  const encodedVal = JSON.stringify(value);
  if (trimmed === '' || trimmed === '{}') {
    return `{"${key}":${encodedVal}}`;
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    // 尾插确保 serde_json 尾键优先，防止调用方传入同名路径字段覆盖沙箱目录
    const inner = trimmed.slice(1, -1).trim();
    if (inner === '') {
      return `{"${key}":${encodedVal}}`;
    }
    return `{${inner},"${key}":${encodedVal}}`;
  }
  return `{"${key}":${encodedVal}}`;
}

function escapeJsStringLiteral(value: string): string {
  return JSON.stringify(value)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function readAllBytesFromUri(uri: string): Uint8Array {
  let file: fileIo.File;
  try {
    file = fileIo.openSync(uri, fileIo.OpenMode.READ_ONLY);
  } catch (err) {
    throw new Error(`ERR_IMPORT_READ: ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    const chunks: Uint8Array[] = [];
    let totalLen = 0;
    const buf = new ArrayBuffer(65536);
    while (true) {
      let readLen = 0;
      try {
        readLen = fileIo.readSync(file.fd, buf);
      } catch (err) {
        throw new Error(`ERR_IMPORT_READ: ${err instanceof Error ? err.message : String(err)}`);
      }
      if (readLen <= 0) {
        break;
      }
      const chunk = new Uint8Array(buf.slice(0, readLen));
      chunks.push(chunk);
      totalLen += readLen;
    }
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (let i = 0; i < chunks.length; i++) {
      merged.set(chunks[i], offset);
      offset += chunks[i].length;
    }
    return merged;
  } finally {
    try {
      fileIo.closeSync(file);
    } catch (_) {
      // ignore close error
    }
  }
}

function writeAllBytesToUri(uri: string, data: Uint8Array): void {
  let file: fileIo.File;
  try {
    file = fileIo.openSync(
      uri,
      fileIo.OpenMode.WRITE_ONLY | fileIo.OpenMode.TRUNC | fileIo.OpenMode.CREATE
    );
  } catch (err) {
    throw new Error(`ERR_EXPORT_WRITE: ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
    try {
      fileIo.writeSync(file.fd, ab);
    } catch (err) {
      throw new Error(`ERR_EXPORT_WRITE: ${err instanceof Error ? err.message : String(err)}`);
    }
  } finally {
    try {
      fileIo.closeSync(file);
    } catch (_) {
      // ignore close error
    }
  }
}

function collectExtensions(filters?: DialogFilter[]): string[] {
  const exts: string[] = [];
  if (!filters) {
    return exts;
  }
  for (let i = 0; i < filters.length; i++) {
    const list = filters[i].extensions;
    if (!list) {
      continue;
    }
    for (let j = 0; j < list.length; j++) {
      const raw = list[j].trim();
      if (raw.length === 0) {
        continue;
      }
      const dotExt = raw.startsWith('.') ? raw : `.${raw}`;
      if (!exts.includes(dotExt)) {
        exts.push(dotExt);
      }
    }
  }
  return exts;
}

export class HarmonyWebProxy {
  private handler: (reqId: string, action: string, payloadJson: string) => void;

  constructor(handler: (reqId: string, action: string, payloadJson: string) => void) {
    this.handler = handler;
  }

  postMessage(reqId: string, action: string, payloadJson: string): void {
    this.handler(reqId, action, payloadJson);
  }
}

export class HarmonyBridgeHost {
  private context: common.UIAbilityContext;
  private controller: webview.WebviewController;
  private textEncoder: util.TextEncoder = new util.TextEncoder();
  private base64Helper: util.Base64Helper = new util.Base64Helper();

  constructor(context: common.UIAbilityContext, controller: webview.WebviewController) {
    this.context = context;
    this.controller = controller;
  }

  createProxy(): HarmonyWebProxy {
    return new HarmonyWebProxy((reqId: string, action: string, payloadJson: string) => {
      this.handleMessage(reqId, action, payloadJson);
    });
  }

  private reply(reqId: string, responseJson: string): void {
    const script =
      `window.__harmonyResolve && window.__harmonyResolve(${escapeJsStringLiteral(reqId)}, ${escapeJsStringLiteral(responseJson)});`;
    this.controller.runJavaScript(script).catch((err: Object) => {
      hilog.error(DOMAIN, TAG, 'runJavaScript failed: %{public}s', JSON.stringify(err));
    });
  }

  private handleMessage(reqId: string, action: string, payloadJson: string): void {
    this.dispatch(action, payloadJson)
      .then((responseJson: string) => {
        this.reply(reqId, responseJson);
      })
      .catch((err: Object) => {
        this.reply(reqId, makeErr(`ERR_HARMONY_ACTION: ${String(err)}`));
      });
  }

  private async dispatch(action: string, payloadJson: string): Promise<string> {
    switch (action) {
      case 'invoke':
        return await this.handleInvoke(payloadJson);
      case 'writeClipboard':
        return await this.handleWriteClipboard(payloadJson);
      case 'dialogSave':
        return await this.handleDialogSave(payloadJson);
      case 'dialogOpen':
        return await this.handleDialogOpen(payloadJson);
      case 'openUrl':
        return await this.handleOpenUrl(payloadJson);
      case 'getVersion':
        return this.handleGetVersion();
      default:
        return makeErr(`ERR_UNKNOWN_ACTION: ${action}`);
    }
  }

  private async handleInvoke(payloadJson: string): Promise<string> {
    const payload = JSON.parse(payloadJson) as InvokePayload;
    const cmd = payload.cmd;
    let argsJson = payload.args !== undefined ? JSON.stringify(payload.args) : '{}';

    // 鸿蒙 DocumentViewPicker 返回 file:// URI，需要经 CoreFileKit fileIo 中转
    if (cmd === 'write_export_file') {
      const args = JSON.parse(argsJson) as ExportWriteArgs;
      if (args.path && args.path.startsWith('file://')) {
        const bytes = this.textEncoder.encodeInto(args.content ?? '');
        writeAllBytesToUri(args.path, bytes);
        return makeOk(null);
      }
    } else if (cmd === 'write_binary_file') {
      const args = JSON.parse(argsJson) as BinaryWriteArgs;
      if (args.path && args.path.startsWith('file://')) {
        const bytes = this.base64Helper.decodeSync(args.dataB64 ?? '');
        writeAllBytesToUri(args.path, bytes);
        return makeOk(null);
      }
    } else if (cmd === 'read_export_file') {
      const args = JSON.parse(argsJson) as ExportReadArgs;
      if (args.path && args.path.startsWith('file://')) {
        const bytes = readAllBytesFromUri(args.path);
        const b64 = this.base64Helper.encodeToStringSync(bytes);
        const decodeArgs = `{"dataB64":${JSON.stringify(b64)}}`;
        return await nativeCore.svInvokeAsync('decode_text_bytes', decodeArgs);
      }
    } else if (cmd === 'export_kdbx') {
      const args = JSON.parse(argsJson) as KdbxExportArgs;
      if (args.path && args.path.startsWith('file://')) {
        const tmpPath = `${this.context.cacheDir}/sv_export_${Date.now()}.kdbx`;
        try {
          const rustArgs = JSON.stringify({
            path: tmpPath,
            itemsJson: args.itemsJson ?? '{}',
            password: args.password ?? ''
          });
          const resJson = await nativeCore.svInvokeAsync('export_kdbx', rustArgs);
          const parsed = JSON.parse(resJson) as OkEnvelope;
          if (!parsed.ok) {
            return resJson;
          }
          const kdbxBytes = readAllBytesFromUri(tmpPath);
          writeAllBytesToUri(args.path, kdbxBytes);
          return makeOk(null);
        } finally {
          try {
            fileIo.unlinkSync(tmpPath);
          } catch (_) {
            // ignore temp cleanup error
          }
        }
      }
    } else if (cmd === 'import_kdbx') {
      const args = JSON.parse(argsJson) as KdbxImportArgs;
      if (args.path && args.path.startsWith('file://')) {
        const tmpPath = `${this.context.cacheDir}/sv_import_${Date.now()}.kdbx`;
        try {
          const kdbxBytes = readAllBytesFromUri(args.path);
          writeAllBytesToUri(tmpPath, kdbxBytes);
          const rustArgs = JSON.stringify({
            path: tmpPath,
            password: args.password ?? ''
          });
          return await nativeCore.svInvokeAsync('import_kdbx', rustArgs);
        } finally {
          try {
            fileIo.unlinkSync(tmpPath);
          } catch (_) {
            // ignore temp cleanup error
          }
        }
      }
    }

    if (DATA_DIR_COMMANDS.includes(cmd)) {
      argsJson = injectStringField(argsJson, 'dataDir', this.context.filesDir);
    }
    if (CONFIG_DIR_COMMANDS.includes(cmd)) {
      argsJson = injectStringField(argsJson, 'configDir', this.context.filesDir);
    }

    return await nativeCore.svInvokeAsync(cmd, argsJson);
  }

  private async handleWriteClipboard(payloadJson: string): Promise<string> {
    const payload = JSON.parse(payloadJson) as ClipboardPayload;
    const text = payload.text ?? '';
    const sysBoard = pasteboard.getSystemPasteboard();
    try {
      if (text.length === 0) {
        await sysBoard.clearData();
      } else {
        const data = pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, text);
        await sysBoard.setData(data);
      }
    } catch (err) {
      return makeErr(`ERR_CLIPBOARD: ${err instanceof Error ? err.message : String(err)}`);
    }
    return makeOk(null);
  }

  private async handleDialogSave(payloadJson: string): Promise<string> {
    const payload = JSON.parse(payloadJson) as SaveDialogPayload;
    const docPicker = new picker.DocumentViewPicker(this.context);
    const saveOpts = new picker.DocumentSaveOptions();
    if (payload.defaultPath && payload.defaultPath.length > 0) {
      saveOpts.newFileNames = [payload.defaultPath];
    }
    const exts = collectExtensions(payload.filters);
    if (exts.length > 0) {
      saveOpts.fileSuffixChoices = exts;
    }
    const uris = await docPicker.save(saveOpts);
    if (!uris || uris.length === 0) {
      return makeOk(null);
    }
    return makeOk(uris[0]);
  }

  private async handleDialogOpen(payloadJson: string): Promise<string> {
    const payload = JSON.parse(payloadJson) as OpenDialogPayload;
    const docPicker = new picker.DocumentViewPicker(this.context);
    const selectOpts = new picker.DocumentSelectOptions();
    selectOpts.maxSelectNumber = 1;
    const exts = collectExtensions(payload.filters);
    if (exts.length > 0) {
      selectOpts.fileSuffixFilters = exts;
    }
    const uris = await docPicker.select(selectOpts);
    if (!uris || uris.length === 0) {
      return makeOk(null);
    }
    return makeOk(uris[0]);
  }

  private async handleOpenUrl(payloadJson: string): Promise<string> {
    const payload = JSON.parse(payloadJson) as OpenUrlPayload;
    const url = (payload.url ?? '').trim();
    if (!url.startsWith('https://') && !url.startsWith('http://')) {
      return makeErr('ERR_URL_SCHEME');
    }
    const want: Want = {
      action: 'ohos.want.action.viewData',
      entities: ['entity.system.browsable'],
      uri: url
    };
    try {
      await this.context.startAbility(want);
    } catch (err) {
      return makeErr(`ERR_OPEN_URL: ${err instanceof Error ? err.message : String(err)}`);
    }
    return makeOk(null);
  }

  private handleGetVersion(): string {
    try {
      const info = bundleManager.getBundleInfoForSelfSync(
        bundleManager.BundleFlag.GET_BUNDLE_INFO_DEFAULT
      );
      return makeOk(info.versionName || '0.0.0');
    } catch (_) {
      return makeOk('0.0.0');
    }
  }
}
