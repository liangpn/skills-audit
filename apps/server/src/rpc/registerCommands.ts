import type { Knex } from "knex";

import { registerAuditCommands } from "./commands/audit.js";
import { registerAnalyticsCommands } from "./commands/analytics.js";
import { registerFsCommands } from "./commands/fs.js";
import { registerLlmCommands } from "./commands/llm.js";
import { registerRefineryCommands } from "./commands/refinery.js";
import { registerWorkRulesCommands } from "./commands/workRules.js";

export function registerAllRpcCommands(deps: { db: Knex }) {
  registerFsCommands();
  registerLlmCommands(deps);
  registerRefineryCommands(deps);
  registerAuditCommands(deps);
  registerWorkRulesCommands();
  registerAnalyticsCommands(deps);
}
