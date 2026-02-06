# 迁移执行总纲（Backlog Source of Truth）

## Source of Truth

- 源仓库：`skills-hub`
- 分支：`origin/feat/skills-audit`
- 基准提交（要求 1:1 对齐）：`7f9ff697a47149da16ab74bae91d13731828edfd`

> 说明：迁移时所有行为/交互差异都以该提交为准做回归对照。

## 迁移目标

- 新仓库：`skills-audit`（本地 Web App）
- 功能范围：只迁移 fork 后新增能力（以 `App.tsx` 新增 tabs 为准）
- DB：PostgreSQL 或 MySQL（二选一运行，通过配置切换）
- 交付策略：从第一步开始就在新仓库实现；按里程碑提交（分支前缀 `codex/`）

## 文档入口

- 架构：`docs/architecture.md`
- DB Schema：`docs/db/schema.md`
- RPC 契约：`docs/api/rpc-contract.md`
- 安全与隐私：`docs/security-and-privacy.md`

## 执行入口

- 迁移矩阵：`work/migration/migration-matrix.md`
- 迁移 Backlog：`work/migration/backlog.md`
- 验收与验证：`work/migration/verification.md`

