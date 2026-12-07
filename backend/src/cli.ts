#!/usr/bin/env node
import { loadConfig } from "./config.js";
import { startServer } from "./index.js";
import {
  HorizonStellarService,
  parsePairFilter,
} from "./services/stellar.js";

const VERSION = "0.1.0";

export interface CliIo {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
}

const defaultIo: CliIo = {
  stdout: (line) => console.log(line),
  stderr: (line) => console.error(line),
};

const HELP_TEXT = `stellar-dancefun CLI v${VERSION}

Usage:
  dancefun <command> [options]

Commands:
  serve                       Start the HTTP API & SSE server
  trades [--pair P] [--json]  List recent DEX/AMM trades (use --follow to stream)
  ledgers [--limit N] [--json] List recent Stellar ledgers
  account <G...> [--json]     Inspect a Stellar account and balances
  fee-stats [--json]          Fetch current Horizon fee statistics
  version                     Print CLI version
  help                        Show this help message

Options:
  --network <TESTNET|PUBLIC|FUTURENET>  Target Stellar network
  --horizon-url <URL>                   Override Horizon base URL
  --pair, --asset-pair <BASE/COUNTER>   Filter trades by asset pair (e.g. XLM/USDC)
  --limit <N>                           Maximum records to return (1-200)
  --follow                              Stream live trades via Horizon SSE
  --json                                Output newline-delimited JSON
  --help, -h                            Show help
`;

function parseArgs(argv: string[]): {
  command: string;
  positional: string[];
  flags: Record<string, string | boolean>;
} {
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === "-h" || token === "--help") {
      flags.help = true;
      continue;
    }
    if (token.startsWith("--")) {
      const [key, inlineVal] = token.slice(2).split("=", 2);
      if (!key) continue;
      if (inlineVal !== undefined) {
        flags[key] = inlineVal;
      } else if (
        key === "json" ||
        key === "follow" ||
        key === "help" ||
        key === "version"
      ) {
        flags[key] = true;
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positional.push(token);
    }
  }

  const [command = "help", ...rest] = positional;
  return { command, positional: rest, flags };
}

export async function runCli(
  argv: string[],
  io: CliIo = defaultIo,
): Promise<number> {
  const { command, positional, flags } = parseArgs(argv);

  if (flags.help || command === "help") {
    io.stdout(HELP_TEXT);
    return 0;
  }

  if (flags.version || command === "version") {
    io.stdout(`stellar-dancefun ${VERSION}`);
    return 0;
  }

  const env: NodeJS.ProcessEnv = { ...process.env };
  if (typeof flags.network === "string") {
    env.STELLAR_NETWORK = flags.network;
  }
  if (typeof flags["horizon-url"] === "string") {
    env.STELLAR_HORIZON_URL = flags["horizon-url"];
  }

  const config = loadConfig(env);
  const stellar = new HorizonStellarService(config);
  const asJson = Boolean(flags.json);
  const limit =
    typeof flags.limit === "string" ? Number.parseInt(flags.limit, 10) : undefined;

  try {
    switch (command) {
      case "serve": {
        startServer();
        return 0;
      }

      case "trades": {
        const pair =
          typeof flags.pair === "string"
            ? flags.pair
            : typeof flags["asset-pair"] === "string"
              ? flags["asset-pair"]
              : undefined;
        if (pair) {
          parsePairFilter(pair);
        }

        if (flags.follow) {
          await new Promise<void>((resolve, reject) => {
            const stop = stellar.streamTrades(
              { pair },
              (trade) => {
                io.stdout(
                  asJson
                    ? JSON.stringify(trade)
                    : `${trade.ledger_close_time} [${trade.source}] ${trade.sold_amount} ${trade.sold_asset} -> ${trade.bought_amount} ${trade.bought_asset}`,
                );
              },
              (err) => {
                stop();
                reject(err instanceof Error ? err : new Error(String(err)));
              },
            );
            process.once("SIGINT", () => {
              stop();
              resolve();
            });
          });
          return 0;
        }

        const trades = await stellar.listTrades({ pair, limit: limit ?? 10 });
        for (const trade of trades) {
          io.stdout(
            asJson
              ? JSON.stringify(trade)
              : `${trade.ledger_close_time} [${trade.source}] ${trade.sold_amount} ${trade.sold_asset} -> ${trade.bought_amount} ${trade.bought_asset}`,
          );
        }
        return 0;
      }

      case "ledgers": {
        const ledgers = await stellar.listLedgers({ limit: limit ?? 5 });
        for (const ledger of ledgers) {
          io.stdout(
            asJson
              ? JSON.stringify(ledger)
              : `#${ledger.sequence} ${ledger.closed_at} tx=${ledger.successful_transaction_count} ops=${ledger.operation_count}`,
          );
        }
        return 0;
      }

      case "account": {
        const address = positional[0];
        if (!address) {
          io.stderr("Error: account command requires a Stellar public key (G...).");
          return 1;
        }
        const summary = await stellar.getAccountSummary(address);
        io.stdout(
          asJson
            ? JSON.stringify(summary, null, 2)
            : `Account ${summary.address}\n  XLM Balance: ${summary.xlm_balance}\n  Sequence:    ${summary.sequence}\n  Subentries:  ${summary.subentry_count}`,
        );
        return 0;
      }

      case "fee-stats": {
        const stats = await stellar.getFeeStats();
        io.stdout(
          asJson
            ? JSON.stringify(stats, null, 2)
            : `Ledger #${stats.last_ledger} | base=${stats.last_ledger_base_fee} | p50=${stats.fee_charged.p50} | p90=${stats.fee_charged.p90} | max=${stats.fee_charged.max}`,
        );
        return 0;
      }

      default:
        io.stderr(`Unknown command: ${command}\nRun 'dancefun --help' for usage.`);
        return 1;
    }
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"))
) {
  runCli(process.argv.slice(2)).then((code) => {
    if (code !== 0) process.exit(code);
  });
}
