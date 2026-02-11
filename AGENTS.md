# skills-audit · AGENTS.md（行动方针 / 工作文档体系）

本文件用于约束后续所有会话的协作方式：**做什么、怎么做、产物放哪、怎么验证**。默认以 `work/` 下的文档为“项目事实来源（source of truth）”。

## 1) 文档体系（必须维护）

### Source of truth（优先级从高到低）

1. `work/migration/handoff.md`：交接手册（新会话快速上手入口）
2. `work/migration/backlog.md`：执行顺序（可执行清单）
3. `work/migration/verification.md`：验收口径（用例/检查项）
4. Feature 文档：例如
   - `work/analytics-codex/*`
   - `work/skills-refinery/*`

### 每次推进后的“最小文档更新”

完成一个可验证的步骤后，至少要做两件事：

- 在对应 feature 目录记录进度（如：新增/更新 `progress.md` 或在已有记录中追加一条）
- 在 `work/migration/verification.md` 勾选/补充你刚完成的验证项（以及遇到的 blocker）
- 如果该步骤对应 `work/migration/backlog.md` 的某个里程碑验收项，且**已经跑完对应测试/用例并通过**，需要把 backlog 中对应项同步勾选为已完成，并在括号里补一个证据指针（progress/截图路径/verification 记录）

> 目标：让接手者不看聊天记录也能从文档复盘“现在到哪一步、证据是什么、下一步做什么”。

## 2) 本地运行约定

### 启动（常用）

```bash
pnpm dev
```

- Web：`http://localhost:17778/`
- Server：`http://127.0.0.1:17777`

### 数据库（Postgres）

```bash
docker compose --profile postgres up -d
pnpm --filter @skills-audit/server db:migrate
```

## 3) UI 回归 / 自回归（agent-browser）

默认使用 `agent-browser` 跑 UI 回归（与当前环境权限模型更兼容）。

### 你需要手动启动一次 Chrome（用户侧，可选但推荐）

> 说明：使用 CDP（9222）可以减少浏览器启动/缓存相关的不确定性。

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --remote-debugging-port=9222 \
  --user-data-dir=/tmp/chrome-cdp-codex
```

### Agent 侧执行约定（固定前缀）

所有 `agent-browser` 命令统一带上：

- `--cdp 9222`
- `AGENT_BROWSER_SESSION=skills-audit-cdp`（避免与其他会话抢 socket/state）
- `HOME` 指向可写目录（确保状态目录可写，绕开 Home 权限波动）
  - 推荐（sandbox 最稳）：`HOME=/tmp/codex-home-agent-browser`
  - 备选（本地非 sandbox 也可）：`HOME=$PWD/.codex/home-agent-browser`（项目内可写目录）

> 重要：在 Codex `workspace-write` sandbox 下，`agent-browser` 需要在 `$HOME/.agent-browser/` 下创建 **unix socket / pid** 等状态文件；该行为在项目目录下有概率被限制（会报 `Failed to create socket directory: Operation not permitted` 并触发 “retry without sandbox?” 弹窗）。因此本项目默认推荐把 `HOME` 指向 `/tmp`。

> 为什么即使 Chrome 已经使用了 `--user-data-dir=/tmp/...`，仍然建议设置 `HOME=/tmp/...`：
> `agent-browser` 自己也会启动/连接一个本地 daemon，并默认在 `$HOME/.agent-browser/` 下创建 pid/sock（例如 `default.pid`、`default.sock`）。
> 在 Codex sandbox（`workspace-write`）下写真实 Home 目录可能失败，从而触发 “command failed; retry without sandbox?” 弹窗。

示例：

```bash
mkdir -p /tmp/codex-home-agent-browser
HOME=/tmp/codex-home-agent-browser AGENT_BROWSER_SESSION=skills-audit-cdp agent-browser connect 9222
HOME=/tmp/codex-home-agent-browser AGENT_BROWSER_SESSION=skills-audit-cdp agent-browser --cdp 9222 open http://localhost:17778/
HOME=/tmp/codex-home-agent-browser AGENT_BROWSER_SESSION=skills-audit-cdp agent-browser --cdp 9222 wait 5000
HOME=/tmp/codex-home-agent-browser AGENT_BROWSER_SESSION=skills-audit-cdp agent-browser --cdp 9222 screenshot /tmp/skills-audit-xxx.png
```

> 注意：在 `--cdp 9222` 模式下，本项目实测 “snapshot refs” 的点击并不稳定（例如 `agent-browser click @e1` 有概率被当成 CSS selector 解析并报错）。因此回归流程里**默认不要依赖 @refs 点击**，更稳的做法是用语义 locator / CSS 选择器：
>
> - 语义：`agent-browser find role button click --name "删除"`、`agent-browser find text "Overwrite?" click`
> - CSS：`agent-browser click "button[aria-label='删除']"`、`agent-browser click ".modal .btn-danger"`
> - 必要时用 `find nth` 精确定位：`agent-browser find nth 3 ".top-tabs .top-tab" click`
>
> 另外建议每一步动作后固定 `wait 5000`（必要时增到 `wait 10000`）再继续，能显著降低超时与 `os error 35`。

> 约定：正常情况下只在一个回归流程开始时 `connect 9222` 一次；如果遇到 `os error 2/35` 再重试该步并视情况重新 `connect`。

补充：如果你希望把 `agent-browser` 的配置/会话状态固定落在项目目录，避免 `/tmp` 被清掉导致重复初始化，使用下面这一组（与上面的推荐一致）：

```bash
mkdir -p .codex/home-agent-browser
HOME="$PWD/.codex/home-agent-browser" AGENT_BROWSER_SESSION=skills-audit-cdp agent-browser connect 9222
HOME="$PWD/.codex/home-agent-browser" AGENT_BROWSER_SESSION=skills-audit-cdp agent-browser --cdp 9222 open http://localhost:17778/
```

### 排查：`home-agent-browser` 里到底写了什么？

当再次出现 “command failed; retry without sandbox?” 或 `os error 2/35` 时，优先确认 `agent-browser` 是否在往 `$HOME` 写东西，以及目录大小是否异常：

```bash
find .codex/home-agent-browser -maxdepth 3 -print
du -sh .codex/home-agent-browser
ls -la .codex/home-agent-browser
ls -la .codex/home-agent-browser/.agent-browser 2>/dev/null || true
```

> 预期：多数情况下只会看到 `.agent-browser/` 下的 `*.sock` / `*.pid` 以及少量状态文件；不应出现大量浏览器 profile 数据（profile 应由 Chrome 的 `--user-data-dir=/tmp/...` 承担）。

### 两类常见失败与处理

- `locator.* Timeout 10000ms exceeded`：页面未渲染到位或 selector 不稳 → 增加 `wait` / 换 selector
- `Failed to connect ... (os error 2)`：会话 socket/state 短暂不可用 → 每组动作前先 `connect 9222`，并确保 `HOME` 指向可写目录
- `Failed to read: Resource temporarily unavailable (os error 35)`：daemon 忙/短暂卡住 → 避免把很多操作串在一条超长命令里；改为“一步一命令”，每步前 `connect 9222`，必要时重试该步

### 回归用例入口

- Analytics：`work/analytics-codex/test-plan.md`
- Refinery：`work/skills-refinery/test-plan.md`

## 4) 约束与注意事项

- 默认不在 repo 内引入用户真实 Home 目录产物（例如 `~/.codex/**`）。如确需记录，写在文档里即可，不要把产物加入 git。
- 回归截图等证据统一落在 `/tmp/`，并在 `work/*/progress.md` 里记录截图路径。
- 在 Codex sandbox 下，写 Home 目录可能出现权限波动；优先把临时状态放在 `/tmp`。
