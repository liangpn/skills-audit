import { loadEnv } from "../env/loadEnv";
import { createDb } from "./knex";

loadEnv();

const db = createDb();
try {
  const [batch, log] = await db.migrate.rollback(undefined, true);
  // eslint-disable-next-line no-console
  console.log({ batch, log });
} finally {
  await db.destroy();
}

