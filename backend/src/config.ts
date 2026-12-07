import crypto from "node:crypto";

export type StellarNetworkName = "PUBLIC" | "TESTNET" | "FUTURENET";

export const STELLAR_NETWORK_PASSPHRASES: Record<StellarNetworkName, string> = {
  PUBLIC: "Public Global Stellar Network ; September 2015",
  TESTNET: "Test SDF Network ; September 2015",
  FUTURENET: "Test SDF Future Network ; October 2022",
};

export const DEFAULT_HORIZON_URLS: Record<StellarNetworkName, string> = {
  PUBLIC: "https://horizon.stellar.org",
  TESTNET: "https://horizon-testnet.stellar.org",
  FUTURENET: "https://horizon-futurenet.stellar.org",
};

export const DEFAULT_SOROBAN_RPC_URLS: Record<StellarNetworkName, string> = {
  PUBLIC: "https://mainnet.sorobanrpc.com",
  TESTNET: "https://soroban-testnet.stellar.org",
  FUTURENET: "https://rpc-futurenet.stellar.org",
};

export interface AppConfig {
  port: number;
  host: string;
  network: StellarNetworkName;
  networkPassphrase: string;
  horizonUrl: string;
  sorobanRpcUrl: string;
  corsOrigins: string[];
  authSecret: string;
  sessionTtlMs: number;
  refreshTtlMs: number;
  challengeTtlMs: number;
  cookieSecure: boolean;
}

export function resolveNetwork(raw?: string): StellarNetworkName {
  const normalized = (raw ?? "TESTNET").trim().toUpperCase();
  if (
    normalized === "PUBLIC" ||
    normalized === "MAINNET" ||
    raw?.trim() === STELLAR_NETWORK_PASSPHRASES.PUBLIC
  ) {
    return "PUBLIC";
  }
  if (
    normalized === "FUTURENET" ||
    raw?.trim() === STELLAR_NETWORK_PASSPHRASES.FUTURENET
  ) {
    return "FUTURENET";
  }
  return "TESTNET";
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const network = resolveNetwork(env.STELLAR_NETWORK);
  const horizonUrl = (
    env.STELLAR_HORIZON_URL?.trim() || DEFAULT_HORIZON_URLS[network]
  ).replace(/\/+$/, "");
  const sorobanRpcUrl = (
    env.STELLAR_SOROBAN_RPC_URL?.trim() || DEFAULT_SOROBAN_RPC_URLS[network]
  ).replace(/\/+$/, "");

  const corsOrigins = (env.CORS_ORIGIN ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const authSecret =
    env.AUTH_SECRET?.trim() || crypto.randomBytes(32).toString("hex");

  return {
    port: parsePositiveInt(env.PORT, 4000),
    host: env.HOST?.trim() || "0.0.0.0",
    network,
    networkPassphrase: STELLAR_NETWORK_PASSPHRASES[network],
    horizonUrl,
    sorobanRpcUrl,
    corsOrigins,
    authSecret,
    sessionTtlMs: parsePositiveInt(env.AUTH_SESSION_TTL_MS, 60 * 60 * 1000),
    refreshTtlMs: parsePositiveInt(
      env.AUTH_REFRESH_TTL_MS,
      7 * 24 * 60 * 60 * 1000,
    ),
    challengeTtlMs: parsePositiveInt(
      env.AUTH_CHALLENGE_TTL_MS,
      5 * 60 * 1000,
    ),
    cookieSecure: env.NODE_ENV === "production",
  };
}
