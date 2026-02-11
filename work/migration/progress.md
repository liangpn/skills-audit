# Migration · Progress Log

## 2026-02-07

- ✅ 补充“Docs + Server-managed skills” 架构地图：`work/migration/architecture-map.md`
  - 说明了 `work/` 与 `docs/` 的边界与文档落点约定
  - 说明了三类 skills 来源（Managed/Installed/Git repo candidates）及对应数据流与关键文件

- ✅ M1（Postgres）迁移验证：Postgres 容器启动 + migrations 已落库（含 `settings` 等表）
  - 命令：`docker compose --profile postgres up -d`、`pnpm --filter @skills-audit/server db:migrate`
  - 证据：`docker exec skills-audit-postgres-1 psql ... "\\dt"` 输出包含 `settings/llm_*/skill_usage_events/...`（见 `work/migration/verification.md`）

- ✅ M3（FS/Snapshot）验证补齐：跳过目录 + 大小/数量限制 + write 安全校验
  - 证据：`/tmp/skills-audit-m3-get-path-snapshot.json`、`/tmp/skills-audit-m3-write-ok.json`、`/tmp/skills-audit-m3-write-no.json`

- ✅ PathPickerModal 体验补齐：增加分页 + 滚动条 + i18n + 文件/文件夹选择差异化提示
  - 影响入口：Refinery / Work Rules / Skill Audit 的 “选择文件夹/文件” 弹窗
