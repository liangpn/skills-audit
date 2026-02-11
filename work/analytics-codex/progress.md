# Codex 使用统计（Analytics v1）进度记录

## 里程碑

- M0：需求与设计确认
- M1：后端数据层（表 + 迁移 + 扫描器 + 定时/清理）
- M2：前端 Analytics 页面（Tabs + 榜单 + 详情 + 设置）
- M3：闭环测试通过（覆盖增量、去重、清空、保留期）

## 日志

### 2026-01-28

- ✅ 需求口径确认：仅 Codex、仅 `~/.codex/skills/**`（含 `.system/*`）、只扫 `~/.codex/sessions/**/rollout-*.jsonl`
- ✅ 不回溯历史：启用时设置游标为 EOF
- ✅ 扫描周期默认 5min、最小 5min
- ✅ 保留期默认开启 30 天 + 支持手动清空
- ✅ 后端：Knex migrations（Postgres/MySQL；usage events + cursors）
- ✅ 后端：扫描器（增量/幂等、git root 归一化、`.system/*` 标记为系统技能）
- ✅ 后端：Tauri commands（config/scan/clear/leaderboard/details）
- ✅ 前端：Tabs（Skills/Analytics）+ Codex Analytics 页面（设置 + 榜单 + 详情）

### 2026-02-06

- ✅ 按 `work/analytics-codex/test-plan.md` 完成闭环回归（增量/去重/清空/保留期/榜单/详情）
- ✅ 结束时将状态恢复到“默认安全态”：
  - analytics 关闭
  - retention days 恢复为 30
  - range 恢复为 24h
- 证据截图（/tmp）：
  - `/tmp/skills-audit-analytics-7-all-range.png`
  - `/tmp/skills-audit-analytics-13-details.png`
  - `/tmp/skills-audit-analytics-15-restored.png`

### 2026-02-08

- ✅ UI 结构对齐 legacy（skills-hub/Tauri）：
  - 两列布局：左侧“设置/回填/说明”，右侧“排行榜 + 详情（同一卡片内）”
  - 时间范围切换改回 pills（24h/7天/全部）
  - `.system/*` skills 展示 “System/系统” 标签
- ✅ 统计口径调整：即使本机未安装/已卸载，也会计数并在榜单标记“未安装/已卸载”
- ✅ 历史回填交互增强：
  - “回填所选/立即扫描”在执行中显示 `加载中...`
  - 回填完成后弹出 toast，提示扫描汇总与命中/跳过/重复统计（便于解释“回填后但 24h 仍为空”或“全部被跳过：不在 ~/.codex/skills”）
- 证据截图（/tmp）：
  - `/tmp/skills-audit-analytics-ui-parity-2026-02-08.png`
  - `/tmp/skills-audit-analytics-range-7d-2026-02-08.png`
  - `/tmp/skills-audit-analytics-range-all-empty-2026-02-08.png`
  - `/tmp/skills-audit-analytics-missing-badge-2026-02-08.png`
