# Security & Privacy（本地个人使用）

## 1. 文件系统访问边界

原则：**最少惊扰（Least Surprise）**。

- 默认不扫描整盘
- 只允许用户在 UI 显式选择/输入的路径范围内读取
- 写入操作必须显式触发（例如 Refinery 导出、WorkRules 导出）
- `get_path_snapshot`/`read_text_file` 需限制：
  - 最大文件数/最大总字节
  - 跳过目录：`node_modules/`, `.git/`, `target/`, `dist/`, `build/` 等

## 2. Server 暴露面

- 仅监听 `127.0.0.1`
- 不做鉴权（个人本地使用假设）
- 不支持跨域开放给其他机器访问

## 3. API Keys（LLM）

兼容旧实现的折中方案：

- 允许在 DB 存 `api_key`（明文）——默认只在本机使用
- 同时支持 `api_key_env`（从 `process.env` 读取）
- 从 `~/.work-rules/.env` best-effort 加载（不覆盖已存在 env），以支持 “WorkRules 统一管理 key”

UI 提示策略：

- 明确提示 “仅本地存储，不上传”
- 支持一键清空 provider 的 `api_key`

## 4. 审计/提炼过程的安全声明

- **不会执行**被审计 skill 中的脚本/命令
- 只读取文本内容，用于构建 prompt 或生成 diff
- 对外部 git 仓库导入（library）仅做浅层读取（README/SKILL.md 等），不执行 hooks

