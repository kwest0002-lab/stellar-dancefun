export interface WalletAnalyticsMetadata {
  network?: string;
  adapter?: string;
}

function emitAnalyticsEvent(name: string, detail: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function trackWalletConnected(
  address: string,
  metadata?: WalletAnalyticsMetadata,
): void {
  emitAnalyticsEvent("prism:wallet-connected", {
    address,
    ...metadata,
  });
}

export function trackWalletDisconnected(
  metadata?: WalletAnalyticsMetadata,
): void {
  emitAnalyticsEvent("prism:wallet-disconnected", {
    ...metadata,
  });
}
