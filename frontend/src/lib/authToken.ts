export const AUTH_EXPIRED_EVENT = "prism:auth-expired";

const ACCESS_TOKEN_KEY = "prismAuthAccessToken";
const SESSION_WALLET_KEY = "prismAuthWallet";
const EXPIRES_AT_KEY = "prismAuthExpiresAt";

export function getSessionWallet(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(SESSION_WALLET_KEY);
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function hasValidAccessToken(wallet?: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
    const expiresRaw = window.localStorage.getItem(EXPIRES_AT_KEY);
    const sessionWallet = window.localStorage.getItem(SESSION_WALLET_KEY);
    if (!token || !expiresRaw || !sessionWallet) return false;

    const expiresAt = Number(expiresRaw);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      return false;
    }

    if (wallet && sessionWallet.toLowerCase() !== wallet.toLowerCase()) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function setAuthSession(params: {
  wallet: string;
  accessToken: string;
  expiresAt: number;
}): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_WALLET_KEY, params.wallet);
    window.localStorage.setItem(ACCESS_TOKEN_KEY, params.accessToken);
    window.localStorage.setItem(EXPIRES_AT_KEY, String(params.expiresAt));
  } catch {
    // Ignore storage errors in private/restricted browser modes.
  }
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_WALLET_KEY);
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(EXPIRES_AT_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function notifyAuthExpired(): void {
  clearAuthSession();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }
}
