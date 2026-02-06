# RPC Contract（替代 Tauri commands）

> 目标：保持前端调用方式最小改动：`invokeTauri` → `invokeRpc`，并且 command 名称尽量与旧项目一致。

## 通用协议

### Endpoint

- `POST /rpc`

### Request

```json
{
  "command": "string",
  "args": {}
}
```

### Response

成功：

```json
{ "ok": true, "data": {} }
```

失败：

```json
{
  "ok": false,
  "error": { "code": "string", "message": "string", "details": {} }
}
```

错误码建议（最小集合）：

- `BAD_REQUEST`
- `NOT_FOUND`
- `FORBIDDEN`
- `INTERNAL`

## Commands（1:1 必需）

> 注意：以下以“能力集合”列出；具体字段以迁移时从旧前端调用点反推为准（见 `work/migration/migration-matrix.md`）。

### FS / PathPicker / Snapshot

- `fs_get_home`
- `fs_list_dir`
- `fs_path_exists`
- `read_text_file`
- `write_text_file`
- `get_path_snapshot`

### LLM（Providers / Prompts / Agents）

- `list_llm_providers`
- `create_llm_provider`
- `update_llm_provider`
- `delete_llm_provider`

- `list_llm_prompts`
- `create_llm_prompt`
- `update_llm_prompt`
- `delete_llm_prompt`

- `list_llm_agents`
- `create_llm_agent`
- `update_llm_agent`
- `delete_llm_agent`

- `run_llm_agent`
  - `{ agentId, mode, outputKind, sourceMd, analysisMd? }`
  - prompt 拼装逻辑与旧项目保持一致（`prompt_md` / `prompt_id` / `resolve_*` 行为）

### Work Rules（`~/.work-rules`）

- `list_work_rules`
- `get_work_rule`
- `create_work_rule`
- `update_work_rule`
- `delete_work_rule`
- `export_work_rule`（`copy` / `symlink`）

### Analytics（Codex）

- `get_codex_analytics_config`
- `set_codex_analytics_config`
- `scan_codex_analytics_now`
- `clear_codex_analytics`
- `list_codex_session_days`
- `backfill_codex_analytics`

- `get_codex_leaderboard`
- `get_codex_skill_usage_details`

### Audit（Skill Audit）

- `get_git_snapshot`
- `list_git_skills_cmd`
- `run_skill_audit`

### Refinery（Managed skills / Export）

- `get_managed_skills`（最小 managed skills：由 `library_skills` 提供）
- `get_skill_snapshot`
- `export_refinery_skill`

### Sources / Library

- `list_codex_installed_skills`（扫描 `~/.codex/skills`）
- `list_library_skills`
- `import_library_skill_from_local`
- `import_library_skill_from_git`

## 前端替换规则（迁移提示）

- `src/lib/invokeTauri.ts` → `apps/web/src/lib/invokeRpc.ts`
- 统一处理 error shape：把 `{ok:false,error}` 映射为 throw（与旧版接近）
