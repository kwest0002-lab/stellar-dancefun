export interface TradePrice {
  n: number;
  d: number;
}

export type TradeSource = "orderbook" | "liquidity_pool" | "soroban";

export interface TradeRecord {
  id: string;
  paging_token: string;
  ledger_close_time: string;
  source: TradeSource;
  seller: string;
  buyer: string;
  sold_asset: string;
  sold_amount: string;
  bought_asset: string;
  bought_amount: string;
  price: TradePrice;
  liquidity_pool_id?: string;
}

export interface AssetBalance {
  asset: string;
  asset_type: string;
  balance: string;
  limit?: string;
}

export interface AccountSummary {
  address: string;
  sequence: string;
  subentry_count: number;
  xlm_balance: string;
  balances: AssetBalance[];
  last_modified_ledger: number;
}

export interface LedgerSummary {
  sequence: number;
  hash: string;
  closed_at: string;
  successful_transaction_count: number;
  failed_transaction_count: number;
  operation_count: number;
  base_fee_in_stroops: number;
  protocol_version: number;
}

export interface TransactionSummary {
  id: string;
  hash: string;
  ledger: number;
  created_at: string;
  source_account: string;
  fee_charged: string;
  operation_count: number;
  successful: boolean;
  memo?: string;
}

export interface FeeStatsSummary {
  last_ledger: string;
  last_ledger_base_fee: string;
  ledger_capacity_usage: string;
  fee_charged: {
    min: string;
    mode: string;
    p50: string;
    p90: string;
    p99: string;
    max: string;
  };
}

export interface NetworkStatus {
  network: string;
  passphrase: string;
  horizon_url: string;
  soroban_rpc_url: string;
  latest_ledger?: LedgerSummary;
}

export interface AuthChallenge {
  wallet: string;
  nonce: string;
  message: string;
  expiresAt: number;
}

export interface AuthSession {
  wallet: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface AccessTokenPayload {
  sub: string;
  iat: number;
  exp: number;
  jti: string;
}
