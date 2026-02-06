# `skills-audit` DB Schema（PostgreSQL / MySQL）

> 目标：用一套 schema 覆盖 fork 后新增功能（analytics / work_rules / refinery / audit / llm assets），并在 PG/MySQL 之间保持一致。

## 约定与兼容策略

- **主键/ID**：`CHAR(36)`（UUID 字符串）
- **时间**：`BIGINT`（毫秒）
- **文本**：`TEXT`
- **JSON**：
  - MySQL 8 / PG：都支持 `JSON`，但查询语法不同
  - 为跨方言稳定：优先将复杂查询所需字段“拆列”，JSON 仅用于存储非关键扩展字段

## 必需表（覆盖新增功能）

### 1) `settings`

- `key` (PK, TEXT)
- `value` (TEXT)

用途：
- analytics 配置、路径配置、默认项等（与原 `skills-hub` 的 settings 思路一致）

### 2) `llm_providers`

字段建议（尽量与旧实现对齐）：

- `id` (PK, CHAR(36))
- `name` (TEXT, UNIQUE)
- `provider_type` (TEXT) — `openai` / `anthropic` / `gemini` / `openai_compatible`
- `base_url` (TEXT, nullable)
- `api_key` (TEXT, nullable) — 本地个人使用，可明文存 DB（见安全文档）
- `api_key_env` (TEXT, nullable)
- `default_model` (TEXT, nullable)
- `created_at_ms` (BIGINT)
- `updated_at_ms` (BIGINT)

索引：
- `UNIQUE(name)`

### 3) `llm_prompts`

- `id` (PK, CHAR(36))
- `name` (TEXT, UNIQUE)
- `prompt_md` (TEXT)
- `created_at_ms` (BIGINT)
- `updated_at_ms` (BIGINT)

### 4) `llm_agents`

- `id` (PK, CHAR(36))
- `name` (TEXT, UNIQUE)
- `provider_id` (CHAR(36))
- `model` (TEXT, nullable) — 覆盖 provider default
- `prompt_id` (CHAR(36), nullable)
- `prompt_md` (TEXT, nullable) — 兼容旧行为（可直接写入）
- `created_at_ms` (BIGINT)
- `updated_at_ms` (BIGINT)

索引：
- `UNIQUE(name)`
- `INDEX(provider_id)`
- `INDEX(prompt_id)`

### 5) `skill_usage_events`（Analytics 明细）

最小字段（按 `skills-hub` 现有逻辑可扩展）：

- `id` (PK, CHAR(36))
- `tool` (TEXT) — 例如 `codex`
- `log_path` (TEXT)
- `log_line` (BIGINT)
- `event_ts_ms` (BIGINT)
- `skill_name` (TEXT, nullable)
- `raw_json` (TEXT) — 保留原始行（jsonl），方便 debug
- `created_at_ms` (BIGINT)

幂等约束（关键）：
- `UNIQUE(tool, log_path, log_line)`

索引建议：
- `INDEX(event_ts_ms)`
- `INDEX(skill_name)`

### 6) `codex_scan_cursors`（Analytics 游标）

- `tool` (TEXT) — PK part
- `log_path` (TEXT) — PK part
- `byte_offset` (BIGINT) — 读到文件的哪个字节
- `updated_at_ms` (BIGINT)

约束：
- `PRIMARY KEY(tool, log_path)`

### 7) `library_skills`（最小 Skill Library）

用途：替代 `skills-hub` 的 managed skills 作为 Refinery 的来源之一，但不迁移完整 sync/onboarding。

- `id` (PK, CHAR(36))
- `name` (TEXT)
- `root_path` (TEXT)
- `source_type` (TEXT) — `local` / `git`
- `source_ref` (TEXT, nullable) — 例如 git url 或 commit/ref
- `content_hash` (TEXT, nullable) — 缓存校验
- `created_at_ms` (BIGINT)
- `updated_at_ms` (BIGINT)

约束/索引：
- `UNIQUE(name, root_path)`

## Migrations 策略（建议）

- 统一使用 Knex migrations（生成 SQL 时分别为 pg/mysql 输出）
- 避免触发器/复杂 JSON 查询（跨方言差异大）
- 所有 DDL 都可重放：本地个人使用允许重建 DB（仍保留迁移历史）

