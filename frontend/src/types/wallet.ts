import type { SignAndSubmitResult } from "../lib/stellarTransactions";

export type WalletStatus =
  | "disconnected"
  | "restoring"
  | "connecting"
  | "connected"
  | "authenticating"
  | "ready";

export interface WalletContextType {
  status: WalletStatus;
  busy: boolean;
  pendingWalletId: string | null;
  address: string | null;
  balance: string | null;
  connected: boolean;
  loading: boolean;
  restoring: boolean;
  authenticated: boolean;
  authenticating: boolean;
  sessionError: string | null;
  error: string | null;
  network: string | null;
  networkMismatch: boolean;
  activeWalletId: string | null;
  connect: (adapterId?: string) => Promise<void>;
  disconnect: () => void;
  refreshBalance: () => Promise<void>;
  reauthenticate: () => Promise<void>;
  signAndSubmit: (transactionXdr: string) => Promise<SignAndSubmitResult>;
}
