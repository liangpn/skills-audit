# skills-audit

本仓库是 `skills-hub`（`origin/feat/skills-audit`）fork 后新增能力的 **1:1** 本地 Web 迁移版。

## 文档

- 架构：`docs/architecture.md`
- DB：`docs/db/schema.md`
- RPC：`docs/api/rpc-contract.md`
- 迁移执行：`work/migration/README.md`
- 交接手册：`work/migration/handoff.md`

## 快速开始（依赖安装后）

```bash
pnpm install

# 选择一个 DB（二选一）
docker compose --profile postgres up -d
# docker compose --profile mysql up -d

pnpm dev
```
