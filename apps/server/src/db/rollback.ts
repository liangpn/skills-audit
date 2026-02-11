import { loadEnv } from "../env/loadEnv.js";
import { createDb } from "./knex.js";

loadEnv();

const db = createDb();
try {
  const [batch, log] = await db.migrate.rollback(undefined, true);
  console.log({ batch, log });
} finally {
  await db.destroy();
}
