# Skills Refinery · Progress Log

## 2026-02-06

### 环境

- Web：`http://localhost:17778/`
- 使用 Chrome CDP：`9222`（`--user-data-dir=/tmp/chrome-cdp-codex`）
- agent-browser 约定前缀：
  - `HOME=/tmp/codex-home-agent-browser`
  - `AGENT_BROWSER_SESSION=skills-audit-cdp`
  - `agent-browser --cdp 9222 ...`

### 回归进度（对照 `work/skills-refinery/test-plan.md`）

- 用例 2（从本机已安装 skills 加入会话）：✅
  - 从 “Installed (Codex)” 双击加入会话：`baoyu-format-markdown`、`brainstorming`
  - 会话区出现 2 条，按钮禁用状态正确（首条 Move up disabled / 末条 Move down disabled）
  - 备注可编辑（placeholder `Note (optional)`）
  - 支持调整顺序（Move up/down）
  - 支持移除（Remove）
  - 证据截图（/tmp）：
    - `/tmp/skills-audit-refinery-20260206-05-session-added.png`
    - `/tmp/skills-audit-refinery-20260206-06-notes.png`
    - `/tmp/skills-audit-refinery-20260206-07-reordered.png`
    - `/tmp/skills-audit-refinery-20260206-08-reordered-back.png`
    - `/tmp/skills-audit-refinery-20260206-09-removed-one.png`
  - 补充证据（/tmp 文本快照，避免截图权限/超时波动）：
    - `/tmp/skills-audit-refinery-after-add-session2-snapshot.txt`
    - `/tmp/skills-audit-refinery-session2-snapshot.txt`

- 用例 3（URL 导入候选加入会话）：⏳
  - Import 菜单可展开（含 “Import to library (Git)”）✅
  - 但在自动化过程中遇到 agent-browser 会话 socket 偶发失败（`Failed to connect ... os error 2`），需要按 `AGENTS.md` 约定每组动作前先 `agent-browser connect 9222` 后再继续。
  - 本轮对话限制：不允许使用 `eval`，因此该用例尽量采用 `find/fill/dialog/snapshot` 验证；如仍不稳定，将作为 blocker 记录并后续补测。
  - ✅ 后端导入验证（本地 git repo 路径作为 repoUrl）：成功写入 managed skills（不会写入 `~/.codex/skills`，而是落在 `~/.skills-audit/git-cache`）
  - ✅ UI managed skills 可见：Search 过滤 `my-skill-git` 后出现 `my-skill-git git`
  - ✅ 可加入会话并预览：Preview 显示 `Snapshot root ... SKILL.md`，且文件树包含 `SKILL.md`
  - 证据（/tmp 文本快照）：
    - `/tmp/skills-audit-refinery-filtered-myskill-snapshot.txt`
    - `/tmp/skills-audit-refinery-myskill-session-snapshot.txt`

- 用例 4（生成 Snapshot 并预览）：✅
  - 选择会话中的 skill 后，Preview 区显示文件树 + `SKILL.md` 内容（能看到 `Snapshot root ... SKILL.md` 以及 `name/description` 头部）
  - 证据（/tmp 文本快照）：
    - `/tmp/skills-audit-refinery-after-add-session2-snapshot.txt`
    - `/tmp/skills-audit-refinery-session2-snapshot.txt`

- 用例 6（导出新 skill）：✅（不依赖 LLM，使用手动编辑 fused result 作为导出内容）
  - 在 “Create Skill” 弹窗中切到 `Edit`，手动填入一段最小 `SKILL.md` 内容，然后导出：
    - 生成：`/Users/liangpn/.codex/skills/my-refined-skill/SKILL.md`
    - UI 列表出现：`my-refined-skill /Users/liangpn/.codex/skills/my-refined-skill`
  - 再次导出同名（overwrite=false 默认）：未覆盖原文件（mtime 不变），UI 提示冲突（见截图）
  - 证据截图（/tmp）：
    - `/tmp/skills-audit-refinery-exported-skill.png`
    - `/tmp/skills-audit-refinery-export-conflict.png`

## 2026-02-07

### LLM 相关用例补测（对照 `work/skills-refinery/test-plan.md`）

- 用例 5（生成点评报告）：✅
  - 使用 `skills-audit-agent` 运行 `Analysis`，右侧生成了结构化报告（包含“相似/冗余/建议合并/风险点”等内容）
  - 证据截图（/tmp）：
    - `/tmp/skills-audit-refinery-usecase5-analysis.png`

- 用例 7（行评论 Review）：✅（基础闭环）
  - 在 analysis result 中按行点击 “+” 打开评论框，保存后 `Review · 1` / `Proceed · 1` 计数更新
  - 删除该行最后一条评论后，评论卡片关闭，计数回到 `0`
  - 证据截图（/tmp）：
    - `/tmp/skills-audit-refinery-uc7-comment-added.png`
    - `/tmp/skills-audit-refinery-uc7-comment-deleted.png`

- 用例 8（fence unwrap）：✅
  - 手动在 `Fusion -> Edit` 写入最外层单个 ```md fence 包裹的 markdown，`Preview` 能正确渲染为普通 markdown（不是整段 code block）
  - 在 `Analysis` 视图中仍可按行点 “+” 添加/删除评论（说明不会退化为“整段只有一个 +”）
  - 证据截图（/tmp）：
    - `/tmp/skills-audit-refinery-usecase8-fence-preview.png`

### M4 补测：optimize diff hunks accept/reject（对齐迁移验收）

- ✅ Diff hunks accept/reject 行为闭环
  - 从 `Proceed` 进入 diff 模式，显示 “剩余 N 处改动待处理”，并可逐条接受/拒绝
  - 接受 1 处后 `剩余` 计数从 2 → 1；拒绝最后 1 处后回到 “优化后版本” 视图并可保存产物
  - 证据（/tmp 文本快照 + 产物文件）：
    - `/tmp/skills-audit-refinery-after-fusion-snapshot.txt`（Fusion 完成，产出 fused result）
    - `/tmp/skills-audit-refinery-analysis-tab-after-run-snapshot2.txt`（Analysis 完成，产出分析报告）
    - `/tmp/skills-audit-refinery-optimize-diff-snapshot.txt`（diff 模式：剩余 2 处待处理）
    - `/tmp/skills-audit-refinery-optimize-after-accept-snapshot.txt`（接受 1 处：剩余 1 处待处理）
    - `/tmp/skills-audit-refinery-optimize-after-reject-snapshot.txt`（拒绝最后 1 处：回到“优化后版本”）
    - `/tmp/skills-audit-refinery-optimize-output.md`（保存后的优化产物）

### 代码定位（Managed skills / Library skills / Export skill）

- UI 调用点：`apps/web/src/components/refinery/RefineryPanel.tsx`
  - `get_managed_skills`：加载 managed skills 列表
  - `import_library_skill_from_local` / `import_library_skill_from_git`：导入到 library（managed skills 来源）
  - `get_skill_snapshot`：按 skill id 读取快照
  - `export_refinery_skill`：导出到 `~/.codex/skills/<name>/SKILL.md`
- RPC 实现：`apps/server/src/rpc/commands/refinery.ts`
- Skill Library 存储：DB 表 `library_skills`（`apps/server/migrations/20260205001000_create_library_skills.js`）
- Export 落点：`apps/server/src/core/refinery/exportSkill.ts`（写入 `os.homedir()/.codex/skills`）

### 备注

- `agent-browser` 对 “+” 行评论按钮的 click 有时会被 `.md-line-gutter` 拦截；更稳的做法是先 hover 行容器，再点行内按钮：
  - `hover ":nth-match(.md-line, 1)"`
  - `click ":nth-match(.md-line, 1) button[aria-label='Add comment']"`

### 备注（工具选择）

- 尝试切换到 Playwright CLI 作为回归工具，但在 Codex sandbox 下遇到写入 `~/Library/Caches/ms-playwright` 的权限限制（`EPERM ... ms-playwright/daemon`），因此本轮回归继续使用 `agent-browser`。

- 用例 1（从 Hub 托管 skills 加入会话）：未测（当前 UI 仅看到 Installed/Managed，本用例待补充口径或等 Hub 列表接入）

## 2026-02-08

### UI：库 Skills 可删除 + i18n 补齐

- ✅ 库（Managed skills / `library_skills`）列表支持 “从库移除”（仅删除 DB 记录，不删磁盘文件）
- ✅ 修身炉左侧列表补齐中文：
  - 列头从 `Skill` → `技能`
  - `source_type` 从 `local/git/builtin` → `本地/Git/内置`
  - 证据（/tmp 文本快照）：`/tmp/skills-audit-refinery-i18n-snapshot.txt`

## 2026-02-10

### 修复：Refinery「融合 / 分析」触发 `{"ok":false,"error":{"code":"INTERNAL","message":"fetch failed"}}`

- 根因：Node `fetch`（undici）在 DNS 返回 IPv6 优先且网络 IPv6 不可用时，连接 `right.codes:443` 可能触发 `UND_ERR_CONNECT_TIMEOUT`，从而在 UI 侧表现为 `fetch failed`
- 修复：
  - `apps/server/src/index.ts`：默认 `dns.setDefaultResultOrder('ipv4first')`，可用 `SKILLS_AUDIT_DNS_RESULT_ORDER` 覆盖
  - `apps/server/src/core/llm/runLlm.ts`：
    - 补全请求失败的 `cause` 信息（并对 URL 中的 `key=` 做脱敏），便于直接定位 `ENOTFOUND/ECONNREFUSED/UND_ERR_*` 等
    - LLM 请求改为 `http(s).request`（首选 IPv4 + 失败后 fallback），规避 undici 偶发 `UND_ERR_CONNECT_TIMEOUT`
- 证据：`/tmp/skills-audit-llm-dns-ipv4first.txt`
- 额外证据：`/tmp/skills-audit-llm-ipv4-https-request.txt`

### UI：生成 Skill（Diff）底部操作条位置异常

- 现象：在「生成 Skill」的 diff/预览区域，底部操作条（`保存`）会遮挡内容，看起来像在固定高度悬浮
- 修复：导出 Work Rule / Skill 两个 modal 把 `.modal-footer` 从 `.modal-body` 内移到 `.modal` 直系子节点，避免嵌套滚动容器导致 footer 覆盖内容
  - 代码：`apps/web/src/components/refinery/RefineryPanel.tsx`
  - 自检：`pnpm --filter @skills-audit/web typecheck` 通过

### UI：生成 Skill（Optimize diff）出现“外层滚动条”

- 现象：在 optimize diff（MonacoDiffEditor）视图里，modal body 仍出现额外滚动条（与 Monaco 内部滚动叠加）
- 修复：让 diff 视图改为“diff pane 填充剩余高度 + Monaco 高度 100%”的 flex 布局，减少 modal-body 额外滚动
  - 代码：`apps/web/src/components/refinery/RefineryPanel.tsx`、`apps/web/src/App.css`
  - 自检：`pnpm --filter @skills-audit/web typecheck` 通过
- 补充：diff 视图禁用 `.modal-body` 滚动（`overflow: hidden`），避免“双滚动条”
  - 代码：`apps/web/src/components/refinery/RefineryPanel.tsx`、`apps/web/src/App.css`
- 补充：修复 diff 视图 Monaco 空白渲染（初始容器尺寸为 0 时未触发 layout）
  - 做法：在 MonacoDiffEditor `onMount` 后多次触发 `editor.layout()`（`rAF` + `setTimeout`），确保 modal 打开后尺寸变化能刷新布局
  - 代码：`apps/web/src/components/refinery/RefineryPanel.tsx`
- 补充：diff 模式下强制 modal 使用“满高”布局（`height: calc(100vh - 48px)`），避免 flex 子元素在 `max-height` 下被压扁导致 Monaco 计算高度异常
  - 代码：`apps/web/src/components/refinery/RefineryPanel.tsx`、`apps/web/src/App.css`
