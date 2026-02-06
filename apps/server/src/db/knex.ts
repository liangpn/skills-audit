import path from "node:path";
import { fileURLToPath } from "node:url";

import knex, { type Knex } from "knex";
import { z } from "zod";

const DbEnvSchema = z.object({
  DB_CLIENT: z.enum(["pg", "mysql2"]).default("pg"),
  DB_HOST: z.string().default("127.0.0.1"),
  DB_PORT: z.coerce.number().default(54321),
  DB_USER: z.string().default("skills_audit"),
  DB_PASSWORD: z.string().default("skills_audit"),
  DB_NAME: z.string().default("skills_audit"),
});

export function createDb(): Knex {
  const env = DbEnvSchema.parse(process.env);

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const migrationsDir = path.resolve(__dirname, "../../migrations");

  return knex({
    client: env.DB_CLIENT,
    connection: {
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
    },
    migrations: {
      directory: migrationsDir,
      tableName: "knex_migrations",
    },
  });
}

