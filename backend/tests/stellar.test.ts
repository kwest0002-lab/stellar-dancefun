import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import {
  formatAsset,
  normalizeTradeRecord,
  parseAssetSpec,
  parsePairFilter,
  tradeMatchesPair,
} from "../src/services/stellar.js";
import type { Horizon } from "@stellar/stellar-sdk";

describe("stellar normalization and pair filtering", () => {
  const issuer = Keypair.random().publicKey();

  it("formats native and credit assets", () => {
    expect(formatAsset("native")).toBe("native");
    expect(formatAsset("credit_alphanum4", "USDC", issuer)).toBe(
      `USDC:${issuer}`,
    );
  });

  it("parses asset specs and rejects malformed inputs", () => {
    expect(parseAssetSpec("XLM").isNative()).toBe(true);
    expect(parseAssetSpec("native").isNative()).toBe(true);

    const usdc = parseAssetSpec(`USDC:${issuer}`);
    expect(usdc.getCode()).toBe("USDC");
    expect(usdc.getIssuer()).toBe(issuer);

    expect(() => parseAssetSpec("USDC")).toThrow(/Invalid asset/);
    expect(() => parseAssetSpec("USDC:BADISSUER")).toThrow(/Invalid issuer/);
  });

  it("parses shorthand and exact asset pairs", () => {
    const shorthand = parsePairFilter("XLM/USDC");
    expect(shorthand.baseCode).toBe("native");
    expect(shorthand.counterCode).toBe("USDC");
    expect(shorthand.exactAssets).toBeUndefined();

    const exact = parsePairFilter(`XLM/USDC:${issuer}`);
    expect(exact.exactAssets).toHaveLength(2);
    expect(exact.exactAssets?.[0].isNative()).toBe(true);
    expect(exact.exactAssets?.[1].getCode()).toBe("USDC");

    expect(() => parsePairFilter("XLM")).toThrow(/Invalid asset pair/);
  });

  it("normalizes Horizon trade records and matches pairs in either direction", () => {
    const seller = Keypair.random().publicKey();
    const buyer = Keypair.random().publicKey();

    const raw = {
      id: "123-0",
      paging_token: "123-0",
      ledger_close_time: "2026-01-01T00:00:00Z",
      trade_type: "orderbook",
      base_account: seller,
      counter_account: buyer,
      base_asset_type: "native",
      base_amount: "100.0000000",
      counter_asset_type: "credit_alphanum4",
      counter_asset_code: "USDC",
      counter_asset_issuer: issuer,
      counter_amount: "12.5000000",
      price: { n: 1, d: 8 },
    } as unknown as Horizon.ServerApi.TradeRecord;

    const record = normalizeTradeRecord(raw);
    expect(record).toEqual({
      id: "123-0",
      paging_token: "123-0",
      ledger_close_time: "2026-01-01T00:00:00Z",
      source: "orderbook",
      seller,
      buyer,
      sold_asset: "native",
      sold_amount: "100.0000000",
      bought_asset: `USDC:${issuer}`,
      bought_amount: "12.5000000",
      price: { n: 1, d: 8 },
    });

    expect(tradeMatchesPair(record, "XLM/USDC")).toBe(true);
    expect(tradeMatchesPair(record, "USDC/XLM")).toBe(true);
    expect(tradeMatchesPair(record, `XLM/USDC:${issuer}`)).toBe(true);
    expect(tradeMatchesPair(record, "XLM/EURC")).toBe(false);
  });
});
