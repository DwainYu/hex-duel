# Issue tracker: GitHub

本仓库的 issue 与规格以 GitHub Issues 形式存放，所有操作使用 `gh` CLI。

## 约定

- **创建 issue**：`gh issue create --title "..." --body "..."`。多行 body 使用 heredoc。
- **读取 issue**：`gh issue view <number> --json number,title,body,labels,comments`。
- **列出 issue**：`gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`，按需附加 `--label` 与 `--state` 过滤。
- **将 issue 设为父 issue 的子 issue**：`gh issue create --parent <parent> ...`，或事后用 `gh issue edit <parent> --add-sub-issue <child>`（`gh` 2.94+）。旧版 `gh`：`gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>`（数据库 id，见下方 **Blocking**）。sub-issue 不可用时，在子 issue 正文顶部写 `Part of #<parent>`。
- **阻塞（Blocking）**：使用 GitHub **原生 issue 依赖**，这是规范且 UI 可见的表示方式。添加依赖：`gh issue create --blocked-by <n>,<n> ...` 或 `gh issue edit <child> --add-blocked-by <blocker>`（`gh` 2.94+）。旧版 `gh`：`gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`，其中 `<blocker-db-id>` 是阻塞方的数字 **database id**（`gh api repos/<owner>/<repo>/issues/<n> --jq .id`，**不是** `#编号` 或 `node_id`）。依赖功能不可用时，退化为在子 issue 正文顶部写 `Blocked by: #<n>, #<n>`。当所有阻塞方关闭时，工单视为已解锁。
- **统计未解决的阻塞方**：`gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by`（仅统计开放中的阻塞方；0 表示可以开始）。`gh issue view <n> --json blockedBy` 也会列出已关闭的阻塞方，需要过滤：`--jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'`。
- **评论 issue**：`gh issue comment <number> --body "..."`
- **添加 / 移除标签**：`gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **关闭**：先用 `gh issue comment <number> --body "..."` 说明原因，再 `gh issue close <number>`。对已关闭的 issue，`gh issue close --comment` 会丢弃评论且仍返回退出码 0。

从 `git remote -v` 推断目标仓库；在 clone 内运行时 `gh` 会自动识别。

只向用户自己的仓库提交 issue。绝不向 `mattpocock/skills`（这些 skill 的来源仓库）提交 issue，除非用户拥有该仓库。在 fork 中 `gh` 可能默认指向上游父仓库，因此在每次会话首次 `gh issue create` 之前，先用 `gh repo view --json nameWithOwner` 确认目标仓库；若不是用户自己的仓库，先与用户确认。

## PR 作为 triage 入口

**PRs as a request surface: no.** _（若本仓库将外部 PR 视为功能请求，改为 `yes`；`/triage` 会读取此标志。）_

设为 `yes` 时，PR 走与 issue 相同的标签和状态，使用对应的 `gh pr` 命令：

- **读取 PR**：`gh pr view <number>`，再 `gh pr view <number> --comments`（非 TTY 下 `--comments` 只输出评论、不输出正文），diff 用 `gh pr diff <number>`。
- **列出待 triage 的外部 PR**：`gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`。
- **评论 / 打标签 / 关闭**：`gh pr comment`、`gh pr edit --add-label`/`--remove-label`、`gh pr close`。

GitHub 中 issue 与 PR 共用一个编号空间，裸 `#42` 可能是二者之一：先 `gh pr view 42` 解析，失败再 `gh issue view 42`。

## 当 skill 说"发布到 issue 跟踪器"

创建一个 GitHub issue。

## 当 skill 说"获取相关工单"

按上方 **读取 issue** 所示读取。

## Wayfinder 操作

供 `/wayfinder` 使用。**map** 是一个 issue，其 **子** issue 作为工单。

- **Map**：一个标注 `wayfinder:map` 标签的 issue，正文承载 Notes / Decisions-so-far / Fog。`gh issue create --label wayfinder:map`。
- **子工单**：以 GitHub sub-issue 形式关联到 map 的 issue（见 **将 issue 设为父 issue 的子 issue**）。sub-issue 不可用时，把子工单加入 map 正文的任务列表，并在子工单正文顶部写 `Part of #<map>`。标签：`wayfinder:<type>`（`research`/`prototype`/`grilling`/`task`）。被认领后，工单分配给主导开发者。
- **阻塞**：见 **约定** 下的 **阻塞（Blocking）**。
- **Frontier 查询**：列出 map 的开放子工单（`gh issue list --state open`，限定 map 的 sub-issue / 任务列表范围），剔除有未解决阻塞方（见 **统计未解决的阻塞方**，或 `Blocked by` 行中的开放 issue）或已有 assignee 的工单；按 map 顺序取第一个。
- **认领**：`gh issue edit <n> --add-assignee @me`，作为会话的第一次写操作。
- **解决**：`gh issue comment <n> --body "<答案>"`，然后 `gh issue close <n>`，最后把上下文指针（gist + 链接）追加到 map 的 Decisions-so-far。
