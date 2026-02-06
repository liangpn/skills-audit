# Migration Matrix（新增能力 → 新仓库模块 → 旧仓库引用）

> 目的：把“要迁移什么”变成一张对照表，方便逐项落地并回归验证。

## UI Tabs（迁移范围）

| Feature | 旧仓库（skills-hub）参考 | 新仓库建议落点 |
|---|---|---|
| Refinery | `src/components/refinery/RefineryPanel.tsx` | `apps/web/src/components/refinery/RefineryPanel.tsx` |
| Monaco diff | `src/components/monaco/MonacoDiffEditor.tsx` | `apps/web/src/components/monaco/MonacoDiffEditor.tsx` |
| Line diff / hunks | `src/lib/lineDiff.ts` | `packages/shared/src/diff/lineDiff.ts` |
| Audit | `src/components/audit/SkillAuditPanel.tsx` | `apps/web/src/components/audit/SkillAuditPanel.tsx` |
| Work Rules | `src/components/workRules/WorkRulesPanel.tsx` | `apps/web/src/components/workRules/WorkRulesPanel.tsx` |
| Analytics (Codex) | `src/components/analytics/CodexAnalyticsPanel.tsx` | `apps/web/src/components/analytics/CodexAnalyticsPanel.tsx` |
| Providers | `src/components/providers/ProvidersPanel.tsx` | `apps/web/src/components/providers/ProvidersPanel.tsx` |
| Prompts | `src/components/prompts/PromptsPanel.tsx` | `apps/web/src/components/prompts/PromptsPanel.tsx` |
| Agents | `src/components/agents/AgentsPanel.tsx` | `apps/web/src/components/agents/AgentsPanel.tsx` |

## Server 侧核心逻辑映射

| Domain | 旧仓库（Rust/Tauri）参考 | 新仓库建议落点 |
|---|---|---|
| RPC commands | `src-tauri/src/commands/mod.rs` | `apps/server/src/rpc/commands/*` |
| LLM runner | `src-tauri/src/core/llm_runner.rs` | `apps/server/src/core/llm/*` |
| Prompt 拼装 | `src-tauri/src/commands/mod.rs`（`build_llm_user_prompt` 等） | `apps/server/src/core/llm/promptBuilder.ts` |
| Skill snapshot | `src-tauri/src/core/refinery.rs` | `apps/server/src/core/fs/snapshot.ts` |
| Text file limits | `src-tauri/src/core/text_files.rs` | `apps/server/src/core/fs/textFiles.ts` |
| Skill audit source md | `src-tauri/src/core/skill_audit.rs` | `apps/server/src/core/audit/skillAudit.ts` |
| Work rules | `src-tauri/src/core/work_rules.rs` | `apps/server/src/core/workRules/workRules.ts` |
| .env loader | `src-tauri/src/core/env_loader.rs` | `apps/server/src/env/loadEnv.ts`（含 `~/.work-rules/.env`） |
| Codex analytics | `src-tauri/src/core/codex_analytics.rs` | `apps/server/src/rpc/commands/analytics.ts` |
| SQLite store | `src-tauri/src/core/skill_store.rs` | `apps/server/src/db/*`（Knex + migrations） |
