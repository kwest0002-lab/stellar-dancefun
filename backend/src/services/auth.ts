import crypto from "node:crypto";
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import type {
  AccessTokenPayload,
  AuthChallenge,
  AuthSession,
} from "../types.js";

export interface AuthServiceOptions {
  secret: string;
  sessionTtlMs?: number;
  refreshTtlMs?: number;
  challengeTtlMs?: number;
  now?: () => number;
}

interface StoredRefreshRecord {
  wallet: string;
  expiresAt: number;
}

const SEP53_PREFIX = "Stellar Signed Message:\n";

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64url");
}

function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input, "base64url");
}

function decodeSignatureCandidates(signature: string): Buffer[] {
  const trimmed = signature.trim();
  if (!trimmed) return [];

  const candidates: Buffer[] = [];
  if (/^[0-9a-fA-F]{128}$/.test(trimmed)) {
    candidates.push(Buffer.from(trimmed, "hex"));
  }
  try {
    const b64 = Buffer.from(trimmed, "base64");
    if (b64.length === 64) {
      candidates.push(b64);
    }
  } catch {
    // ignore invalid base64
  }
  return candidates;
}

/**
 * Verifies a Stellar Ed25519 wallet signature against either raw UTF-8 message
 * bytes or SEP-53 prefixed SHA-256 message digest (used by Freighter signMessage).
 */
export function verifyStellarSignature(
  wallet: string,
  message: string,
  signature: string,
): boolean {
  if (!StrKey.isValidEd25519PublicKey(wallet)) {
    return false;
  }

  const sigBuffers = decodeSignatureCandidates(signature);
  if (sigBuffers.length === 0) {
    return false;
  }

  const keypair = Keypair.fromPublicKey(wallet);
  const rawPayload = Buffer.from(message, "utf8");
  const sep53Digest = crypto
    .createHash("sha256")
    .update(Buffer.concat([Buffer.from(SEP53_PREFIX, "utf8"), rawPayload]))
    .digest();

  for (const sig of sigBuffers) {
    if (keypair.verify(rawPayload, sig) || keypair.verify(sep53Digest, sig)) {
      return true;
    }
  }

  return false;
}

export class WalletAuthService {
  private readonly secret: string;
  private readonly sessionTtlMs: number;
  private readonly refreshTtlMs: number;
  private readonly challengeTtlMs: number;
  private readonly now: () => number;

  private readonly challenges = new Map<string, AuthChallenge>();
  private readonly refreshTokens = new Map<string, StoredRefreshRecord>();

  constructor(options: AuthServiceOptions) {
    this.secret = options.secret;
    this.sessionTtlMs = options.sessionTtlMs ?? 60 * 60 * 1000;
    this.refreshTtlMs = options.refreshTtlMs ?? 7 * 24 * 60 * 60 * 1000;
    this.challengeTtlMs = options.challengeTtlMs ?? 5 * 60 * 1000;
    this.now = options.now ?? (() => Date.now());
  }

  createChallenge(wallet: string): AuthChallenge {
    if (!StrKey.isValidEd25519PublicKey(wallet)) {
      throw new Error("Invalid Stellar public key.");
    }

    this.pruneExpired();

    const issuedAt = this.now();
    const expiresAt = issuedAt + this.challengeTtlMs;
    const nonce = crypto.randomBytes(16).toString("hex");
    const message = [
      "Stellar DanceFun Authentication",
      `Wallet: ${wallet}`,
      `Nonce: ${nonce}`,
      `Issued At: ${new Date(issuedAt).toISOString()}`,
      `Expires At: ${new Date(expiresAt).toISOString()}`,
    ].join("\n");

    const challenge: AuthChallenge = { wallet, nonce, message, expiresAt };
    this.challenges.set(wallet, challenge);
    return challenge;
  }

  verifyAndCreateSession(params: {
    wallet: string;
    message: string;
    signature: string;
  }): AuthSession {
    const { wallet, message, signature } = params;
    if (!StrKey.isValidEd25519PublicKey(wallet)) {
      throw new Error("Invalid Stellar public key.");
    }

    const stored = this.challenges.get(wallet);
    if (!stored) {
      throw new Error("No active authentication challenge found for wallet.");
    }
    if (stored.expiresAt <= this.now()) {
      this.challenges.delete(wallet);
      throw new Error("Authentication challenge has expired.");
    }
    if (stored.message !== message) {
      throw new Error("Authentication challenge message mismatch.");
    }

    const valid = verifyStellarSignature(wallet, message, signature);
    if (!valid) {
      throw new Error("Invalid wallet signature.");
    }

    // Challenges are single-use to prevent replay attacks.
    this.challenges.delete(wallet);
    return this.issueSession(wallet);
  }

  refreshSession(refreshToken: string): AuthSession | null {
    this.pruneExpired();

    const existing = this.refreshTokens.get(refreshToken);
    if (!existing || existing.expiresAt <= this.now()) {
      this.refreshTokens.delete(refreshToken);
      return null;
    }

    // Rotate refresh token on each refresh.
    this.refreshTokens.delete(refreshToken);
    return this.issueSession(existing.wallet);
  }

  revokeRefreshToken(refreshToken: string): void {
    this.refreshTokens.delete(refreshToken);
  }

  verifyAccessToken(token: string): AccessTokenPayload | null {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    if (!encodedHeader || !encodedPayload || !encodedSignature) return null;

    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const expectedSig = crypto
      .createHmac("sha256", this.secret)
      .update(signingInput)
      .digest();

    let providedSig: Buffer;
    try {
      providedSig = base64UrlDecode(encodedSignature);
    } catch {
      return null;
    }

    if (
      providedSig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(providedSig, expectedSig)
    ) {
      return null;
    }

    try {
      const payload = JSON.parse(
        base64UrlDecode(encodedPayload).toString("utf8"),
      ) as AccessTokenPayload;
      if (
        typeof payload.sub !== "string" ||
        typeof payload.exp !== "number" ||
        payload.exp <= this.now()
      ) {
        return null;
      }
      return payload;
    } catch {
      return null;
    }
  }

  private issueSession(wallet: string): AuthSession {
    const issuedAt = this.now();
    const expiresAt = issuedAt + this.sessionTtlMs;
    const payload: AccessTokenPayload = {
      sub: wallet,
      iat: issuedAt,
      exp: expiresAt,
      jti: crypto.randomBytes(12).toString("hex"),
    };

    const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const body = base64UrlEncode(JSON.stringify(payload));
    const sig = crypto
      .createHmac("sha256", this.secret)
      .update(`${header}.${body}`)
      .digest("base64url");

    const refreshToken = crypto.randomBytes(32).toString("base64url");
    this.refreshTokens.set(refreshToken, {
      wallet,
      expiresAt: issuedAt + this.refreshTtlMs,
    });

    return {
      wallet,
      accessToken: `${header}.${body}.${sig}`,
      refreshToken,
      expiresAt,
    };
  }

  private pruneExpired(): void {
    const current = this.now();
    for (const [wallet, challenge] of this.challenges.entries()) {
      if (challenge.expiresAt <= current) {
        this.challenges.delete(wallet);
      }
    }
    for (const [token, record] of this.refreshTokens.entries()) {
      if (record.expiresAt <= current) {
        this.refreshTokens.delete(token);
      }
    }
  }
}
