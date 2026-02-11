# Skill Audit · 闭环测试计划（草案）

目标：验证 `Audit` Tab（Skill Audit）的 **输入选择 → 快照构建 → 运行/报错路径** 可用，并符合 `work/migration/backlog.md` 的 M5 验收口径。

> 说明：`run_skill_audit` 依赖 LLM provider/agent 配置。若本环境未配置 key，应至少验证“阻塞提示清晰、不会崩溃、不会卡死”。

## 用例 1：打开与基本渲染

1. 打开 `Audit` Tab
2. 预期：页面正常渲染，能看到来源选择/运行按钮/输出区域（至少其一）

## 用例 2：基于本地路径快照

1. 选择一个本地 skills 目录（例如 `~/.codex/skills/brainstorming`）
2. 触发预览/快照（若有）
3. 预期：能看到文件树/README 或 `SKILL.md` 内容（截断策略提示如适用）

## 用例 3：Git 仓库快照（本地 repo）

1. 使用本地 git repo 路径（例如 `/tmp/skills-audit-git-skill-repo`）
2. 触发 `get_git_snapshot` / 列表技能候选（若 UI 支持）
3. 预期：快照构建成功；能列出候选 skill 目录（若有）

## 用例 4：运行审计（LLM 依赖）

1. 选择 agent/prompt/provider（如已配置）
2. 点击运行
3. 预期：
   - 成功：生成 Markdown 报告
   - 失败：给出明确错误（例如缺少 provider key），且 UI 不崩溃

