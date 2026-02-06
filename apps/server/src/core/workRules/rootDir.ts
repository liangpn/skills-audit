import os from "node:os";
import path from "node:path";

export function resolveWorkRulesRootDir() {
  return path.join(os.homedir(), ".work-rules");
}

