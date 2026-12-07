import { Router, type Request, type Response } from "express";
import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";
import {
  parsePairFilter,
  type StellarDataClient,
} from "../services/stellar.js";

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().min(1).optional(),
  order: z.enum(["asc", "desc"]).optional(),
});

const tradesQuerySchema = paginationSchema.extend({
  pair: z.string().min(1).optional(),
  asset_pair: z.string().min(1).optional(),
});

const transactionsQuerySchema = paginationSchema.extend({
  account: z.string().min(1).optional(),
});

function isHorizonNotFound(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const response = (err as { response?: { status?: number } }).response;
  return response?.status === 404;
}

export function createStellarRouter(stellar: StellarDataClient): Router {
  const router = Router();

  router.get("/network", async (_req: Request, res: Response) => {
    try {
      const status = await stellar.getNetworkStatus();
      res.json(status);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error ? err.message : "Failed to query Stellar network.",
      });
    }
  });

  router.get("/accounts/:address", async (req: Request, res: Response) => {
    const rawAddress = req.params.address;
    const address = (
      Array.isArray(rawAddress) ? (rawAddress[0] ?? "") : (rawAddress ?? "")
    ).trim();
    if (!StrKey.isValidEd25519PublicKey(address)) {
      res.status(400).json({ error: "Invalid Stellar account public key." });
      return;
    }

    try {
      const summary = await stellar.getAccountSummary(address);
      res.json(summary);
    } catch (err) {
      if (isHorizonNotFound(err)) {
        res.status(404).json({ error: "Account not found on configured network." });
        return;
      }
      res.status(502).json({
        error:
          err instanceof Error ? err.message : "Failed to load Stellar account.",
      });
    }
  });

  router.get("/trades", async (req: Request, res: Response) => {
    const parsed = tradesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid trades query parameters.",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const pair = parsed.data.pair ?? parsed.data.asset_pair;
    if (pair) {
      try {
        parsePairFilter(pair);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Invalid asset pair.",
        });
        return;
      }
    }

    try {
      const records = await stellar.listTrades({
        pair,
        limit: parsed.data.limit,
        cursor: parsed.data.cursor,
        order: parsed.data.order,
      });
      res.json({ count: records.length, records });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Failed to fetch trades.",
      });
    }
  });

  router.get("/trades/stream", (req: Request, res: Response) => {
    const parsed = tradesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid stream query parameters.",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const pair = parsed.data.pair ?? parsed.data.asset_pair;
    if (pair) {
      try {
        parsePairFilter(pair);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : "Invalid asset pair.",
        });
        return;
      }
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    res.write(`event: ready\ndata: ${JSON.stringify({ pair: pair ?? null })}\n\n`);

    const stopStream = stellar.streamTrades(
      { pair, cursor: parsed.data.cursor },
      (trade) => {
        res.write(`event: trade\ndata: ${JSON.stringify(trade)}\n\n`);
      },
      (err) => {
        const message = err instanceof Error ? err.message : "Stream error";
        res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
      },
    );

    const heartbeat = setInterval(() => {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    }, 15_000);

    req.on("close", () => {
      clearInterval(heartbeat);
      stopStream();
      res.end();
    });
  });

  router.get("/ledgers", async (req: Request, res: Response) => {
    const parsed = paginationSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid ledgers query parameters.",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const records = await stellar.listLedgers(parsed.data);
      res.json({ count: records.length, records });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Failed to fetch ledgers.",
      });
    }
  });

  router.get("/transactions", async (req: Request, res: Response) => {
    const parsed = transactionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid transactions query parameters.",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    if (
      parsed.data.account &&
      !StrKey.isValidEd25519PublicKey(parsed.data.account)
    ) {
      res.status(400).json({ error: "Invalid Stellar account public key." });
      return;
    }

    try {
      const records = await stellar.listTransactions(parsed.data);
      res.json({ count: records.length, records });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error ? err.message : "Failed to fetch transactions.",
      });
    }
  });

  router.get("/fee-stats", async (_req: Request, res: Response) => {
    try {
      const stats = await stellar.getFeeStats();
      res.json(stats);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "Failed to fetch fee stats.",
      });
    }
  });

  return router;
}
