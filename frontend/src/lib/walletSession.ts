import {
  clearAuthSession,
  getSessionWallet,
  setAuthSession,
} from "@/lib/authToken";
import type { WalletAdapter } from "./walletAdapters";

export type RefreshSessionResult = "refreshed" | "unauthenticated" | "error";

const DEFAULT_SESSION_TTL_MS = 60 * 60 * 1000;

function getAuthBaseUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_PRISM_API_URL;
  if (!configured || !configured.trim()) return null;
  return configured.trim().replace(/\/+$/, "");
}

export async function authenticateWallet(
  adapter: WalletAdapter,
  wallet: string,
): Promise<void> {
  const baseUrl = getAuthBaseUrl();

  if (baseUrl) {
    const challengeRes = await fetch(
      `${baseUrl}/auth/challenge?wallet=${encodeURIComponent(wallet)}`,
      { credentials: "include" },
    );
    if (!challengeRes.ok) {
      throw new Error(`Failed to fetch auth challenge (${challengeRes.status}).`);
    }
    const { message } = (await challengeRes.json()) as { message: string };
    const signature = adapter.signMessage
      ? await adapter.signMessage(message)
      : await adapter.signTransaction(message);

    const verifyRes = await fetch(`${baseUrl}/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ wallet, message, signature }),
    });
    if (!verifyRes.ok) {
      throw new Error(`Wallet authentication failed (${verifyRes.status}).`);
    }
    const data = (await verifyRes.json()) as {
      accessToken: string;
      expiresAt?: number;
    };
    setAuthSession({
      wallet,
      accessToken: data.accessToken,
      expiresAt: data.expiresAt ?? Date.now() + DEFAULT_SESSION_TTL_MS,
    });
    return;
  }

  // Local client-only session when no external auth backend is configured.
  const issuedAt = Date.now();
  const nonce = `stellar-dancefun:${wallet}:${issuedAt}`;
  const signature = adapter.signMessage
    ? await adapter.signMessage(nonce)
    : nonce;

  setAuthSession({
    wallet,
    accessToken: btoa(`${wallet}:${issuedAt}:${signature.slice(0, 32)}`),
    expiresAt: issuedAt + DEFAULT_SESSION_TTL_MS,
  });
}

export async function refreshAuthSession(): Promise<RefreshSessionResult> {
  const baseUrl = getAuthBaseUrl();
  const wallet = getSessionWallet();
  if (!wallet) return "unauthenticated";

  if (!baseUrl) {
    return "unauthenticated";
  }

  try {
    const res = await fetch(`${baseUrl}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (res.status === 401 || res.status === 403) {
      clearAuthSession();
      return "unauthenticated";
    }
    if (!res.ok) {
      return "error";
    }
    const data = (await res.json()) as {
      accessToken?: string;
      expiresAt?: number;
    };
    if (!data.accessToken) {
      return "unauthenticated";
    }
    setAuthSession({
      wallet,
      accessToken: data.accessToken,
      expiresAt: data.expiresAt ?? Date.now() + DEFAULT_SESSION_TTL_MS,
    });
    return "refreshed";
  } catch {
    return "error";
  }
}

export async function logoutWalletSession(): Promise<void> {
  clearAuthSession();
  const baseUrl = getAuthBaseUrl();
  if (!baseUrl) return;

  await fetch(`${baseUrl}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
}
