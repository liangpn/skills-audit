# Work Rules · 闭环测试计划（草案）

目标：验证 `WorkRulesPanel` 的 **CRUD + export(copy|symlink) + overwrite 行为** 能在本地闭环跑通，并符合 `work/migration/backlog.md` 的 M6 验收口径。

## 用例 1：列表与创建

1. 打开 `Work Rules` Tab
2. 点击创建（`Create` / `New` 等入口）
3. 输入 name：`codex-test-rule`
4. 预期：
   - 列表出现新条目
   - 能进入详情页/编辑区

## 用例 2：读取与更新

1. 打开 `codex-test-rule`
2. 修改 manifest（或 title/description 等字段）
3. 保存
4. 刷新页面
5. 预期：修改后的内容仍存在（后端持久化生效）

## 用例 3：导出（copy / symlink）

1. 在 `codex-test-rule` 上执行导出（copy）
2. 选择目标路径（保持默认或选择一个临时目录）
3. 预期：目标目录出现对应资产（manifest + 入口文件等）
4. 再执行导出（symlink）
5. 预期：若平台支持 symlink，则生成链接；否则给出明确错误提示

## 用例 4：覆盖策略

1. 对同一目标路径重复导出（overwrite=false）
2. 预期：提示冲突/拒绝覆盖
3. 选择 overwrite=true 再导出
4. 预期：覆盖成功

## 用例 5：删除

1. 删除 `codex-test-rule`
2. 预期：会出现应用内二次确认 modal（非浏览器原生 confirm），并且会停留等待点击
3. 点击确认删除
4. 预期：
   - 列表移除该条目
   - 再次打开应报 Not Found / 友好提示
