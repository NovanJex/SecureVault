import { common } from '@kit.AbilityKit';
import { webview } from '@kit.ArkWeb';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { HarmonyBridgeHost, HarmonyWebProxy } from '../bridge/HarmonyBridge';

const APP_ORIGIN = 'https://securevault.local';
const LOG_DOMAIN = 0x0000;
const LOG_TAG = 'SecureVaultWeb';

function guessMimeType(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.html')) return 'text/html';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'application/javascript';
  if (lower.endsWith('.css')) return 'text/css';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.ico')) return 'image/x-icon';
  if (lower.endsWith('.woff2')) return 'font/woff2';
  if (lower.endsWith('.woff')) return 'font/woff';
  if (lower.endsWith('.wasm')) return 'application/wasm';
  return 'application/octet-stream';
}

@Entry
@Component
struct Index {
  private webController: webview.WebviewController = new webview.WebviewController();
  private abilityContext: common.UIAbilityContext | null = null;
  private bridgeHost: HarmonyBridgeHost | null = null;
  private bridgeProxy: HarmonyWebProxy | null = null;
  @StorageProp('windowInactiveTs') @Watch('onWindowInactive') windowInactiveTs: number = 0;

  aboutToAppear(): void {
    const ctx = AppStorage.get<common.UIAbilityContext>('abilityContext');
    if (ctx) {
      this.abilityContext = ctx;
      this.bridgeHost = new HarmonyBridgeHost(ctx, this.webController);
      this.bridgeProxy = this.bridgeHost.createProxy();
    }
  }

  onWindowInactive(): void {
    if (this.windowInactiveTs > 0) {
      this.webController.runJavaScript("window.dispatchEvent(new Event('blur'));").catch(() => {});
    }
  }

  private serveLocalAsset(url: string): WebResourceResponse | null {
    if (!this.abilityContext || !url.startsWith(`${APP_ORIGIN}/`)) {
      return null;
    }
    let relPath = url.slice(APP_ORIGIN.length + 1);
    const queryIdx = relPath.indexOf('?');
    if (queryIdx >= 0) relPath = relPath.slice(0, queryIdx);
    const hashIdx = relPath.indexOf('#');
    if (hashIdx >= 0) relPath = relPath.slice(0, hashIdx);
    if (!relPath || relPath === '/') relPath = 'index.html';
    if (relPath.includes('..')) {
      return null;
    }

    try {
      const bytes = this.abilityContext.resourceManager.getRawFileContentSync(`web/${relPath}`);
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const mime = guessMimeType(relPath);
      const response = new WebResourceResponse();
      response.setResponseData(buf);
      response.setResponseMimeType(mime);
      if (mime.startsWith('text/') || mime === 'application/javascript' || mime === 'application/json' || mime === 'image/svg+xml') {
        response.setResponseEncoding('utf-8');
      }
      response.setResponseCode(200);
      response.setReasonMessage('OK');
      response.setResponseHeader(
        mime === 'text/html'
          ? [
              { headerKey: 'Access-Control-Allow-Origin', headerValue: APP_ORIGIN },
              {
                headerKey: 'Content-Security-Policy',
                headerValue:
                  "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; object-src 'none'; base-uri 'self'"
              }
            ]
          : [{ headerKey: 'Access-Control-Allow-Origin', headerValue: APP_ORIGIN }]
      );
      response.setResponseIsReady(true);
      return response;
    } catch (err) {
      hilog.error(LOG_DOMAIN, LOG_TAG, 'rawfile missing: web/%{public}s err=%{public}s', relPath, JSON.stringify(err));
      const notFound = new WebResourceResponse();
      notFound.setResponseData('Not Found');
      notFound.setResponseEncoding('utf-8');
      notFound.setResponseMimeType('text/plain');
      notFound.setResponseCode(404);
      notFound.setReasonMessage('Not Found');
      notFound.setResponseIsReady(true);
      return notFound;
    }
  }

  build() {
    Column() {
      Web({ src: `${APP_ORIGIN}/index.html`, controller: this.webController })
        .width('100%')
        .height('100%')
        .backgroundColor('#F8FAFC')
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(false)
        .databaseAccess(true)
        .zoomAccess(false)
        .javaScriptProxy(
          this.bridgeProxy
            ? {
                object: this.bridgeProxy,
                name: '__HARMONY_BRIDGE__',
                methodList: ['postMessage'],
                controller: this.webController
              }
            : undefined
        )
        .onInterceptRequest((event) => {
          if (!event) {
            return null;
          }
          return this.serveLocalAsset(event.request.getRequestUrl());
        })
        .onLoadIntercept((event) => {
          const url = event.data.getRequestUrl();
          if (url.startsWith(`${APP_ORIGIN}/`)) {
            return false;
          }
          // 拦截所有非本地应用源导航（含 http/https/file/data/javascript 等），保持离线安全边界
          return true;
        })
        .onConsole((event) => {
          if (event) {
            hilog.info(LOG_DOMAIN, LOG_TAG, '[JS] %{private}s', event.message.getMessage());
          }
          return false;
        })
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#F8FAFC')
  }
}
