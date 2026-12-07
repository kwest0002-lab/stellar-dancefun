import {
  getExpectedNetworkPassphrase,
  getHorizonUrl,
} from "@/services/stellar/networkConfig";
import { getPreferredAdapter } from "./walletAdapters";

export type SignAndSubmitErrorKind =
  | "mismatch"
  | "rejected"
  | "network"
  | "unknown";

export interface SignAndSubmitResult {
  success: boolean;
  hash?: string;
  ledger?: number;
  error?: string;
  errorKind?: SignAndSubmitErrorKind;
}

export class NetworkMismatchError extends Error {
  readonly actualNetwork: string;
  readonly expectedNetwork: string;

  constructor(actualNetwork: string, expectedNetwork: string) {
    super(
      `Wallet network mismatch: connected to "${actualNetwork}", expected "${expectedNetwork}".`,
    );
    this.name = "NetworkMismatchError";
    this.actualNetwork = actualNetwork;
    this.expectedNetwork = expectedNetwork;
  }
}

interface HorizonTransactionSubmitResponse {
  hash?: string;
  ledger?: number;
  title?: string;
  detail?: string;
}

export async function signAndSubmitTransaction(
  transactionXdr: string,
): Promise<SignAndSubmitResult> {
  if (!transactionXdr.trim()) {
    return {
      success: false,
      error: "Transaction XDR is empty.",
      errorKind: "unknown",
    };
  }

  const adapter = getPreferredAdapter();
  const networkPassphrase = getExpectedNetworkPassphrase();

  let signedXdr: string;
  try {
    signedXdr = await adapter.signTransaction(transactionXdr, {
      networkPassphrase,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const rejected = /reject|cancel|declin|denied/i.test(message);
    return {
      success: false,
      error: message,
      errorKind: rejected ? "rejected" : "unknown",
    };
  }

  try {
    const body = new URLSearchParams({ tx: signedXdr });
    const response = await fetch(`${getHorizonUrl()}/transactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
    });

    const data = (await response.json()) as HorizonTransactionSubmitResponse;
    if (!response.ok) {
      return {
        success: false,
        error:
          data.detail ??
          data.title ??
          `Horizon rejected the transaction (${response.status}).`,
        errorKind: "network",
      };
    }

    return {
      success: true,
      hash: data.hash,
      ledger: data.ledger,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
      errorKind: "network",
    };
  }
}
