export const STELLAR_NETWORK_PASSPHRASES = {
  PUBLIC: "Public Global Stellar Network ; September 2015",
  TESTNET: "Test SDF Network ; September 2015",
  FUTURENET: "Test SDF Future Network ; October 2022",
} as const;

const HORIZON_URLS: Record<string, string> = {
  [STELLAR_NETWORK_PASSPHRASES.PUBLIC]: "https://horizon.stellar.org",
  [STELLAR_NETWORK_PASSPHRASES.TESTNET]: "https://horizon-testnet.stellar.org",
  [STELLAR_NETWORK_PASSPHRASES.FUTURENET]:
    "https://horizon-futurenet.stellar.org",
};

export function normalizeToPassphrase(
  network: string | null | undefined,
): string | null {
  if (!network) return null;
  const trimmed = network.trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  if (
    upper === "PUBLIC" ||
    upper === "MAINNET" ||
    trimmed === STELLAR_NETWORK_PASSPHRASES.PUBLIC
  ) {
    return STELLAR_NETWORK_PASSPHRASES.PUBLIC;
  }
  if (
    upper === "TESTNET" ||
    trimmed === STELLAR_NETWORK_PASSPHRASES.TESTNET
  ) {
    return STELLAR_NETWORK_PASSPHRASES.TESTNET;
  }
  if (
    upper === "FUTURENET" ||
    trimmed === STELLAR_NETWORK_PASSPHRASES.FUTURENET
  ) {
    return STELLAR_NETWORK_PASSPHRASES.FUTURENET;
  }

  return trimmed;
}

export function getExpectedNetworkPassphrase(): string {
  const explicitPassphrase = process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE;
  if (explicitPassphrase && explicitPassphrase.trim().length > 0) {
    return explicitPassphrase.trim();
  }

  const configured = process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? "TESTNET";
  return (
    normalizeToPassphrase(configured) ?? STELLAR_NETWORK_PASSPHRASES.TESTNET
  );
}

export function isNetworkMismatch(
  network: string | null | undefined,
): boolean {
  const actual = normalizeToPassphrase(network);
  if (!actual) return false;
  return actual !== getExpectedNetworkPassphrase();
}

export function getHorizonUrl(network?: string | null): string {
  const explicit = process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL;
  if (explicit && explicit.trim().length > 0) {
    return explicit.trim().replace(/\/+$/, "");
  }

  const passphrase =
    normalizeToPassphrase(network) ?? getExpectedNetworkPassphrase();
  return (
    HORIZON_URLS[passphrase] ?? HORIZON_URLS[STELLAR_NETWORK_PASSPHRASES.TESTNET]
  );
}

export function getNetworkLabel(network?: string | null): string {
  const passphrase = normalizeToPassphrase(network);
  switch (passphrase) {
    case STELLAR_NETWORK_PASSPHRASES.PUBLIC:
      return "Mainnet";
    case STELLAR_NETWORK_PASSPHRASES.TESTNET:
      return "Testnet";
    case STELLAR_NETWORK_PASSPHRASES.FUTURENET:
      return "Futurenet";
    default:
      return network ?? "Unknown";
  }
}
