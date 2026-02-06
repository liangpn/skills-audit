import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import dotenv from "dotenv";

export function loadEnv() {
  const candidatePaths = [
    // monorepo root: <repo>/.env
    path.resolve(process.cwd(), "../../.env"),
    // package-local: apps/server/.env
    path.resolve(process.cwd(), ".env"),
    // user assets: ~/.work-rules/.env (does not override existing env vars)
    path.join(os.homedir(), ".work-rules", ".env"),
  ];

  for (const envPath of candidatePaths) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath });
    }
  }
}
