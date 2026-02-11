# 验证与验收（Verification）

## 1. 核心验收来源（直接复用旧仓库规格）

本仓库将原样复用并作为验收口径（已复制到 `work/`）：

- Refinery：`work/skills-refinery/test-plan.md`
- Analytics：`work/analytics-codex/test-plan.md`

## 2. 每个里程碑的验证策略

### M0（文档）

- [x] 文档结构与目录齐全
- [x] backlog 可作为执行唯一依据
- [x] Docs + Server-managed skills 架构地图已补充：`work/migration/architecture-map.md`
- [x] 本仓库的 lint/typecheck/回归入口已梳理并记录（见 `work/migration/handoff.md`）

### M1（脚手架 + DB）

建议命令（网络可用且依赖安装后）：

- `pnpm install`
- `pnpm dev`
- `pnpm --filter @skills-audit/server db:migrate`

已验证（Postgres）：

- [x] `docker compose --profile postgres up -d`
- [x] `pnpm --filter @skills-audit/server db:migrate`
- [x] 表已创建：`settings/llm_*/library_skills/skill_usage_events/codex_scan_cursors` 等（通过 `docker exec ... psql -c "\\dt"` 验证）

### M2（LLM）

- [x] Providers/Prompts/Agents CRUD 可用（至少已能创建 agent 并在 Refinery/Skill Audit 中选择运行）
- [x] `run_llm_agent` 输出可复刻旧行为（同输入得到同等格式输出）

### M3（FS/Snapshot）

- [x] Snapshot 规则：跳过目录、大小/数量限制
- [x] write 行为：路径安全校验（不越界写入）

### M4（Refinery）

- [x] Diff hunks accept/reject 行为 1:1
- [x] 导出后本地技能目录正确：`~/.codex/skills/<name>/SKILL.md`

### M5（Skill Audit）

- [x] 本地目录预览：`get_path_snapshot` 可用
- [x] Git 仓库预览：`get_git_snapshot` 可用（本地 repo 可用；网络恢复后再补 GitHub 场景）
- [x] 审计输出：`run_skill_audit` 产出 Markdown 报告

### M6（Work Rules）

- [x] CRUD：list/get/create/update/delete 全链路可用
- [x] export(copy|symlink)：
  - [x] 不允许覆盖时报错
  - [x] overwrite=true 时覆盖正确
- [x] `.env` 载入：`~/.work-rules/.env` 中的 key 可被 provider api_key_env 读取（不覆盖已有 env）

### M7（Analytics）

- [x] 游标行为 1:1：
  - [x] enable 设置 EOF（不回溯）
  - [x] backfill days 复位 offset
  - [x] clear 置 EOF
  - [x] retention 生效

## 3. 验证记录（Evidence Log）

### 2026-02-06

- ✅ Analytics 回归：已按 `work/analytics-codex/test-plan.md` 跑通并记录证据（详见 `work/analytics-codex/progress.md`）
- ⏳ Refinery 回归：用例 2 已完成（会话添加/备注/排序/移除），用例 3 起步（Import 菜单/导入 Git）在自动化中遇到 agent-browser 会话不稳定，需要按 `AGENTS.md` 的 `connect 9222` 约定拆分执行与重试（详见 `work/skills-refinery/progress.md`）

### 2026-02-07

- ✅ Work Rules 回归（部分闭环）：已完成 list/create 打开、edit 持久化、export(copy|symlink) 与 overwrite 行为（详见 `work/work-rules/progress.md`）
  - 证据：`/tmp/skills-audit-work-rules-library.png`、`/tmp/skills-audit-work-rules-overwrite-false.png`
  - 产物：`/tmp/skills-audit-work-rules-export/AGENTS.md`、`/tmp/skills-audit-work-rules-export-symlink/AGENTS.md`
  - ✅ Delete 二次确认已改为应用内 modal，可用自动化点击确认完成闭环
    - 证据：`/tmp/skills-audit-work-rules-delete-modal.png`、`/tmp/skills-audit-work-rules-after-delete.png`
  - ✅ `.env` 载入：用户已验证 `~/.work-rules/.env` 可被 server best-effort load，并供 provider 的 `api_key_env` 读取

- ✅ 全局 UI：顶部 Tab 高亮样式增强 + 右上角中英切换按钮恢复
  - 证据：`/tmp/skills-audit-header-tabs-active.png`、`/tmp/skills-audit-language-zh.png`、`/tmp/skills-audit-analytics-active-tab.png`
  - 补充：中文 Tab 文案已补齐（模型服务供应商/提示词/智能体/技能）
    - 证据：`/tmp/skills-audit-tabs-zh-providers-snapshot.txt`

- ✅ 工程自检：`pnpm -r typecheck` 与 `pnpm -r lint` 通过

- ✅ 工程命令梳理：已确认当前无自动化单测/预提交钩子；lint/typecheck 入口以 `package.json` 与 `apps/*/eslint.config.js` 为准（见 `work/migration/handoff.md`）

- ✅ Refinery 用例 6（导出新 skill）：通过手动编辑 fused result 导出 `my-refined-skill`（详见 `work/skills-refinery/progress.md`）
  - 证据：`/tmp/skills-audit-refinery-exported-skill.png`、`/tmp/skills-audit-refinery-export-conflict.png`

- ✅ Refinery 代码定位补全：已在 `work/skills-refinery/progress.md` 记录 managed/library/export 相关 RPC 与存储落点（便于新会话快速定位）

- ✅ Skill Audit 快照链路：本地目录快照 + 本地 git repo 快照均可预览（详见 `work/skill-audit/progress.md`）
  - 证据：`/tmp/skills-audit-skill-audit-local-snapshot.png`、`/tmp/skills-audit-skill-audit-git-snapshot.png`
  - blocker：LLM 未配置（无 Agents），审计运行仅能验证阻塞提示与 UI 稳定性：`/tmp/skills-audit-skill-audit-run-no-agent.png`

- ✅ Refinery LLM 相关用例补测：已配置 `skills-audit-agent` 后，analysis report + 行评论闭环可用（详见 `work/skills-refinery/progress.md`）
  - 证据：`/tmp/skills-audit-refinery-usecase5-analysis.png`、`/tmp/skills-audit-refinery-uc7-comment-added.png`、`/tmp/skills-audit-refinery-uc7-comment-deleted.png`、`/tmp/skills-audit-refinery-usecase8-fence-preview.png`

- ✅ Skill Audit 用例 4（LLM 审计运行）：选择本地 repo skill（`/tmp/skills-audit-git-skill-repo` -> `my-skill`）后可生成结构化审计报告（详见 `work/skill-audit/progress.md`）
  - 证据：`/tmp/skills-audit-skill-audit-select-skill.png`、`/tmp/skills-audit-skill-audit-after-run.png`

- ✅ 架构梳理（Docs + Server-managed skills）：补充模块地图、关键文件与扩展点（详见 `work/migration/architecture-map.md`）

- ✅ M2/M4 闭环补测（Fusion/Analysis/Optimize + diff hunks accept/reject）
  - Fusion：`/tmp/skills-audit-refinery-after-fusion-snapshot.txt`
  - Analysis：`/tmp/skills-audit-refinery-analysis-tab-after-run-snapshot2.txt`
  - Optimize/diff：`/tmp/skills-audit-refinery-optimize-diff-snapshot.txt`、`/tmp/skills-audit-refinery-optimize-after-accept-snapshot.txt`、`/tmp/skills-audit-refinery-optimize-after-reject-snapshot.txt`
  - Optimize 保存产物：`/tmp/skills-audit-refinery-optimize-output.md`

- ✅ M3（FS/Snapshot）补测：跳过目录 + 大小/数量限制 + write 安全校验
  - `get_path_snapshot`：跳过 `node_modules`，最多返回 `2000` files，且 `SKILL.md` > 256KB 会提示 `file too large`
    - 证据：`/tmp/skills-audit-m3-get-path-snapshot.json`
  - `write_text_file`：允许写 `/tmp`，拒绝写 `/var/tmp`（越界写入）
    - 证据：`/tmp/skills-audit-m3-write-ok.json`、`/tmp/skills-audit-m3-write-no.json`

### 2026-02-08

- ✅ Analytics UI 结构对齐 legacy（skills-hub/Tauri）：右侧榜单使用时间范围 pills；详情内嵌在榜单下方；回填区域归位左侧设置卡片
  - 证据：`/tmp/skills-audit-analytics-ui-parity-2026-02-08.png`、`/tmp/skills-audit-analytics-range-7d-2026-02-08.png`、`/tmp/skills-audit-analytics-range-all-empty-2026-02-08.png`
  - 进度记录：`work/analytics-codex/progress.md`
- ✅ 工程自检：`pnpm --filter @skills-audit/web typecheck` 通过
- ✅ Analytics 回填反馈：回填完成后 toast 展示扫描汇总与命中/跳过/重复统计，便于确认“已执行但新增为 0 / 全部被跳过”等情况
- ✅ Analytics 口径更新：即使本机当前未安装/已卸载的 skill 也会计数并展示（UI 标记为“未安装/已卸载”）
  - 证据：`/tmp/skills-audit-analytics-missing-badge-2026-02-08.png`

### 2026-02-10

- ✅ 修复：Refinery「融合 / 分析」触发 `INTERNAL fetch failed`（undici connect timeout / DNS IPv6 优先）导致无法请求模型
  - 证据：`/tmp/skills-audit-llm-dns-ipv4first.txt`
  - 补充证据：`/tmp/skills-audit-llm-ipv4-https-request.txt`

- ✅ UI 修复：Refinery「生成 Skill」diff/预览区域底部操作条（保存）不再遮挡内容（footer 布局从 body 内挪到 modal 直系子节点）
  - 自检：`pnpm --filter @skills-audit/web typecheck`

- ✅ UI 调整：Refinery optimize diff 视图减少“外层滚动条”（diff pane flex 填充 + Monaco 高度 100%）
  - 自检：`pnpm --filter @skills-audit/web typecheck`
  - 补充：Monaco diff 初次渲染空白时可自动触发布局刷新（`editor.layout()`）
  - 补充：diff 模式 modal 使用满高布局（`modal--fill`）
