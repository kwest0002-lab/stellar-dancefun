import { Asset, Horizon, StrKey } from "@stellar/stellar-sdk";
import type { AppConfig } from "../config.js";
import type {
  AccountSummary,
  AssetBalance,
  FeeStatsSummary,
  LedgerSummary,
  NetworkStatus,
  TradeRecord,
  TransactionSummary,
} from "../types.js";

export interface ListTradesOptions {
  pair?: string;
  limit?: number;
  cursor?: string;
  order?: "asc" | "desc";
}

export interface ListTransactionsOptions {
  account?: string;
  limit?: number;
  cursor?: string;
  order?: "asc" | "desc";
}

export interface ListLedgersOptions {
  limit?: number;
  cursor?: string;
  order?: "asc" | "desc";
}

export interface StellarDataClient {
  getNetworkStatus(): Promise<NetworkStatus>;
  getAccountSummary(address: string): Promise<AccountSummary>;
  listTrades(options?: ListTradesOptions): Promise<TradeRecord[]>;
  streamTrades(
    options: { pair?: string; cursor?: string },
    onTrade: (trade: TradeRecord) => void,
    onError?: (error: unknown) => void,
  ): () => void;
  listLedgers(options?: ListLedgersOptions): Promise<LedgerSummary[]>;
  listTransactions(
    options?: ListTransactionsOptions,
  ): Promise<TransactionSummary[]>;
  getFeeStats(): Promise<FeeStatsSummary>;
}

/**
 * Formats a Horizon asset tuple into either "native" or "CODE:ISSUER".
 */
export function formatAsset(
  assetType?: string,
  assetCode?: string,
  assetIssuer?: string,
): string {
  if (!assetType || assetType === "native") {
    return "native";
  }
  if (assetCode && assetIssuer) {
    return `${assetCode}:${assetIssuer}`;
  }
  return assetCode ?? assetType;
}

/**
 * Parses an asset specifier ("XLM", "native", or "CODE:ISSUER") into a Stellar SDK Asset.
 */
export function parseAssetSpec(spec: string): Asset {
  const trimmed = spec.trim();
  if (!trimmed) {
    throw new Error("Asset specifier cannot be empty.");
  }
  const upper = trimmed.toUpperCase();
  if (upper === "XLM" || upper === "NATIVE") {
    return Asset.native();
  }
  const [code, issuer, ...rest] = trimmed.split(":");
  if (!code || !issuer || rest.length > 0) {
    throw new Error(
      `Invalid asset "${spec}". Expected "XLM", "native", or "CODE:ISSUER".`,
    );
  }
  if (!StrKey.isValidEd25519PublicKey(issuer)) {
    throw new Error(`Invalid issuer public key in asset "${spec}".`);
  }
  return new Asset(code, issuer);
}

/**
 * Parses a pair specifier like "XLM/USDC:G..." or "CODE:ISSUER/XLM".
 * Also supports shorthand "XLM/USDC" for client-side filtering when issuer is omitted.
 */
export function parsePairFilter(pair: string): {
  baseCode: string;
  baseIssuer?: string;
  counterCode: string;
  counterIssuer?: string;
  exactAssets?: [Asset, Asset];
} {
  const parts = pair.split("/").map((p) => p.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(
      `Invalid asset pair "${pair}". Expected format "BASE/COUNTER" (e.g. "XLM/USDC" or "XLM/USDC:G...").`,
    );
  }

  const parseSide = (side: string): { code: string; issuer?: string } => {
    const upper = side.toUpperCase();
    if (upper === "XLM" || upper === "NATIVE") {
      return { code: "native" };
    }
    const [code, issuer, ...extra] = side.split(":");
    if (!code || extra.length > 0) {
      throw new Error(`Invalid asset side "${side}" in pair "${pair}".`);
    }
    if (issuer) {
      if (!StrKey.isValidEd25519PublicKey(issuer)) {
        throw new Error(`Invalid issuer public key "${issuer}" in pair "${pair}".`);
      }
      return { code, issuer };
    }
    return { code };
  };

  const base = parseSide(parts[0]);
  const counter = parseSide(parts[1]);

  let exactAssets: [Asset, Asset] | undefined;
  if (
    (base.code === "native" || base.issuer) &&
    (counter.code === "native" || counter.issuer)
  ) {
    const baseAsset =
      base.code === "native"
        ? Asset.native()
        : new Asset(base.code, base.issuer!);
    const counterAsset =
      counter.code === "native"
        ? Asset.native()
        : new Asset(counter.code, counter.issuer!);
    exactAssets = [baseAsset, counterAsset];
  }

  return {
    baseCode: base.code,
    baseIssuer: base.issuer,
    counterCode: counter.code,
    counterIssuer: counter.issuer,
    exactAssets,
  };
}

function matchesAssetSide(
  formattedAsset: string,
  code: string,
  issuer?: string,
): boolean {
  if (code === "native") {
    return formattedAsset === "native";
  }
  if (issuer) {
    return formattedAsset === `${code}:${issuer}`;
  }
  const [assetCode] = formattedAsset.split(":");
  return assetCode?.toUpperCase() === code.toUpperCase();
}

export function tradeMatchesPair(trade: TradeRecord, pair: string): boolean {
  const parsed = parsePairFilter(pair);
  const direct =
    matchesAssetSide(trade.sold_asset, parsed.baseCode, parsed.baseIssuer) &&
    matchesAssetSide(
      trade.bought_asset,
      parsed.counterCode,
      parsed.counterIssuer,
    );
  const reverse =
    matchesAssetSide(trade.bought_asset, parsed.baseCode, parsed.baseIssuer) &&
    matchesAssetSide(
      trade.sold_asset,
      parsed.counterCode,
      parsed.counterIssuer,
    );
  return direct || reverse;
}

export function normalizeTradeRecord(
  raw: Horizon.ServerApi.TradeRecord,
): TradeRecord {
  const isPool = raw.trade_type === "liquidity_pool";
  const soldAsset = formatAsset(
    raw.base_asset_type,
    raw.base_asset_code,
    raw.base_asset_issuer,
  );
  const boughtAsset = formatAsset(
    raw.counter_asset_type,
    raw.counter_asset_code,
    raw.counter_asset_issuer,
  );

  const basePoolId =
    raw.trade_type === "liquidity_pool" ? raw.base_liquidity_pool_id : undefined;
  const counterPoolId =
    raw.trade_type === "liquidity_pool"
      ? raw.counter_liquidity_pool_id
      : undefined;
  const poolId = basePoolId ?? counterPoolId;
  const seller =
    raw.base_account ?? (basePoolId ? `pool:${basePoolId}` : "unknown");
  const buyer =
    raw.counter_account ??
    (counterPoolId ? `pool:${counterPoolId}` : "unknown");

  const priceObj = raw.price as
    | { n: string | number; d: string | number }
    | undefined;
  const n = Number(priceObj?.n ?? 0);
  const d = Number(priceObj?.d ?? 1);

  return {
    id: raw.id,
    paging_token: raw.paging_token,
    ledger_close_time: raw.ledger_close_time,
    source: isPool ? "liquidity_pool" : "orderbook",
    seller,
    buyer,
    sold_asset: soldAsset,
    sold_amount: raw.base_amount,
    bought_asset: boughtAsset,
    bought_amount: raw.counter_amount,
    price: {
      n: Number.isFinite(n) ? n : 0,
      d: Number.isFinite(d) && d !== 0 ? d : 1,
    },
    ...(poolId ? { liquidity_pool_id: poolId } : {}),
  };
}

export function normalizeLedgerRecord(
  raw: Horizon.ServerApi.LedgerRecord,
): LedgerSummary {
  return {
    sequence: raw.sequence,
    hash: raw.hash,
    closed_at: raw.closed_at,
    successful_transaction_count: raw.successful_transaction_count,
    failed_transaction_count: raw.failed_transaction_count,
    operation_count: raw.operation_count,
    base_fee_in_stroops: raw.base_fee_in_stroops,
    protocol_version: raw.protocol_version,
  };
}

export function normalizeTransactionRecord(
  raw: Horizon.ServerApi.TransactionRecord,
): TransactionSummary {
  return {
    id: raw.id,
    hash: raw.hash,
    ledger: raw.ledger_attr,
    created_at: raw.created_at,
    source_account: raw.source_account,
    fee_charged: String(raw.fee_charged),
    operation_count: raw.operation_count,
    successful: raw.successful,
    ...(raw.memo ? { memo: raw.memo } : {}),
  };
}

function clampLimit(limit: number | undefined, fallback = 20): number {
  if (!limit || !Number.isFinite(limit)) return fallback;
  return Math.max(1, Math.min(200, Math.floor(limit)));
}

export class HorizonStellarService implements StellarDataClient {
  private readonly server: Horizon.Server;
  private readonly config: AppConfig;

  constructor(config: AppConfig) {
    this.config = config;
    this.server = new Horizon.Server(config.horizonUrl);
  }

  async getNetworkStatus(): Promise<NetworkStatus> {
    const ledgers = await this.listLedgers({ limit: 1, order: "desc" });
    return {
      network: this.config.network,
      passphrase: this.config.networkPassphrase,
      horizon_url: this.config.horizonUrl,
      soroban_rpc_url: this.config.sorobanRpcUrl,
      latest_ledger: ledgers[0],
    };
  }

  async getAccountSummary(address: string): Promise<AccountSummary> {
    if (!StrKey.isValidEd25519PublicKey(address)) {
      throw new Error("Invalid Stellar account address.");
    }

    const account = await this.server.loadAccount(address);
    const balances: AssetBalance[] = account.balances.map((line) => {
      if (line.asset_type === "native") {
        return {
          asset: "native",
          asset_type: line.asset_type,
          balance: line.balance,
        };
      }
      if (line.asset_type === "liquidity_pool_shares") {
        return {
          asset: `pool:${line.liquidity_pool_id}`,
          asset_type: line.asset_type,
          balance: line.balance,
          limit: line.limit,
        };
      }
      return {
        asset: `${line.asset_code}:${line.asset_issuer}`,
        asset_type: line.asset_type,
        balance: line.balance,
        limit: line.limit,
      };
    });

    const native = balances.find((b) => b.asset_type === "native");

    return {
      address: account.accountId(),
      sequence: account.sequenceNumber(),
      subentry_count: account.subentry_count,
      xlm_balance: native?.balance ?? "0.0000000",
      balances,
      last_modified_ledger: account.last_modified_ledger,
    };
  }

  async listTrades(options: ListTradesOptions = {}): Promise<TradeRecord[]> {
    const limit = clampLimit(options.limit, 20);
    const builder = this.server
      .trades()
      .order(options.order ?? "desc")
      .limit(limit);

    if (options.cursor) {
      builder.cursor(options.cursor);
    }

    let parsedPair: ReturnType<typeof parsePairFilter> | undefined;
    if (options.pair) {
      parsedPair = parsePairFilter(options.pair);
      if (parsedPair.exactAssets) {
        builder.forAssetPair(
          parsedPair.exactAssets[0],
          parsedPair.exactAssets[1],
        );
      }
    }

    const page = await builder.call();
    const normalized = page.records.map(normalizeTradeRecord);

    if (options.pair && parsedPair && !parsedPair.exactAssets) {
      return normalized.filter((trade) => tradeMatchesPair(trade, options.pair!));
    }

    return normalized;
  }

  streamTrades(
    options: { pair?: string; cursor?: string },
    onTrade: (trade: TradeRecord) => void,
    onError?: (error: unknown) => void,
  ): () => void {
    const builder = this.server.trades().cursor(options.cursor ?? "now");

    let parsedPair: ReturnType<typeof parsePairFilter> | undefined;
    if (options.pair) {
      parsedPair = parsePairFilter(options.pair);
      if (parsedPair.exactAssets) {
        builder.forAssetPair(
          parsedPair.exactAssets[0],
          parsedPair.exactAssets[1],
        );
      }
    }

    return builder.stream({
      onmessage: (raw) => {
        const trade = normalizeTradeRecord(raw);
        if (options.pair && parsedPair && !parsedPair.exactAssets) {
          if (!tradeMatchesPair(trade, options.pair)) return;
        }
        onTrade(trade);
      },
      onerror: (err) => {
        onError?.(err);
      },
    });
  }

  async listLedgers(options: ListLedgersOptions = {}): Promise<LedgerSummary[]> {
    const builder = this.server
      .ledgers()
      .order(options.order ?? "desc")
      .limit(clampLimit(options.limit, 10));

    if (options.cursor) {
      builder.cursor(options.cursor);
    }

    const page = await builder.call();
    return page.records.map(normalizeLedgerRecord);
  }

  async listTransactions(
    options: ListTransactionsOptions = {},
  ): Promise<TransactionSummary[]> {
    const builder = this.server
      .transactions()
      .order(options.order ?? "desc")
      .limit(clampLimit(options.limit, 20));

    if (options.account) {
      if (!StrKey.isValidEd25519PublicKey(options.account)) {
        throw new Error("Invalid Stellar account address.");
      }
      builder.forAccount(options.account);
    }
    if (options.cursor) {
      builder.cursor(options.cursor);
    }

    const page = await builder.call();
    return page.records.map(normalizeTransactionRecord);
  }

  async getFeeStats(): Promise<FeeStatsSummary> {
    const stats = await this.server.feeStats();
    return {
      last_ledger: stats.last_ledger,
      last_ledger_base_fee: stats.last_ledger_base_fee,
      ledger_capacity_usage: stats.ledger_capacity_usage,
      fee_charged: {
        min: stats.fee_charged.min,
        mode: stats.fee_charged.mode,
        p50: stats.fee_charged.p50,
        p90: stats.fee_charged.p90,
        p99: stats.fee_charged.p99,
        max: stats.fee_charged.max,
      },
    };
  }
}
