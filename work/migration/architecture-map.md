# Architecture Map（Docs + Server-managed Skills）

> 目标：给新接手者一个“足够用的地图”，快速回答三个问题：
>
> 1) `work/` 文档体系怎么用、该把新文档放哪；
> 2) “server-managed skills” 在本项目里具体指什么、边界在哪里；
> 3) 想新增一个 doc / skill / skills 管理能力，应该改哪些模块。

## 1) Repo Module Map（以“功能/边界”为中心）

### Top-level

- `work/`：WIP 文档与执行记录（本项目事实来源 / source of truth）
- `docs/`：稳定后的长期参考文档（架构/协议/schema/安全）
- `apps/web/`：Web UI（Vite + React），按 Tab 划分面板组件
- `apps/server/`：Local Server（Fastify + RPC），负责 DB / FS / Git / LLM 调用
- `packages/shared/`：跨端共享逻辑（Refinery 的 diff / hunk 等）

### UI Tabs（apps/web）

- Refinery：skills 选择/会话/analysis+fusion+export；managed skills + installed skills + 本地导入
- Audit：git repo / 本地目录的 skills 快照与审计运行
- Analytics：扫描 `~/.codex/sessions/**/rollout-*.jsonl`，聚合 skill usage
- Work Rules：管理 `~/.work-rules`（CRUD + export）
- Providers / Prompts / Agents：LLM 资产配置与运行

### Server Subsystems（apps/server/src/core）

- `core/fs/*`：本地文件系统访问与快照（Snapshot 规则/安全边界）
- `core/git/*`：git cache（clone + best-effort fetch/reset），落地到 `~/.skills-audit/git-cache`
- `core/codex/*`：扫描 Codex 本机已安装 skills（`~/.codex/skills`，含 `.system/*`）
- `core/refinery/*`：导出新 skill 到 `~/.codex/skills/<name>/SKILL.md`
- `core/audit/*`：把 snapshot 转成审计输入（Markdown source），供 LLM 运行
- `core/llm/*`：provider base_url + prompt 拼装 + run
- `rpc/commands/*`：RPC 命令集合（对齐旧 `invokeTauri` 的 command 风格）

## 2) “Server-managed skills” 的定义与边界

本项目里与 “skills” 相关的来源有 3 类（不要混淆）：

### A) Managed skills（Library skills，server-managed）

- 定义：由 server 写入 DB 表 `library_skills` 的记录，UI 里显示为 “Managed”。
- 存储：DB 只保存 `root_path`（指向本地目录）+ `source_type/source_ref` 等元信息；**不会把内容复制进 DB**。
- root_path 的来源：
  - `source_type=local`：用户选定的本机目录
  - `source_type=git`：git clone 到 `~/.skills-audit/git-cache/<hash>` 后解析 subpath
- 快照：通过 `get_skill_snapshot` → `readSkillSnapshot({ root: root_path, ... })` 读取目录结构与 `SKILL.md`。

### B) Installed skills（Codex 本机已安装）

- 定义：存在于 `~/.codex/skills/<name>/` 的目录（含 `.system/<name>/`）。
- 列表：`list_codex_installed_skills` 扫描目录（含 symlink-to-dir），用于 Refinery 作为输入来源之一。
- 导出：`export_refinery_skill` 会写入 `~/.codex/skills/<name>/SKILL.md`（可 overwrite）。

### C) Git repo skills（用于 Audit）

- 定义：对任意 repoUrl clone 到 git-cache 后，从 repo 内扫描 `SKILL.md` 候选。
- 扫描规则（候选目录）：
  - repo root 的 `SKILL.md`（如果存在）
  - `skills/`、`skills/.curated/`、`skills/.experimental/`、`skills/.system/` 下的子目录（要求子目录内存在 `SKILL.md`）
- 用途：作为 Skill Audit 的输入候选（不是 “managed skills”）。

## 3) Data Flow Map（Refinery 的 skills 管理闭环）

### Managed skills（Library）

1. UI：`RefineryPanel` 调用 `get_managed_skills`
2. Server：`rpc/commands/refinery.ts` 查询 DB `library_skills`
3. UI：选择某条 skill 后调用 `get_skill_snapshot`
4. Server：`readSkillSnapshot(root_path)` 返回文件树 + `SKILL.md`

### Import to library（local/git）

1. UI：`import_library_skill_from_local` / `import_library_skill_from_git`
2. Server：校验路径或 clone repo → 解析 rootPath → upsert `library_skills`
3. UI：刷新 `get_managed_skills`

### Export to Codex skills

1. UI：`export_refinery_skill`（传 `{name, skillMd, overwrite}`）
2. Server：`core/refinery/exportSkill.ts` 写 `~/.codex/skills/<name>/SKILL.md`
3. UI：刷新 installed skills 列表

## 4) Where to Add Things（新增 doc / skill / 能力）

### 新增文档（Docs）

- 新功能/试验中的文档：新增到 `work/<feature>/`，建议包含：
  - `requirements.md`、`design.md`、`backlog.md`、`test-plan.md`、`progress.md`
- 稳定后的长期参考：移动/沉淀到 `docs/`（例如：`docs/architecture.md`、`docs/api/rpc-contract.md`）。
- 每次推进后的最小更新（强约束）：更新对应 feature 的进度记录 + 更新 `work/migration/verification.md` 的验收项/证据。

### 新增一个 skill（产物层面）

- 让 skill 出现在 “Installed (Codex)”：
  - 写入 `~/.codex/skills/<name>/SKILL.md`（推荐走 UI 的 export_refinery_skill）
  - 如果要标记为系统 skill：放到 `~/.codex/skills/.system/<name>/SKILL.md`

### 新增一个 server-managed skill（Library/Managed 列表里）

- 推荐路径：走 UI Import（本质是 RPC 写入 `library_skills`）。
- 如果要扩展 server-managed 的能力（例如删除、重命名、同步、hash 校验）：
  - Server：新增/扩展 `apps/server/src/rpc/commands/refinery.ts` 的 RPC commands
  - DB：新增 migrations（`apps/server/migrations/*`）
  - UI：在 `apps/web/src/components/refinery/RefineryPanel.tsx` 接入按钮/流程
  - 快照/安全约束：如涉及文件遍历，复用/扩展 `apps/server/src/core/fs/snapshot.ts`

## 5) Key Files（与本文最相关的 10 个）

- `work/README.md`
- `work/migration/handoff.md`
- `work/migration/verification.md`
- `docs/architecture.md`
- `apps/web/src/components/refinery/RefineryPanel.tsx`
- `apps/web/src/lib/invokeRpc.ts`
- `apps/server/src/index.ts`
- `apps/server/src/rpc/commands/refinery.ts`
- `apps/server/src/core/codex/installedSkills.ts`
- `apps/server/src/core/refinery/exportSkill.ts`

