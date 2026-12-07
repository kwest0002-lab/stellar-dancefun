export interface WalletAdapter {
  id: string;
  name: string;
  description: string;
  installUrl: string;
  isAvailable(): boolean;
  supportsMobile(): boolean;
  mobileDeepLink(): string | null;
  getPublicKey(): Promise<string>;
  getNetwork(): Promise<string>;
  connect(): Promise<string>;
  signTransaction(
    xdr: string,
    options?: { networkPassphrase?: string },
  ): Promise<string>;
  signMessage?(message: string): Promise<string>;
}

interface FreighterProvider {
  isConnected?: () => Promise<boolean | { isConnected: boolean }>;
  isAllowed?: () => Promise<boolean | { isAllowed: boolean }>;
  setAllowed?: () => Promise<boolean | { isAllowed: boolean }>;
  requestAccess?: () => Promise<string | { address?: string; error?: string }>;
  getAddress?: () => Promise<string | { address?: string; error?: string }>;
  getPublicKey?: () => Promise<string>;
  getNetwork?: () => Promise<
    string | { network?: string; networkPassphrase?: string; error?: string }
  >;
  getNetworkDetails?: () => Promise<{
    network?: string;
    networkPassphrase?: string;
    error?: string;
  }>;
  signTransaction?: (
    xdr: string,
    options?: { networkPassphrase?: string },
  ) => Promise<string | { signedTxXdr?: string; error?: string }>;
  signMessage?: (
    message: string,
  ) => Promise<string | { signedMessage?: string; error?: string }>;
}

interface XBullProvider {
  connect?: (options?: { canRequestPublicKey?: boolean }) => Promise<void>;
  getPublicKey?: () => Promise<string>;
  sign?: (options: { xdr: string; network?: string }) => Promise<string>;
}

type WalletWindow = Window & {
  freighterApi?: FreighterProvider;
  freighter?: FreighterProvider;
  xBullSDK?: XBullProvider;
};

const PREFERRED_ADAPTER_KEY = "preferredWalletAdapter";

function getFreighterProvider(): FreighterProvider | null {
  if (typeof window === "undefined") return null;
  const win = window as WalletWindow;
  return win.freighterApi ?? win.freighter ?? null;
}

function unwrapAddressResult(
  result: string | { address?: string; error?: string } | undefined,
): string {
  if (typeof result === "string" && result.trim()) {
    return result.trim();
  }
  if (result && typeof result === "object") {
    if (result.error) {
      throw new Error(result.error);
    }
    if (result.address && result.address.trim()) {
      return result.address.trim();
    }
  }
  throw new Error("Freighter did not return a public key.");
}

export const FreighterAdapter: WalletAdapter = {
  id: "freighter",
  name: "Freighter",
  description: "Browser extension wallet built by the Stellar Development Foundation.",
  installUrl: "https://www.freighter.app/",
  isAvailable() {
    return getFreighterProvider() !== null;
  },
  supportsMobile() {
    return false;
  },
  mobileDeepLink() {
    return null;
  },
  async getPublicKey() {
    const provider = getFreighterProvider();
    if (!provider) {
      throw new Error(
        "Freighter extension was not detected. Install Freighter to connect.",
      );
    }
    if (provider.getAddress) {
      return unwrapAddressResult(await provider.getAddress());
    }
    if (provider.getPublicKey) {
      return unwrapAddressResult(await provider.getPublicKey());
    }
    throw new Error("Freighter does not expose a silent public key reader.");
  },
  async getNetwork() {
    const provider = getFreighterProvider();
    if (!provider) {
      throw new Error("Freighter extension was not detected.");
    }
    if (provider.getNetworkDetails) {
      const details = await provider.getNetworkDetails();
      if (details.error) throw new Error(details.error);
      if (details.networkPassphrase) return details.networkPassphrase;
      if (details.network) return details.network;
    }
    if (provider.getNetwork) {
      const result = await provider.getNetwork();
      if (typeof result === "string" && result.trim()) return result.trim();
      if (result && typeof result === "object") {
        if (result.error) throw new Error(result.error);
        if (result.networkPassphrase) return result.networkPassphrase;
        if (result.network) return result.network;
      }
    }
    return "TESTNET";
  },
  async connect() {
    const provider = getFreighterProvider();
    if (!provider) {
      throw new Error(
        "Freighter extension was not detected. Install Freighter from freighter.app and refresh.",
      );
    }
    if (provider.requestAccess) {
      return unwrapAddressResult(await provider.requestAccess());
    }
    if (provider.setAllowed) {
      await provider.setAllowed();
    }
    return this.getPublicKey();
  },
  async signTransaction(xdr, options) {
    const provider = getFreighterProvider();
    if (!provider?.signTransaction) {
      throw new Error("Freighter transaction signing is unavailable.");
    }
    const result = await provider.signTransaction(xdr, options);
    if (typeof result === "string" && result.trim()) return result.trim();
    if (result && typeof result === "object") {
      if (result.error) throw new Error(result.error);
      if (result.signedTxXdr) return result.signedTxXdr;
    }
    throw new Error("Freighter did not return a signed transaction XDR.");
  },
  async signMessage(message) {
    const provider = getFreighterProvider();
    if (!provider?.signMessage) {
      throw new Error("Freighter message signing is unavailable.");
    }
    const result = await provider.signMessage(message);
    if (typeof result === "string" && result.trim()) return result.trim();
    if (result && typeof result === "object") {
      if (result.error) throw new Error(result.error);
      if (result.signedMessage) return result.signedMessage;
    }
    throw new Error("Freighter did not return a message signature.");
  },
};

export const XBullAdapter: WalletAdapter = {
  id: "xbull",
  name: "xBull",
  description: "Multi-platform Stellar wallet with browser extension and web app.",
  installUrl: "https://xbull.app/",
  isAvailable() {
    if (typeof window === "undefined") return false;
    return Boolean((window as WalletWindow).xBullSDK);
  },
  supportsMobile() {
    return true;
  },
  mobileDeepLink() {
    return "https://wallet.xbull.app";
  },
  async getPublicKey() {
    const sdk =
      typeof window !== "undefined" ? (window as WalletWindow).xBullSDK : null;
    if (!sdk?.getPublicKey) {
      throw new Error("xBull wallet extension was not detected.");
    }
    return sdk.getPublicKey();
  },
  async getNetwork() {
    return process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? "TESTNET";
  },
  async connect() {
    const sdk =
      typeof window !== "undefined" ? (window as WalletWindow).xBullSDK : null;
    if (!sdk) {
      throw new Error(
        "xBull wallet extension was not detected. Install xBull from xbull.app and refresh.",
      );
    }
    if (sdk.connect) {
      await sdk.connect({ canRequestPublicKey: true });
    }
    return this.getPublicKey();
  },
  async signTransaction(xdr, options) {
    const sdk =
      typeof window !== "undefined" ? (window as WalletWindow).xBullSDK : null;
    if (!sdk?.sign) {
      throw new Error("xBull transaction signing is unavailable.");
    }
    return sdk.sign({ xdr, network: options?.networkPassphrase });
  },
};

export const WALLET_ADAPTERS: WalletAdapter[] = [
  FreighterAdapter,
  XBullAdapter,
];

export function savePreferredAdapter(adapterId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFERRED_ADAPTER_KEY, adapterId);
  } catch {
    // Ignore storage write errors in restricted browsing contexts.
  }
}

export function getPreferredAdapter(): WalletAdapter {
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(PREFERRED_ADAPTER_KEY);
      if (saved) {
        const found = WALLET_ADAPTERS.find((adapter) => adapter.id === saved);
        if (found) return found;
      }
    } catch {
      // Fall through to default adapter.
    }
  }
  return FreighterAdapter;
}
