import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

export function startServer() {
  const config = loadConfig();
  const app = createApp({ config });

  const server = app.listen(config.port, config.host, () => {
    console.log(
      `[stellar-dancefun] API listening on http://${config.host}:${config.port} (network=${config.network})`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`[stellar-dancefun] Received ${signal}, shutting down...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  return server;
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"))
) {
  startServer();
}
