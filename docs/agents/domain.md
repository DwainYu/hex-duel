# 领域文档

工程类 skill 在探索本代码库时，应按以下规则消费本仓库的领域文档。

## 探索前先阅读

- 仓库根目录的 **`GLOSSARY.md`**；或
- 若存在仓库根目录的 **`GLOSSARY-MAP.md`**：它指向每个 context 各自的 `GLOSSARY.md`，阅读与当前主题相关的那些。
- **`docs/adr/`**：阅读与即将工作的领域相关的 ADR。multi-context 仓库还需检查 `src/<context>/docs/adr/` 中的 context 级决策。

若上述文件不存在，**静默继续**。不要指出它们缺失，也不要建议预先创建。`/domain-modeling` skill（经 `/grill-with-docs` 与 `/improve-codebase-architecture` 进入）会在术语或决策实际敲定时惰性创建它们。

## 文件结构

Single-context 仓库（绝大多数仓库）。**注意：下例中的 ADR 文件名（`0001-event-sourced-orders.md`、`0002-postgres-for-write-model.md`）仅为 skill 通用模板的格式示例，不代表 HEX DUEL 仓库的实际文件或决策**：

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-event-sourced-orders.md
│   └── 0002-postgres-for-write-model.md
└── src/
```

Multi-context 仓库（根目录存在 `GLOSSARY-MAP.md` 时）：

```
/
├── GLOSSARY-MAP.md
├── docs/adr/                          ← 系统级决策
└── src/
    ├── ordering/
    │   ├── GLOSSARY.md
    │   └── docs/adr/                  ← context 级决策
    └── billing/
        ├── GLOSSARY.md
        └── docs/adr/
```

## 使用术语表的词汇

当输出命名某个领域概念（issue 标题、重构提案、假设、测试名）时，使用 `GLOSSARY.md` 中定义的术语。不要漂移到术语表明确回避的同义词。

若所需概念尚不在术语表中，这是一个信号：要么你在发明项目不使用的语言（请重新考虑），要么存在真实缺口（记录下来交给 `/domain-modeling`）。

## 标记 ADR 冲突

若你的输出与既有 ADR 矛盾，明确指出而不是静默覆盖。示例（其中 ADR-0007 与主题均为**假设的示例**，不代表 HEX DUEL 的实际 ADR 或决策）：

> _与 ADR-0007（event-sourced orders）矛盾，但值得重新讨论，因为……_
