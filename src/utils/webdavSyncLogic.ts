export interface WebDavSnapshotLike {
  serverKey: string;
  localHash: string;
}

export type WebDavSyncDecision = "noop" | "upload" | "download" | "conflict";

/**
 * 纯函数决策 WebDAV 同步方向：
 * - 服务器无文件 → upload
 * - 服务器存在但既无 ETag 也无 Last-Modified（serverKey 为空）→ 保守视为远端可能已变更，避免静默覆盖
 */
export function decideWebDavSyncAction(params: {
  serverExists: boolean;
  serverKey: string;
  localHash: string;
  snapshot: WebDavSnapshotLike | null;
}): WebDavSyncDecision {
  const { serverExists, serverKey, localHash, snapshot } = params;
  if (!serverExists) return "upload";

  const serverChanged = !snapshot || !serverKey || serverKey !== snapshot.serverKey;
  const localChanged = !snapshot || localHash !== snapshot.localHash;

  if (!serverChanged && !localChanged) return "noop";
  if (localChanged && !serverChanged) return "upload";
  if (serverChanged && !localChanged) return "download";
  return "conflict";
}
