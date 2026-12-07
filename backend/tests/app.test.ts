import { Keypair } from "@stellar/stellar-sdk";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import type { StellarDataClient } from "../src/services/stellar.js";

function createMockStellarClient(): StellarDataClient {
  const sampleWallet = Keypair.random().publicKey();
  return {
    async getNetworkStatus() {
      return {
        network: "TESTNET",
        passphrase: "Test SDF Network ; September 2015",
        horizon_url: "https://horizon-testnet.stellar.org",
        soroban_rpc_url: "https://soroban-testnet.stellar.org",
        latest_ledger: {
          sequence: 1000,
          hash: "abcd",
          closed_at: "2026-01-01T00:00:00Z",
          successful_transaction_count: 5,
          failed_transaction_count: 0,
          operation_count: 12,
          base_fee_in_stroops: 100,
          protocol_version: 22,
        },
      };
    },
    async getAccountSummary(address: string) {
      return {
        address,
        sequence: "123456",
        subentry_count: 1,
        xlm_balance: "9999.9999900",
        balances: [
          { asset: "native", asset_type: "native", balance: "9999.9999900" },
        ],
        last_modified_ledger: 1000,
      };
    },
    async listTrades() {
      return [
        {
          id: "1-0",
          paging_token: "1-0",
          ledger_close_time: "2026-01-01T00:00:00Z",
          source: "orderbook",
          seller: sampleWallet,
          buyer: sampleWallet,
          sold_asset: "native",
          sold_amount: "50.0000000",
          bought_asset: `USDC:${sampleWallet}`,
          bought_amount: "5.0000000",
          price: { n: 1, d: 10 },
        },
      ];
    },
    streamTrades(_opts, _onTrade) {
      return () => undefined;
    },
    async listLedgers() {
      return [
        {
          sequence: 1000,
          hash: "abcd",
          closed_at: "2026-01-01T00:00:00Z",
          successful_transaction_count: 5,
          failed_transaction_count: 0,
          operation_count: 12,
          base_fee_in_stroops: 100,
          protocol_version: 22,
        },
      ];
    },
    async listTransactions() {
      return [
        {
          id: "tx-1",
          hash: "tx-1",
          ledger: 1000,
          created_at: "2026-01-01T00:00:00Z",
          source_account: sampleWallet,
          fee_charged: "100",
          operation_count: 1,
          successful: true,
        },
      ];
    },
    async getFeeStats() {
      return {
        last_ledger: "1000",
        last_ledger_base_fee: "100",
        ledger_capacity_usage: "0.20",
        fee_charged: {
          min: "100",
          mode: "100",
          p50: "100",
          p90: "200",
          p99: "500",
          max: "1000",
        },
      };
    },
  };
}

describe("Express API", () => {
  const config = loadConfig({
    STELLAR_NETWORK: "TESTNET",
    AUTH_SECRET: "integration-test-secret",
  });
  const app = createApp({
    config,
    stellarService: createMockStellarClient(),
  });

  it("responds to /health", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.network).toBe("TESTNET");
  });

  it("completes the full wallet auth challenge -> verify -> me -> refresh -> logout flow", async () => {
    const kp = Keypair.random();
    const agent = request.agent(app);

    const challengeRes = await agent
      .get("/auth/challenge")
      .query({ wallet: kp.publicKey() });
    expect(challengeRes.status).toBe(200);
    expect(challengeRes.body.message).toContain(kp.publicKey());

    const signature = kp
      .sign(Buffer.from(challengeRes.body.message, "utf8"))
      .toString("base64");

    const verifyRes = await agent.post("/auth/verify").send({
      wallet: kp.publicKey(),
      message: challengeRes.body.message,
      signature,
    });
    expect(verifyRes.status).toBe(200);
    expect(typeof verifyRes.body.accessToken).toBe("string");

    const meRes = await agent
      .get("/auth/me")
      .set("Authorization", `Bearer ${verifyRes.body.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.wallet).toBe(kp.publicKey());

    const refreshRes = await agent.post("/auth/refresh");
    expect(refreshRes.status).toBe(200);
    expect(typeof refreshRes.body.accessToken).toBe("string");

    const logoutRes = await agent.post("/auth/logout");
    expect(logoutRes.status).toBe(204);

    const afterLogout = await agent.post("/auth/refresh");
    expect(afterLogout.status).toBe(401);
  });

  it("serves Stellar endpoints and validates inputs", async () => {
    const kp = Keypair.random();

    const netRes = await request(app).get("/api/v1/network");
    expect(netRes.status).toBe(200);
    expect(netRes.body.latest_ledger.sequence).toBe(1000);

    const acctRes = await request(app).get(`/api/v1/accounts/${kp.publicKey()}`);
    expect(acctRes.status).toBe(200);
    expect(acctRes.body.xlm_balance).toBe("9999.9999900");

    const badAcct = await request(app).get("/api/v1/accounts/invalid-key");
    expect(badAcct.status).toBe(400);

    const tradesRes = await request(app)
      .get("/api/v1/trades")
      .query({ pair: "XLM/USDC", limit: 5 });
    expect(tradesRes.status).toBe(200);
    expect(tradesRes.body.count).toBe(1);

    const badPair = await request(app)
      .get("/api/v1/trades")
      .query({ pair: "INVALID_PAIR" });
    expect(badPair.status).toBe(400);

    const ledgersRes = await request(app).get("/api/v1/ledgers");
    expect(ledgersRes.status).toBe(200);
    expect(ledgersRes.body.records[0].sequence).toBe(1000);

    const txRes = await request(app).get("/api/v1/transactions");
    expect(txRes.status).toBe(200);
    expect(txRes.body.records[0].hash).toBe("tx-1");

    const feesRes = await request(app).get("/api/v1/fee-stats");
    expect(feesRes.status).toBe(200);
    expect(feesRes.body.last_ledger_base_fee).toBe("100");
  });
});
