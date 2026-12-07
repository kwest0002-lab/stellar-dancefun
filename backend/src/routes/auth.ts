import { Router, type Request, type Response } from "express";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { WalletAuthService } from "../services/auth.js";

const REFRESH_COOKIE_NAME = "dancefun_refresh";

const verifyBodySchema = z.object({
  wallet: z.string().min(1),
  message: z.string().min(1),
  signature: z.string().min(1),
});

function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rawValue] = part.trim().split("=");
    if (rawKey === name) {
      return decodeURIComponent(rawValue.join("="));
    }
  }
  return null;
}

function setRefreshCookie(res: Response, token: string, config: AppConfig): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    maxAge: config.refreshTtlMs,
    path: "/auth",
  });
}

function clearRefreshCookie(res: Response, config: AppConfig): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    path: "/auth",
  });
}

export function createAuthRouter(
  authService: WalletAuthService,
  config: AppConfig,
): Router {
  const router = Router();

  router.get("/challenge", (req: Request, res: Response) => {
    const wallet =
      typeof req.query.wallet === "string" ? req.query.wallet.trim() : "";
    if (!wallet) {
      res.status(400).json({ error: "Query parameter 'wallet' is required." });
      return;
    }

    try {
      const challenge = authService.createChallenge(wallet);
      res.json(challenge);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to create challenge.",
      });
    }
  });

  router.post("/verify", (req: Request, res: Response) => {
    const parsed = verifyBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid request body.",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const session = authService.verifyAndCreateSession(parsed.data);
      setRefreshCookie(res, session.refreshToken, config);
      res.json({
        wallet: session.wallet,
        accessToken: session.accessToken,
        expiresAt: session.expiresAt,
      });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : "Wallet verification failed.",
      });
    }
  });

  router.post("/refresh", (req: Request, res: Response) => {
    const token = parseCookie(req.headers.cookie, REFRESH_COOKIE_NAME);
    if (!token) {
      res.status(401).json({ error: "Missing refresh session." });
      return;
    }

    const session = authService.refreshSession(token);
    if (!session) {
      clearRefreshCookie(res, config);
      res.status(401).json({ error: "Refresh session is invalid or expired." });
      return;
    }

    setRefreshCookie(res, session.refreshToken, config);
    res.json({
      wallet: session.wallet,
      accessToken: session.accessToken,
      expiresAt: session.expiresAt,
    });
  });

  router.post("/logout", (req: Request, res: Response) => {
    const token = parseCookie(req.headers.cookie, REFRESH_COOKIE_NAME);
    if (token) {
      authService.revokeRefreshToken(token);
    }
    clearRefreshCookie(res, config);
    res.status(204).end();
  });

  router.get("/me", (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : null;

    if (!token) {
      res.status(401).json({ error: "Missing bearer token." });
      return;
    }

    const payload = authService.verifyAccessToken(token);
    if (!payload) {
      res.status(401).json({ error: "Invalid or expired access token." });
      return;
    }

    res.json({
      wallet: payload.sub,
      issuedAt: payload.iat,
      expiresAt: payload.exp,
    });
  });

  return router;
}
