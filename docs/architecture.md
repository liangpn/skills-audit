# `skills-audit` 架构（本地 Web App）

> 目标：把 `skills-hub`（`origin/feat/skills-audit`）分支上 fork 后新增能力 **1:1** 迁移到一个“本地个人使用”的 Web App。

## 1. 系统边界（System Boundary）

本项目只面向**个人本地使用**：

- **Web UI**：浏览器访问（`http://127.0.0.1:<WEB_PORT>`）
- **Local Server**：仅监听 `127.0.0.1`（不做登录鉴权）
- **Local DB**：PostgreSQL 或 MySQL（二选一运行，通过配置切换）
- **Local Filesystem**：只读写用户显式选择的路径（最少惊扰）
- **LLM Providers**：支持 OpenAI / Anthropic / Gemini（均以 HTTP API 方式调用）

非目标（Parity 之后再考虑）：

- 多人协作、账号体系、远程部署
- skills-hub 的完整“多工具托管/同步/onboarding”链路（本仓库只保留最小 Skill Library 以支撑 Refinery）

## 2. 模块划分（按 UI Tab / 业务能力）

与 `skills-hub` 新增的 tabs 对齐（1:1 迁移范围）：

- **Refinery**：skills 提炼/融合/优化、review comments、Monaco diff、hunks accept/reject、导出
- **Audit**：Skill Audit（快照输入构造 + agent 执行 + 结果输出）
- **Analytics**：Codex 使用统计（jsonl rollout 扫描、游标、回填、榜单/详情）
- **Work Rules**：本地规则资产库 `~/.work-rules` 管理与导出
- **Providers / Prompts / Agents**：LLM 三件套配置与执行
- **Skill Library（最小版）**：为 Refinery 提供“可选来源”和缓存（替代 hub 的 managed skills 大而全能力）

## 3. 运行时（Runtime）

默认建议端口（可配置）：

- `SERVER_PORT=17777`（RPC 服务）
- `WEB_PORT=17778`（Web UI）

目录约定：

- Work Rules 根目录：`~/.work-rules`
- Codex skills（可选扫描来源）：`~/.codex/skills`
- （可选）Library skills：由用户导入本地目录或 Git 仓库，记录在 DB

后台任务（可选，按需触发，不常驻轮询）：

- Analytics 扫描：用户在 UI 点击 “Scan now / Backfill”

## 4. 前后端接口风格（RPC）

为了最小化前端改动，保留“command 风格”的调用方式：

- 单一入口：`POST /rpc`
- request：`{ "command": "string", "args": { ... } }`
- response：
  - 成功：`{ "ok": true, "data": any }`
  - 失败：`{ "ok": false, "error": { "code": string, "message": string, "details"?: any } }`

迁移策略：

- `invokeTauri("command", args)` → `invokeRpc("command", args)`（1:1 对齐 command 名）

## 5. 数据持久化（PG/MySQL）

原则：

- 兼容 PG/MySQL：尽量避免方言差异
- ID：统一 `CHAR(36)` 存 UUID 字符串
- 时间：统一 `BIGINT`（毫秒）
- 幂等：analytics/events 强约束（`UNIQUE(tool, log_path, log_line)`）

详细表结构见 `docs/db/schema.md`。

