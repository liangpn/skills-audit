# skills-audit 迁移交接手册（给下一会话/下一位执行者）

> 目标：让接手者在 **不读上下文聊天记录** 的前提下，能快速理解当前状态、如何继续推进、以及怎么把 worktree 的成果同步到你的本地分支 `feat/skills-audit`。

## 0. 一句话结论

`skills-audit/` 是在 `skills-hub` worktree 内新落地的 **本地 Web 版**（pnpm monorepo：web + server + shared），已把你 fork 后新增的 Tabs/能力 **按 1:1 parity** 迁移到这里（M0–M7 代码已落地），等待网络恢复后做依赖安装与实际跑通验收。

## 1. Source of truth / 基线

- 原仓库：`skills-hub`
- 分支：`origin/feat/skills-audit`
- 1:1 对齐基准提交：`7f9ff697a47149da16ab74bae91d13731828edfd`
- 新实现目录：`skills-audit/`（当前位于 `skills-hub` 的 worktree 内）

执行 Backlog 的唯一依据：

- `skills-audit/work/migration/backlog.md`
- `skills-audit/work/migration/verification.md`
- `skills-audit/work/migration/migration-matrix.md`

## 2. “是否依赖 skills-hub 源码文件”的说明（非常重要）

这里的“依赖”指 **源码引用**（import/require）原 `skills-hub` 目录内文件。

- 结论：`skills-audit/` **不依赖** `skills-hub` 的任何源码文件；所有需要的前端/后端逻辑已被迁移为 `skills-audit/` 内部的实现，并在 monorepo 内互相引用。
- 但：运行时会读写用户目录/调用系统 `git`（这是产品需求的一部分，不算依赖 skills-hub 文件）：
  - `~/.codex/skills`：Refinery export 输出到这里
  - `~/.codex/sessions`：Analytics 扫描 Codex rollout logs
  - `~/.work-rules`：Work Rules 资产库 + best-effort 加载 `~/.work-rules/.env`
  - 系统 `git`：Analytics 的 git-root 归一化 + git-cache clone

## 3. 当前已落地的里程碑（代码层面）

> 注意：由于本环境网络不可用，`pnpm install` 与实际运行验证 **尚未执行**（但代码与文档已落地）。

### M0（文档与 Backlog）

- `skills-audit/docs/*`、`skills-audit/work/migration/*` 已生成并更新为当前实现的命令名
- 已复制旧仓库规格文档到：
  - `skills-audit/work/skills-refinery/*`
  - `skills-audit/work/analytics-codex/*`

### M1（脚手架 + DB）

- pnpm workspace：`apps/web`、`apps/server`、`packages/shared`
- `docker-compose.yml` 支持 `postgres` / `mysql` profile（二选一）
- Knex migrations：已有 `settings` + LLM + library + analytics 表

### M2（LLM：providers/prompts/agents + run）

- Server：RPC commands + `run_llm_agent`（OpenAI-compatible / Anthropic / Gemini）
- Web：Providers/Prompts/Agents 面板迁移

### M3（FS / Snapshot / PathPicker）

- Server：`fs_get_home/fs_list_dir/fs_path_exists/read_text_file/write_text_file/get_path_snapshot`
- Web：`PathPickerModal`（替代 tauri dialog）

### M4（Refinery 1:1）

- Web：`RefineryPanel` + Monaco diff + hunks accept/reject（shared diff 逻辑在 `packages/shared`）
- Server：最小 Skill Library（`library_skills`）作为 managed skills 来源
  - `get_managed_skills/get_skill_snapshot`（兼容旧 panel）
  - `import_library_skill_from_local/import_library_skill_from_git`
  - `export_refinery_skill`（输出到 `~/.codex/skills/<name>/SKILL.md`）

### M5（Skill Audit 1:1）

- Web：`SkillAuditPanel` 迁移完成（不再依赖 tauri save/open）
- Server：实现
  - `get_git_snapshot`
  - `list_git_skills_cmd`（扫描 repo 内可能的 skills 目录）
  - `run_skill_audit`（基于 snapshot 构造输入 + 调用 LLM）

### M6（Work Rules 1:1）

- Web：`WorkRulesPanel` 迁移完成
- Server：完整 CRUD + export(copy|symlink) + overwrite
- `.env`：server 启动时 best-effort load `~/.work-rules/.env`（不覆盖已有 env）

### M7（Codex Analytics 1:1）

- DB：`skill_usage_events`、`codex_scan_cursors` migration 已落地
- Server：扫描/游标/回填/清空/保留期 + leaderboard/details/config
- Web：`CodexAnalyticsPanel` + `analytics/types.ts`

## 4. 目录结构与关键入口（接手者先看这里）

- Web Tabs 入口：`skills-audit/apps/web/src/App.tsx`
- Server 启动与 RPC 注册：`skills-audit/apps/server/src/index.ts`
- RPC 路由：`skills-audit/apps/server/src/rpc/route.ts`
- RPC 注册表：`skills-audit/apps/server/src/rpc/registerCommands.ts`
- Docs + Skills 架构地图（本地文档入口）：`skills-audit/work/migration/architecture-map.md`
- LLM：`skills-audit/apps/server/src/core/llm/*`
- Snapshot：`skills-audit/apps/server/src/core/fs/*`
- Audit：`skills-audit/apps/server/src/core/audit/skillAudit.ts`
- Work Rules：`skills-audit/apps/server/src/core/workRules/*`
- Git cache：`skills-audit/apps/server/src/core/git/gitCache.ts`
- Analytics：`skills-audit/apps/server/src/rpc/commands/analytics.ts`

## 5. 网络恢复后的“第一次跑通”步骤（强烈建议按顺序）

在 `skills-audit/` 目录下执行：

1) 安装依赖

```bash
pnpm install
```

2) 启动数据库（二选一）

```bash
docker compose --profile postgres up -d
# 或：
# docker compose --profile mysql up -d
```

3) 运行 migrations

```bash
pnpm --filter @skills-audit/server db:migrate
```

4) 启动 web + server

```bash
pnpm dev
```

5) 快速自检（可选但推荐）

```bash
# 全仓库（apps/web + apps/server + packages/shared）
pnpm lint
pnpm typecheck

# 仅后端（更快）
pnpm --filter @skills-audit/server lint
pnpm --filter @skills-audit/server typecheck
```

> 说明：当前仓库尚未配置自动化单测（无 `pnpm test`）；功能回归以 `work/**/test-plan.md` 为准。

5) 按规格验收

- Refinery：`skills-audit/work/skills-refinery/test-plan.md`
- Analytics：`skills-audit/work/analytics-codex/test-plan.md`

## 6. 已知限制 / 风险点（接手者要知道）

- 当前环境网络不可用导致：
  - 无法 `pnpm install` → 未能实际运行验证
  - 无法真实从 GitHub clone（git-cache clone 需网络）
- 只绑定本地：server 监听 `127.0.0.1`，不做登录鉴权（按“个人本地使用”默认）
- Analytics 的 `git` 归一化依赖本机 `git` 命令；如果用户机器没有 git，会退化到 workdir（或报错点需再确认）

## 7. 从 worktree handoff 到你本地分支 `feat/skills-audit`（推荐做法）

你的说明：`feat/skills-audit` 分支在 **当前 skills-hub repo** 里，你希望把 worktree 中的 `skills-audit/` 交接到本地 checkout，然后后续都在 `feat/skills-audit` 上继续。

### 推荐：worktree 先提交到临时分支，再在本地 merge

原因：避免同一个分支被多个 worktree 同时 checkout 导致冲突/锁。

在当前 worktree（这个目录）：

```bash
git switch -c codex/skills-audit-handoff
git add skills-audit
git commit -m "feat(skills-audit): migrate skills-hub features to local web"
```

在你本地主 checkout（你日常开发的那个目录）：

```bash
git switch feat/skills-audit
git merge codex/skills-audit-handoff
```

### 重要：不要提交 `.claude/`

本 worktree 下存在 `.claude/`（do-skill 状态），它不属于项目产物，建议不要纳入版本控制。

## 8. 后续工作建议（如果要继续增强/收尾）

1) 跑通首次运行（网络恢复后执行第 5 节）
2) 补最小自动化验证：
   - server：analytics parser/snapshot/workRules 的单测（如果你希望与 rust tests 对齐）
   - web：Refinery 的最小 e2e（analysis → optimize → diff → export）
3) 代码整理：
   - 把 UI tabs 的导航顺序/文案统一（i18n 资源已在 `skills-audit/apps/web/src/i18n/resources.ts`）
   - 把 RPC 错误码结构化（目前以 message 为主，后续可增强）

---

如接手者需要快速定位“某个 command 的实现在哪”，从 `skills-audit/apps/server/src/rpc/registerCommands.ts` 查起是最快的。
