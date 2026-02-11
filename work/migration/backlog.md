# 迁移 Backlog（里程碑 + 验收标准）

> 原则：先做 **1:1 parity**，任何增强/重构放在 parity 之后的独立 PR。

> 进度说明：当前环境网络受限，依赖安装与运行验证需等网络恢复后统一执行；但各里程碑的代码会先落地。

## M0：迁移计划落库（文档先行）

- [x] 创建 `docs/*` 与 `work/migration/*`（本目录文件）
- [x] 复制旧仓库 WIP 规格文档到新仓库：
  - [x] `work/skills-refinery/*`
  - [x] `work/analytics-codex/*`
  - [x] `work/README.md`

验收：
- [x] 新仓库里能看到完整迁移 backlog + 规格文档，可作为唯一执行依据

## M1：仓库脚手架 + DB 可跑

- [x] pnpm monorepo：`apps/web`, `apps/server`, `packages/shared`
- [x] `docker compose`：postgres / mysql 二选一（通过 profile）
- [x] Knex migrations 跑通（先建 `settings`）

验收：
- [x] `pnpm dev` 可启动 web/server（本地；见 `work/migration/verification.md` 的 Evidence Log 与回归截图/快照）
- [x] 迁移可在 PG 或 MySQL 成功执行（至少 `settings` 表；已验证 Postgres，见 `work/migration/verification.md`）

## M2：LLM 三件套 1:1（Providers/Prompts/Agents + run）

- [x] 表结构 + migrations：`llm_providers`, `llm_prompts`, `llm_agents`
- [x] Server：CRUD commands + `run_llm_agent`
- [x] Web：Providers/Prompts/Agents UI 迁移（对齐旧交互）

验收：
- [x] UI 上可配置 provider/agent/prompt（见 `work/skills-refinery/progress.md`、`work/skill-audit/progress.md`）
- [x] 能跑出 analysis/fusion/optimize/audit 输出（与旧版一致）

## M3：FS/PathPicker/Snapshot

- [x] Web：PathPickerModal（浏览目录 + 粘贴路径）
- [x] Server：`get_path_snapshot/read_text_file/write_text_file/fs_*`

验收：
- [x] Refinery/Audit/WorkRules 所有需要路径的地方都可用（见 `work/skills-refinery/progress.md`、`work/skill-audit/progress.md`、`work/work-rules/progress.md`）

## M4：Refinery 1:1（含 diff hunks accept/reject）

- [x] 迁移 `RefineryPanel`、`MonacoDiffEditor`、`lineDiff`（保持行为）
- [x] 引入 `library_skills` 作为 managed skills 来源（最小化 + 导入入口）
- [x] export：写 `~/.codex/skills/<name>/SKILL.md`

验收：
- [x] 通过 `work/skills-refinery/test-plan.md` 关键用例
  - [x] fence unwrap
  - [x] 行评论闭环
  - [x] hunk accept/reject

## M5：Skill Audit 1:1

- [x] 迁移 `SkillAuditPanel`
- [x] Server：实现 `build_skill_audit_source_md` 等价逻辑（含 `get_git_snapshot/list_git_skills_cmd/run_skill_audit`）

验收：
- [x] 能从路径/库技能生成审计输入并产出报告（见 `work/migration/verification.md`、`work/skill-audit/progress.md`）

## M6：Work Rules 1:1

- [x] `~/.work-rules/<name>/manifest.json` 结构不变
- [x] export(copy|symlink) + overwrite 行为一致
- [x] Server：支持从 `~/.work-rules/.env` best-effort 加载（不覆盖现有 env）

验收：
- [x] `WorkRulesPanel` 全链路可用（见 `work/migration/verification.md`、`work/work-rules/progress.md`）

## M7：Codex Analytics 1:1（PG/MySQL 持久化）

- [x] 扫描器：不回溯、增量游标、回填、保留期、清空重置 EOF
- [x] UI：Leaderboard + Details + Settings
- [x] DB：`skill_usage_events` + `codex_scan_cursors`

验收：
- [x] `work/analytics-codex/test-plan.md` 全通过（见 `work/analytics-codex/progress.md`）

## M8：验证与回归

- [ ] 后端单测：解析/游标/快照/导出/安全校验
- [ ] 前端最小 e2e：Refinery “analysis→optimize→diff→export”

验收：
- [ ] 每个里程碑都有可重复验证的命令与手工步骤
