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
