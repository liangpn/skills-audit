# 验证与验收（Verification）

## 1. 核心验收来源（直接复用旧仓库规格）

本仓库将原样复用并作为验收口径（已复制到 `work/`）：

- Refinery：`work/skills-refinery/test-plan.md`
- Analytics：`work/analytics-codex/test-plan.md`

## 2. 每个里程碑的验证策略

### M0（文档）

- [ ] 文档结构与目录齐全
- [ ] backlog 可作为执行唯一依据

### M1（脚手架 + DB）

建议命令（网络可用且依赖安装后）：

- `pnpm install`
- `pnpm dev`
- `pnpm --filter @skills-audit/server db:migrate`

### M2（LLM）

- [ ] Providers/Prompts/Agents CRUD 完整
- [ ] `run_llm_agent` 输出可复刻旧行为（同输入得到同等格式输出）

### M3（FS/Snapshot）

- [ ] Snapshot 规则：跳过目录、大小/数量限制
- [ ] write 行为：路径安全校验（不越界写入）

### M4（Refinery）

- [ ] Diff hunks accept/reject 行为 1:1
- [ ] 导出后本地技能目录正确：`~/.codex/skills/<name>/SKILL.md`

### M5（Skill Audit）

- [ ] 本地目录预览：`get_path_snapshot` 可用
- [ ] Git 仓库预览：`get_git_snapshot` 可用（网络恢复后）
- [ ] 审计输出：`run_skill_audit` 产出 Markdown 报告

### M6（Work Rules）

- [ ] CRUD：list/get/create/update/delete 全链路可用
- [ ] export(copy|symlink)：
  - [ ] 不允许覆盖时报错
  - [ ] overwrite=true 时覆盖正确
- [ ] `.env` 载入：`~/.work-rules/.env` 中的 key 可被 provider api_key_env 读取（不覆盖已有 env）

### M7（Analytics）

- [ ] 游标行为 1:1：
  - enable 设置 EOF（不回溯）
  - backfill days 复位 offset
  - clear 置 EOF
  - retention 生效
