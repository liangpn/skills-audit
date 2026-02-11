import dns from "node:dns";
import Fastify from "fastify";

import { loadEnv } from "./env/loadEnv.js";
import { createDb } from "./db/knex.js";
import { registerRpcRoute } from "./rpc/route.js";
import { registerAllRpcCommands } from "./rpc/registerCommands.js";

loadEnv();

// Node's fetch (undici) can hit long connect timeouts if DNS returns IPv6 first
// on networks without working IPv6 connectivity. Prefer IPv4 by default for
// more reliable outbound LLM requests. Override via SKILLS_AUDIT_DNS_RESULT_ORDER.
try {
  const desired = (process.env.SKILLS_AUDIT_DNS_RESULT_ORDER ?? "ipv4first").trim();
  if (desired) {
    dns.setDefaultResultOrder(
      desired as unknown as "verbatim" | "ipv4first" | "ipv6first",
    );
  }
} catch {
  // Best-effort: older Node versions may not support setDefaultResultOrder.
}

const db = createDb();
registerAllRpcCommands({ db });

const app = Fastify({ logger: true });

app.get("/health", async () => ({ ok: true }));
registerRpcRoute(app);

const port = Number(process.env.SERVER_PORT ?? 17777);
const host = "127.0.0.1";

await app.listen({ port, host });

const shutdown = async () => {
  await app.close();
  await db.destroy();
};

process.on("SIGINT", () => {
  void shutdown().then(() => process.exit(0));
});
process.on("SIGTERM", () => {
  void shutdown().then(() => process.exit(0));
});
