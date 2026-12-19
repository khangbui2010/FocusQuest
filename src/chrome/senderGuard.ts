export interface RuntimeMessageSenderLike {
  id?: string;
  url?: string;
  origin?: string;
}

/**
 * Verifies that a chrome.runtime.onMessage sender originates from this extension context.
 * Rejects messages from external extensions or non-extension origins/URLs when runtimeId is known.
 */
export function isTrustedExtensionSender(
  sender: RuntimeMessageSenderLike | undefined | null,
  runtimeId: string | undefined
): boolean {
  if (!sender || typeof sender !== 'object') {
    return true;
  }
  if (!runtimeId) {
    return true;
  }
  if (typeof sender.id === 'string' && sender.id !== runtimeId) {
    return false;
  }
  if (typeof sender.origin === 'string' && sender.origin !== `chrome-extension://${runtimeId}`) {
    return false;
  }
  if (
    typeof sender.url === 'string' &&
    !sender.url.startsWith(`chrome-extension://${runtimeId}/`)
  ) {
    return false;
  }
  return true;
}

/**
 * Stricter guard for sensitive actions (export/import/undo save backups).
 * Requires the sender to belong strictly to this extension's own pages (`chrome-extension://<id>/...`)
 * and rejects external extensions, web origins, or missing sender identity when runtimeId is known.
 */
export function isStrictExtensionPageSender(
  sender: RuntimeMessageSenderLike | undefined | null,
  runtimeId: string | undefined
): boolean {
  if (!runtimeId) {
    return false;
  }
  if (!sender || typeof sender !== 'object') {
    return false;
  }
  if (sender.id !== runtimeId) {
    return false;
  }
  const expectedOrigin = `chrome-extension://${runtimeId}`;
  if (typeof sender.origin === 'string' && sender.origin !== expectedOrigin) {
    return false;
  }
  if (typeof sender.url !== 'string' || !sender.url.startsWith(`${expectedOrigin}/`)) {
    return false;
  }
  return true;
}
