import crypto from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import {
  verifyStellarSignature,
  WalletAuthService,
} from "../src/services/auth.js";

describe("WalletAuthService", () => {
  it("verifies raw and SEP-53 Ed25519 signatures", () => {
    const kp = Keypair.random();
    const message = "hello stellar dancefun";

    const rawSig = kp.sign(Buffer.from(message, "utf8")).toString("base64");
    expect(verifyStellarSignature(kp.publicKey(), message, rawSig)).toBe(true);

    const sep53Digest = crypto
      .createHash("sha256")
      .update(Buffer.from(`Stellar Signed Message:\n${message}`, "utf8"))
      .digest();
    const sep53Sig = kp.sign(sep53Digest).toString("base64");
    expect(verifyStellarSignature(kp.publicKey(), message, sep53Sig)).toBe(true);

    const other = Keypair.random();
    expect(verifyStellarSignature(other.publicKey(), message, rawSig)).toBe(false);
  });

  it("issues, verifies, refreshes, and revokes sessions", () => {
    let clock = 1_700_000_000_000;
    const service = new WalletAuthService({
      secret: "test-secret-key",
      sessionTtlMs: 10_000,
      refreshTtlMs: 60_000,
      challengeTtlMs: 5_000,
      now: () => clock,
    });

    const kp = Keypair.random();
    const challenge = service.createChallenge(kp.publicKey());
    const signature = kp
      .sign(Buffer.from(challenge.message, "utf8"))
      .toString("base64");

    const session = service.verifyAndCreateSession({
      wallet: kp.publicKey(),
      message: challenge.message,
      signature,
    });

    const payload = service.verifyAccessToken(session.accessToken);
    expect(payload?.sub).toBe(kp.publicKey());

    // Replay of the same challenge must fail.
    expect(() =>
      service.verifyAndCreateSession({
        wallet: kp.publicKey(),
        message: challenge.message,
        signature,
      }),
    ).toThrow(/No active authentication challenge/);

    // Advance past access token expiry, refresh should still work.
    clock += 15_000;
    expect(service.verifyAccessToken(session.accessToken)).toBeNull();

    const refreshed = service.refreshSession(session.refreshToken);
    expect(refreshed).not.toBeNull();
    expect(refreshed?.wallet).toBe(kp.publicKey());
    expect(service.verifyAccessToken(refreshed!.accessToken)?.sub).toBe(
      kp.publicKey(),
    );

    // Old refresh token was rotated and cannot be reused.
    expect(service.refreshSession(session.refreshToken)).toBeNull();

    // Revoking current refresh token invalidates it.
    service.revokeRefreshToken(refreshed!.refreshToken);
    expect(service.refreshSession(refreshed!.refreshToken)).toBeNull();
  });

  it("rejects invalid Stellar public keys", () => {
    const service = new WalletAuthService({ secret: "test-secret" });
    expect(() => service.createChallenge("NOT_A_VALID_KEY")).toThrow(
      /Invalid Stellar public key/,
    );
  });
});
