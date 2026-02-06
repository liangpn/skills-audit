import Fastify from "fastify";

import { loadEnv } from "./env/loadEnv";
import { createDb } from "./db/knex";
import { registerRpcRoute } from "./rpc/route";
import { registerAllRpcCommands } from "./rpc/registerCommands";

loadEnv();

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
