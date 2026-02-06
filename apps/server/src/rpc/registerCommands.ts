import type { Knex } from "knex";

import { registerAuditCommands } from "./commands/audit";
import { registerAnalyticsCommands } from "./commands/analytics";
import { registerFsCommands } from "./commands/fs";
import { registerLlmCommands } from "./commands/llm";
import { registerRefineryCommands } from "./commands/refinery";
import { registerWorkRulesCommands } from "./commands/workRules";

export function registerAllRpcCommands(deps: { db: Knex }) {
  registerFsCommands();
  registerLlmCommands(deps);
  registerRefineryCommands(deps);
  registerAuditCommands(deps);
  registerWorkRulesCommands();
  registerAnalyticsCommands(deps);
}
