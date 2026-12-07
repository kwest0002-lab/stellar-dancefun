import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli.js";

describe("CLI offline commands", () => {
  it("prints help and version", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const io = {
      stdout: (line: string) => out.push(line),
      stderr: (line: string) => err.push(line),
    };

    expect(await runCli(["--help"], io)).toBe(0);
    expect(out.join("\n")).toContain("stellar-dancefun CLI");

    out.length = 0;
    expect(await runCli(["version"], io)).toBe(0);
    expect(out[0]).toMatch(/^stellar-dancefun \d+\.\d+\.\d+$/);
    expect(err).toHaveLength(0);
  });

  it("rejects unknown commands and invalid inputs without hitting Horizon", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const io = {
      stdout: (line: string) => out.push(line),
      stderr: (line: string) => err.push(line),
    };

    expect(await runCli(["nonsense"], io)).toBe(1);
    expect(err.join("\n")).toContain("Unknown command");

    err.length = 0;
    expect(await runCli(["account"], io)).toBe(1);
    expect(err.join("\n")).toContain("requires a Stellar public key");

    err.length = 0;
    expect(await runCli(["trades", "--pair", "BADPAIR"], io)).toBe(1);
    expect(err.join("\n")).toContain("Invalid asset pair");
  });
});
