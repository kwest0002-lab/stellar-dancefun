import cors from "cors";
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { loadConfig, type AppConfig } from "./config.js";
import { createAuthRouter } from "./routes/auth.js";
import { createStellarRouter } from "./routes/stellar.js";
import { WalletAuthService } from "./services/auth.js";
import {
  HorizonStellarService,
  type StellarDataClient,
} from "./services/stellar.js";

export interface CreateAppOptions {
  config?: AppConfig;
  authService?: WalletAuthService;
  stellarService?: StellarDataClient;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const config = options.config ?? loadConfig();
  const authService =
    options.authService ??
    new WalletAuthService({
      secret: config.authSecret,
      sessionTtlMs: config.sessionTtlMs,
      refreshTtlMs: config.refreshTtlMs,
      challengeTtlMs: config.challengeTtlMs,
    });
  const stellarService =
    options.stellarService ?? new HorizonStellarService(config);

  const app = express();
  const startedAt = Date.now();

  app.disable("x-powered-by");
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "256kb" }));

  app.get("/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      service: "stellar-dancefun-backend",
      network: config.network,
      horizon_url: config.horizonUrl,
      uptime_ms: Date.now() - startedAt,
    });
  });

  app.use("/auth", createAuthRouter(authService, config));
  app.use("/api/v1", createStellarRouter(stellarService));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : "Internal server error";
    res.status(500).json({ error: message });
  });

  return app;
}
