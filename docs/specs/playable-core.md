# 规格：Playable Core（MVP-1 棋盘编辑器 + MVP-2 战斗引擎 + MVP-3 事件播放）

状态：**v1.0.2（已终验通过，2026-11-07）**——作为本仓库规格唯一事实来源维护；本版之后不再自行扩充新功能，修订须经规格流程并记录于文末变更记录。
依据：Round 7 决策 + ChatGPT v1.0 审查 + ChatGPT v1.0.1 二审（2026-11-07）+ ADR-0002；术语遵循根目录 `GLOSSARY.md`；工程约定遵循 `AGENTS.md`。变更记录见文末。

## Problem Statement（产品目标与非目标）

**问题**：我们想获得"观察阵容—调整站位—开战对位"的策略体验，但目前没有任何可实际操作的作品——此前积累的是研究文档，不是游戏。

**产品目标**：一个网页原型，一个人能够：打开网页 → 为双方摆放合成棋子 → 预览对位（目标连线、移动路线与路线状态、被集火数量、模拟器结算顺序）→ 开始战斗 → 逐步或连续播放 → 看到攻击、掉血、死亡、重新选敌 → 看到胜负结果与原因。

**非目标**：技能与施法、装备、羁绊与 targetPriority 修正、护甲/魔抗/暴击、特殊移动（跳跃/闪现/突进）、星级与合成、经济与商店、人机闯关（MVP-4）、在线联机（MVP-5）、AI 教练、账号/阵容库/复杂拖拽、TFT 真实引擎完整逆向（EXP 研究轨道另行推进）。不复制 TFTraits 代码或数据。本轮不发布 GitHub Issues、不开始实现。

**置信度纪律**：MVP 内全部简化规则集中登记并标注 APPROXIMATED（见 §简化规则登记），由研究轨道后续回填替换；不得把简化规则表述为真实 TFT 机制。

## Solution

纯 TypeScript 引擎（两个公开 API：`simulate(input: SimulationInput) → BattleEvent[]` 与 `previewInitial(input: SimulationInput) → PreviewResult`，**棋子目录显式传入，不依赖隐藏全局数据**）+ Vite + 原生 TypeScript + SVG 单页界面。引擎不依赖浏览器；界面是引擎事件的纯展示。规则参数与棋子数据外置（JSON + schema 校验，带版本号）；场景 JSON 同时是测试夹具的输入格式。战斗按整数 tick 推进（tick 从 1 开始决策，`BattleStarted` 为 tick 0），事件流带全局递增 `sequence`，驱动播放。

实现分四段交付：**Core Foundation**（schema + 坐标转换 + hex + target + route + previewInitial）→ **MVP-1**（棋盘编辑器）→ **MVP-2**（战斗引擎 simulate）→ **MVP-3**（战斗播放器）。combat 不是 MVP-1 的前置。

## User Stories

1. 作为玩家，我要在六角棋盘上为当前编辑方放置选中的棋子类型，以便搭建对位场景。
2. 作为玩家，我要切换编辑方（蓝方/红方），以便分别摆放双方阵容。
3. 作为玩家，我要从棋子池点击选择棋子类型，以便了解每个单位的定位与数值差异。
4. 作为玩家，我要点击已放置的棋子选中它，以便查看它的属性卡与攻击范围。
5. 作为玩家，我要用 Delete 键或属性卡中的移除按钮删除选中的已放置棋子，以便调整阵容。
6. 作为玩家，我要一键清空棋盘，以便快速重开一个场景。
7. 作为玩家，我要在选中棋子时看到属性卡（HP、AD、攻速、射程与统一移速参数），以便理解数值。
8. 作为玩家，我要在选中棋子时看到攻击范围格子高亮，以便判断站位距离是否够远。
9. 作为玩家，我要点击"推演预览"看到每个棋子的初始目标连线，以便理解目标选择结果。
10. 作为玩家，我要在预览中看到每个棋子的移动路线及其状态（在射程内 / 有路线 / 不可达 / 无候选），以便理解开战走位。
11. 作为玩家，我要在预览中看到路线争抢提示（多枚棋子路线首步指向同一格），以便预判移动冲突。
12. 作为玩家，我要在预览中看到每个被锁定目标的被集火数量，以便评估站位风险。
13. 作为玩家，我要在预览中看到模拟器结算顺序（不代表真实 TFT 行动优先级），以便理解同 tick 内的结算次序。
14. 作为玩家，我要点击"开始战斗"进入战斗状态，以便从编辑切换到推演。
15. 作为玩家，我要逐 tick 单步推进战斗，以便逐步理解每一步发生了什么。
16. 作为玩家，我要连续播放战斗（固定每 tick 100ms 的展示节奏），以便完整看一遍。
17. 作为玩家，我要暂停播放并随时转回单步，以便控制观察节奏。
18. 作为玩家，我要在战斗画面中看到攻击与掉血的表现，以便跟踪战况。
19. 作为玩家，我要看到棋子死亡并从棋盘消失，以便理解死亡结算。
20. 作为玩家，我要看到攻击方在目标死亡后重新选择目标，以便观察重选敌规则。
21. 作为玩家，我要看到目标被清除的提示（无有效新目标时目标连线消失），以便理解无候选状态。
22. 作为玩家，我要看到多棋子争抢同一格时的裁决结果（失败者停留、下 tick 重试），以便理解移动冲突规则。
23. 作为玩家，我要在战斗结束时看到胜负横幅与原因（全灭 / 超时按 HP 比例 / 平局），以便获得对位结论。
24. 作为玩家，我要把当前场景导出为 JSON 并重新导入，以便保存、分享和复现场景。
25. 作为玩家，我要非法操作（放置到已占格、棋盘外、导入非法 JSON）被拒绝并得到明确错误提示，以便不产生无效场景。
26. 作为开发者/研究者，我要引擎对同一场景与规则始终产生完全相同的事件流（含寻路结果），以便确定性可以被测试锁定。
27. 作为开发者/研究者，我要用编辑器导出的场景 JSON 直接构造测试夹具，以便测试与人工场景使用同一格式。
28. 作为研究者，我要在规则配置中看到所有 APPROXIMATED 简化规则及其标注，以便后续逐条替换为验证过的规则。

## Implementation Decisions

### 坐标体系（v1.0.2 修订：逻辑 offset ↔ 引擎 axial）

- **逻辑坐标（对外）**：场景 JSON 与编辑器使用 **offset 坐标** `{ col, row }`，**1 基**（col ∈ 1–7，row ∈ 1–8），pointy-top，固定 **odd-r** 奇数行右移错位。
- **内部坐标（引擎）**：axial `(q, r)`；hex 距离 = `max(|dq|, |dr|, |dq+dr|)`；邻接 = 距离 1。
- 转换函数：`offsetToAxial(col, row)`（先转 0 基 c0=col−1, r0=row−1；`q = c0 − (r0 − (r0 & 1)) / 2`；`r = r0`）与 `axialToOffset(q, r)`（`c0 = q + (r − (r & 1)) / 2`；`r0 = r`；再转 1 基）。
- 编辑器格子标注使用全局行列（如 R4C3）；每方 A–D / 1–7 记号延后。
- **测试**：56 格 offset↔axial 双射完整性、邻接一致性（offset 邻居 ↔ axial 邻居）、越界拒绝、全格往返恒等（参数化覆盖全部 56 格）。
- 若未来研究冻结真实 TFT 的朝向与奇偶行偏移，需 schemaVersion 迁移（当前为自定呈现选择，见剩余未决项）。

### 页面与交互状态（MVP-1）

- 单页应用，四种页面状态：**编辑中**（编辑方 blue/red 切换、棋子池选中类型 / 已放置选中项、预览开关）→ **战斗中**（单步 / 播放 / 暂停，固定 100ms/tick 展示节奏）→ **已结束**（结果横幅 + 原因 + 返回编辑）。
- 编辑器交互：
  1. 点击棋子池条目 → 选中棋子**类型**（进入放置模式）；
  2. 点击空格 → 为当前编辑方放置该类型棋子；点击已占格 → 拒绝并提示；
  3. 点击已放置棋子 → **选中它**（显示属性卡 + 攻击范围高亮），不删除；
  4. 删除已放置棋子 = 选中后按 **Delete 键** 或点击属性卡内**移除按钮**；
  5. 切换编辑方（blue/red）；切换时取消当前选中；
  6. 清空/重置；
  7. 推演预览：目标连线 + 移动路线（四态）+ 路线争抢提示 + 被集火数量 + 模拟器结算顺序；
  8. 场景 JSON 导出/导入；渲染用 SVG（不引入 Canvas）。
- 点击棋盘空白处 → 取消当前选中。
- **Unit ID**：编辑器会话内单调递增 `u1, u2, …`；删除不回收；**导入场景后新放置棋子从现有最大编号之后继续**。
- 暂不做：账号、阵容库、复杂拖拽、半场限制（延后到 MVP-4）。

### 数据 schema

- **棋子目录（显式输入）**：`UnitCatalog = { catalogVersion, units: UnitDefinition[] }`。
  - `UnitDefinition`：`{ unitDefId, name, role?, hp, ad, attackSpeed, range }`。`attackSpeed` 为每秒攻击次数（数据与展示属性）；`role` 仅预留，MVP 逻辑不消费。
- **规则**：`Rules = { ticksPerSecond: 10, moveIntervalTicks: 5, timeoutTicks: 600 }`（默认值可调；全部正整数）。**统一移速 = 每 `moveIntervalTicks` 移动一格，不设逐棋子移速字段。**
- **场景文件**：`{ schemaVersion, scenarioId, catalogVersion, units: [{ unitId, unitDefId, side: "blue"|"red", position: { col, row } }] }`（offset 坐标）。`catalogVersion` 记录场景所依据的目录版本，**不一致作为导入错误**。
- **合成棋子 10 个**（原创占位名与数值，占位数值可调，不使用 TFTraits/Riot 数据）：哨兵-盾卫（近战坦克 hp900/ad45/as0.7/range1）、石墙卫士（坦克 hp1100/ad35/as0.6/r1）、疾风剑士（近战输出 hp650/ad70/as1.0/r1）、狂徒（近战 hp550/ad85/as0.9/r1）、重锤武士（近战重击 hp800/ad95/as0.5/r1）、弓手（远程 hp450/ad55/as0.9/r3）、弩炮手（远程 hp400/ad65/as0.7/r4）、法杖学徒（远程 hp380/ad50/as0.8/r3）、游猎者（远程 hp420/ad48/as1.1/r2）、医护兵（远程低伤 hp500/ad30/as0.8/r2）。
- **场景与测试夹具分离**：场景文件只含输入；测试夹具 = 场景 + 预期事件 + 不变量断言。

### 引擎 API（v1.0.2 修订：显式目录输入）

```
SimulationInput {
  scenario,   // 场景（offset 坐标 + schemaVersion + catalogVersion）
  catalog,    // UnitCatalog（棋子定义，显式传入）
  rules       // Rules
}
```

- `simulate(input: SimulationInput) → BattleEvent[]`：完整推演到 `BattleEnded`，返回事件流。纯函数，无浏览器依赖、无全局状态、无隐藏单例目录。
- `previewInitial(input: SimulationInput) → PreviewResult`：
  - `targets: [{ unitId, targetId | null }]`
  - `routes: [{ unitId, targetId | null, route: RouteResult }]`
  - `focusCounts: Record<targetId, number>`
  - `actionOrder: unitId[]` —— **命名含义 = 模拟器结算顺序（按 unitId 的快照决策/结算次序），不代表真实 TFT 行动优先级【APPROXIMATED】**。
- `RouteResult` 四态：
  - `{ kind: "no-target" }` —— 无任何有效候选目标；
  - `{ kind: "in-range" }` —— 已在目标攻击范围内（无需移动）；
  - `{ kind: "path", hexes: Hex[] }` —— 从当前位置到目标射程内合法空格的完整路径（不含当前格）；
  - `{ kind: "unreachable" }` —— 存在候选但全部不可达。
- 编辑器预览与战斗引擎**必须共用**目标选择与路径函数（预览 = 实战）。预览额外提供**路线争抢提示**：多枚棋子的初始路线（path 态）首步指向同一格时，在该格显示争抢标记。

### 目标与路线管线（三函数 + 目标保留规则）

1. `rankTargets(unit, snapshot)`：对全部存活敌方棋子按 hex 距离升序排序，同距按 `unitId` 稳定排序。**【APPROXIMATED：真实 TFT 的六级比较序与 targetPriority 留在研究轨道】**
2. `computeRoute(unit, snapshot, targetId)`：BFS（固定邻居顺序）——被占格（双方）不可通行、不可为路径中间点；**终点 = 目标射程内的合法空格**（不是目标所在格——敌方棋子所在格不可为终点）；无可达终点 → null。
3. `resolveTargetAndRoute(unit, snapshot)`：按 `rankTargets` 顺序取第一个 `computeRoute` 有效的候选。

**目标保留与重选规则（每 tick 决策时执行）**：
- 当前目标**死亡** → 重新选敌（`resolveTargetAndRoute`）：
  - 找到新目标 → `TargetAssigned(reason: "retarget")`，**允许同 tick 行动**（新目标在射程内且冷却就绪 → 立即攻击；不在射程 → 按移动节奏正常处理）；
  - **无有效新目标 → `TargetCleared` 事件**，清除过期目标（播放器移除目标连线），本 tick 待机；
- 目标**存活且可达** → **保留目标**，必要时重算路线；
- 目标**存活但不可达**（路线失效且无可达终点）→ 尝试下一个可达候选；
- **仅因下一格被其他单位争夺** → 本 tick 等待、下一 tick 重试，**不立即换目标**。

### 事件 schema（八类，v1.0.2 修订）

所有事件携带全局递增 `sequence`（从 1 开始，按产生顺序连续，不跳号）。`tick` 字段：`BattleStarted` 为 **tick 0**，决策事件从 tick 1 起。

| 事件 | 字段 | 说明 |
|---|---|---|
| `BattleStarted` | `{ sequence, tick:0, scenarioId, rulesSnapshot }` | 推演开始（初始状态，无决策） |
| `TargetAssigned` | `{ sequence, tick, unitId, targetId, reason: "initial"\|"retarget" }` | 初始分配与每次重选 |
| `TargetCleared` | `{ sequence, tick, unitId }` | 原目标失效且无有效新目标；播放器移除该单位目标连线 |
| `UnitMoved` | `{ sequence, tick, unitId, from, to }` | 每次成功移动一格 |
| `Attack` | `{ sequence, tick, attackerId, targetId, damage }` | 单次普攻；**不含 HP 字段**——统一伤害由 `HpChanged` 记录 |
| `HpChanged` | `{ sequence, tick, unitId, hpBefore, totalDamage, hpAfter }` | 同一 tick 内某目标收到的**汇总伤害**（每目标每 tick 至多一条） |
| `UnitDied` | `{ sequence, tick, unitId, position }` | 死亡（位置随结算释放，下一 tick 起可被占用） |
| `BattleEnded` | `{ sequence, tick, result: "blue"|"red"|"draw", reason: "wipeout"|"timeout" }` | 推演结束 |

- 同 tick 内事件类别顺序固定：`TargetAssigned → TargetCleared → UnitMoved → Attack → HpChanged → UnitDied`（`BattleEnded` 最后）；同类事件按 `unitId`（Attack 按 `attackerId`）稳定排序。
- MVP-3 播放器消费同一 schema。

### Tick 决策与结算顺序（v1.0.2 修订：四态决策表 + 移动冷却语义）

时间全部为整数 tick，**禁止浮点时间累积**。每个存活棋子维护两个就绪时刻：`attackReadyTick`（初始 = 1）与 `moveReadyTick`（**按战斗起始时间初始化 = `moveIntervalTicks`**）。

每个决策 tick N（N ≥ 1）：所有存活棋子基于**同一份 tick N 开始状态快照**决策（按 `actionOrder` 遍历生成决策）。每棋子按四态决策表行动：

| 状态 | 条件 | 动作 |
|---|---|---|
| **攻击** | 目标在射程 且 `N ≥ attackReadyTick` | 提交 `Attack`；`attackReadyTick = N + attackCooldownTicks`（冷却从实际攻击后起算） |
| **等待** | 目标在射程 且 `N < attackReadyTick` | 原地等待（不移动） |
| **移动** | 目标不在射程 且 `N ≥ moveReadyTick` 且下一格可进入 | 提交移动；**仅成功移动**推进：`moveReadyTick = N + moveIntervalTicks` |
| **等待** | 目标不在射程 且（`N < moveReadyTick` 或下一格不可进入） | 等待；`moveReadyTick` 不变；仅因争格/受阻**不换目标** |

补充语义（二审 D 条款）：
- **攻击等待不重置移动节奏**；**移动不重置攻击冷却**——两条节奏线独立；
- **攻击冷却未就绪但目标在射程外时，允许移动**（按移动节奏）；
- **重选目标后允许同 tick 行动**，前提是新目标在射程内且攻击冷却就绪（重选不阻塞正常决策，见 §目标保留与重选规则）；
- **首次移动**：初始在射程外的单位**完整经过 `moveIntervalTicks` 后第一次移动**（即最早在 tick `moveIntervalTicks`）；初始在射程内的单位 **tick 1 即可攻击**；
- **已提交攻击必中**：全部 `Attack` 基于 tick 开始时的有效目标状态提交——即使目标在同 tick 移动离开射程、或被其他攻击致死，已提交的攻击仍然命中并计入伤害；
- 每棋子每 tick **至多一个动作**（攻击 / 移动二选一）。

**结算顺序**（决策收集完成后统一执行）：
1. **移动结算**：按 unitId 稳定顺序逐个执行，产生 `UnitMoved`。**争格裁决**：tick 开始时被占据的格本 tick 任何单位不可进入（即使原占用者同时离开）；本 tick 已被更高序单位占用的格同理；败者停留、下 tick 重试。
2. **伤害汇总**：按目标汇总本 tick 全部已提交攻击的伤害；每个受伤目标产生一条 `HpChanged`（hpBefore / totalDamage / hpAfter）。
3. **死亡结算**：hpAfter ≤ 0 → `UnitDied`，移出棋盘并释放占格；释放的位置下一 tick 才可使用；死亡目标的攻击方在下一 tick 决策时重选。
4. **胜负检查**：一方无存活 → 对方胜（wipeout）；**双方同 tick 全灭 → 平局**；**wipeout 优先于 timeout**——tick 达 `timeoutTicks` 的结算（移动/伤害/死亡）全部完成后检查：若有方全灭按 wipeout 判，否则双方存活 → 比较双方剩余 HP 占各自初始总 HP 的**比例**（整数交叉相乘：`remB×initR` vs `remR×initB`），高者胜、相等则平局（timeout）。

**冷却整数转换与边界**：`attackCooldownTicks = max(1, round(ticksPerSecond / attackSpeed))`；取整 = 常规四舍五入（0.5 向上，正值域）。示例（tps=10）：as=0.7 → 14；as=0.5 → 20；as=1.1 → 9；as=10 → 1。**【APPROXIMATED：与标称攻速存在 ≤ 半 tick 偏差】**

### 路径搜索与位置冲突（补充强调）

- BFS 不计权重、固定邻居顺序 `[(+1,0), (+1,-1), (0,-1), (-1,0), (-1,+1), (0,+1)]`（确定性）；被占格不可通行；目标所在格不可为终点；终点为目标射程内合法空格。
- 射程判定使用 hex 距离（射程 1 的近战与目标相邻即达标）；目标所在格本身不算"射程内空格"。
- 移动冲突：争格按 id 裁决 + tick 开始占格保护；仅因争格失败**不换目标**。

### 异常情况（输入校验错误明细化）

`simulate` / `previewInitial` 执行前强制校验 `SimulationInput`，失败即拒绝并返回结构化错误数组 `ValidationError[]`（`{ code, message（中文）, path }`），编辑器展示原文：

| code | 触发条件 |
|---|---|
| `SCHEMA_VERSION_UNSUPPORTED` | schemaVersion 缺失或不受支持 |
| `CATALOG_VERSION_MISMATCH` | 场景 catalogVersion 与传入目录不一致 |
| `DUPLICATE_UNIT_ID` | unitId 重复 |
| `UNKNOWN_UNIT_DEF` | unitDefId 不在传入目录 |
| `POSITION_OCCUPIED` | 多棋子同格 |
| `POSITION_OUT_OF_BOARD` | offset 坐标越界 |
| `EMPTY_SIDE` | 任一方棋子数为 0 |
| `INVALID_SIDE` | side 取值非法 |
| `INVALID_STATS` | 目录数值非法（hp ≤ 0、ad < 0、attackSpeed ≤ 0、range < 0、规则参数非正整数） |

- **战斗内不抛异常**：无候选目标（TargetCleared）、路线失败、争格失败均为合法待机状态。
- 编辑器交互异常：点击已占格放置 → 拒绝并提示；导入非法 JSON → 展示具体校验错误；导出空场景允许（文件合法），模拟前校验会拒绝。
- 超时与平局为正常结果，不是错误。

### APPROXIMATED 简化规则登记（可替换点）

| # | 简化规则 | 对应研究轨道 |
|---|---|---|
| A1 | 目标排序 = hex 距离 + unitId 平局（真实 TFT 为六级比较序） | T-Q1/T1、EXP-001/002 |
| A2 | 无 targetPriority / 职业修正 | T-Q3、EXP-003A |
| A3 | 无相邻 Tank 重检 | T-Q5、EXP-003B |
| A4 | 冷却取整（≤ 半 tick 攻速偏差） | S-Q3 |
| A5 | 统一移速 5 ticks/格 + 首次移动/移动节奏模型 | M1/M2 |
| A6 | 直伤（无护甲/暴击/减伤） | S 领域 |
| A7 | 攻击命中即时结算（无动画命中偏移） | S1 |
| A8 | 重选敌 = 重选最近（无逐格重评估细节） | R-Q2 |
| A9 | actionOrder = id 结算顺序，非真实行动优先级 | C-Q1（移动优先级） |

## Testing Decisions

**测试接缝（seam）**：主接缝 = 引擎公开 API——**SimulationInput 进、事件流 / 预览结果出**，只断言外部行为不断言内部实现；辅接缝为 `hex` 几何与坐标转换、冷却换算三处纯函数的少量单测。编辑器与播放器不做自动化接缝（预览与实战同源 + 人工验收 + Smoke Test）。

**好测试的标准**：给定 SimulationInput → 断言事件流内容与顺序（或预览输出）；不变量断言独立于具体事件序列；不依赖内部函数调用细节。

**不变量清单**（每个夹具自动检查）：
- I1 位置合法：每次结算后所有存活棋子在棋盘内且互不重叠；
- I2 无非法占格：`UnitMoved` 的目标格在该 tick 开始时未被占用，且本 tick 未被更高序单位占用；
- I3 目标有效：每条 `Attack` 的目标在该 tick 开始时存活；
- I4 死亡不可攻击：`UnitDied` 之后不再出现对该 unitId 的 `Attack`（同 tick 的 `Attack` 全部先于 `UnitDied`）；
- I5 确定性：同输入两次 `simulate` 事件流完全一致（含 BFS 路径）；
- I6 冷却合法：同一攻击者相邻两次 `Attack` 间隔 ≥ `attackCooldownTicks`；
- I7 节奏合法：同一单位相邻两次 `UnitMoved` 间隔 ≥ `moveIntervalTicks`，且首次移动 tick ≥ `moveIntervalTicks`；
- I8 sequence 严格递增、从 1 开始、连续不跳号；
- I9 每目标每 tick 至多一条 `HpChanged`；hpAfter ≤ 0 ⇒ 该 tick 存在对应 `UnitDied`；
- I10 无目标不行动：`TargetCleared` 之后到该单位下一条 `TargetAssigned` 之前，不产生该单位的 `Attack` / `UnitMoved`。

**模块与夹具**（node --test）：
- hex 与坐标转换：距离 / 邻接 / 56 格边界；**offset↔axial 四类测试**——56 格双射完整性、邻接一致性、越界拒绝、全格往返恒等（参数化）；
- 目标管线：排序与平局、绕障 BFS、敌方格不可终点、四态 RouteResult、目标保留规则（争格不换目标 / 不可达换候选）、TargetCleared 触发与恢复；
- combat：初始接战（tick 1 可攻击）、首次移动时机（tick = moveIntervalTicks）、攻击冷却从实际攻击起算、**攻击等待不重置移动节奏 / 冷却未就绪且目标在射程外允许移动**、已提交攻击必中（目标同 tick 移开 / 被其他攻击致死仍命中）、同 tick 集火汇总为单条 HpChanged、争格裁决、死亡释放格下 tick 可用、重选后同 tick 攻击、超时判定（wipeout 优先）、双方同归平局、确定性双跑 + sequence 连续性；
- 场景夹具 ≥ 16 个（F1 初始接战；F2 首次移动时机与节奏；F3 攻击冷却节奏；F4 已提交攻击必中；F5 集火汇总；F6 争格裁决；F7 死亡释放格下 tick 可用；F8 目标死亡重选（同 tick 攻击）；F9 TargetCleared 触发与解围恢复；F10 仅争格不换目标；F11 不可达换下一候选；F12 超时比例判定；F13 双方同归平局（wipeout 优先）；F14 BFS 确定性；F15 编辑器导出 = 手工场景同源；F16 非法场景错误路径 E1–E9）；
- **Smoke Test**（`npm run smoke`，node 脚本，无浏览器框架）：① `vite build` 成功；② 启动 `vite preview`；③ 首页 HTTP 200；④ **解析 index.html 引用的本地 JS/CSS 资源并逐一请求，均返回 200**。
- 先例：本节撰写时点（2026-11-07，规格定稿时）仓库暂无测试；命令约定沿用 `node --test`（与 tft-item-lab 一致）。

**人工验收**（MVP-3）：按验收标准逐条手动检查。

## 验收标准

1. 打开网页即见 56 格 SVG 棋盘、棋子池（10 个合成棋子）、编辑方切换、清空按钮；
2. 可为双方各放置 ≥1 枚棋子；点击已占格被拒绝并有提示；点击已放置棋子为**选中**（属性卡 + 范围高亮），删除仅通过 Delete 键或移除按钮；
3. 点击"推演预览"显示目标连线、移动路线（四态）、路线争抢提示、被集火数量、模拟器结算顺序，且与战斗实际行为一致（同源）；
4. 点击"开始战斗"后可单步与播放（100ms/tick）；战斗中可见移动、攻击、掉血（HpChanged 驱动）、死亡、重选目标与目标清除；
5. 初始在射程内的单位在 tick 1 攻击；范围外单位首次移动发生在 tick `moveIntervalTicks`；
6. 战斗以胜负横幅结束，显示原因（全灭 / 超时比例 / 平局）；
7. 场景可导出 JSON 并导入复现；导入非法 JSON 展示具体校验错误（含 catalogVersion 不匹配）；
8. `npm test` 全部通过（含确定性双跑、坐标转换四类测试与全部不变量）；`npm run smoke` 通过（含 bundle 资源检查）。

## Out of Scope

Round 7 Q6 清单全部延后：技能/施法、装备、羁绊与 targetPriority、护甲/魔抗/暴击、特殊移动、星级、经济、精细角色动画（MVP-3 只做简单图形与高亮呈现）、人机闯关（MVP-4）、在线联机（MVP-5）、AI 教练、账号/阵容库/复杂拖拽、半场限制（延后到 MVP-4）、TFT 真实机制逆向（研究轨道）。本轮：不发布 GitHub Issues、不开始 implement、不修改 tft-item-lab、不自行扩充新功能。

## Further Notes

### 功能依赖关系（v1.0.2）

```
Core Foundation：schema（类型+校验+错误码） + 坐标转换（offset↔axial） + hex + target(rankTargets) + route(computeRoute) + previewInitial
        ↓                                              【含单测；不含 combat】
MVP-1：Board Editor（放置/选中/移除/属性卡/范围高亮/预览四态/争抢提示/导入导出）
        ↓                                              【可独立交付：可操作棋盘 + 推演预览】
MVP-2：Combat Engine（simulate：tick 循环 + 双节奏 + 伤害汇总 + 死亡 + 胜负）
        ↓                                              【事件流完整，可全量测试】
MVP-3：Battle Player（单步/播放/结果横幅，消费事件流） = Playable Core 交付
```

- 编辑器只依赖 Core Foundation；播放器只依赖 MVP-2 的事件流；两者互不依赖。
- 研究轨道（EXP-001/002/003A/B…）与本规格并行，不阻塞交付；结果经 APPROXIMATED 登记表逐条回填。

### 剩余未决项（低风险，随最终验收确认）

1. **offset 错位固定为 odd-r**——自定呈现选择；若未来研究冻结真实 TFT 朝向奇偶，需 schemaVersion 迁移。
2. **场景坐标 1 基**（col 1–7 / row 1–8）——纯表示选择。
3. **TargetCleared 在同类事件序列中的位置**——推荐置于 TargetAssigned 之后、UnitMoved 之前（同类内按 unitId 排序）。
4. **重选后同 tick 移动的解读**——推荐"重选不阻塞正常移动节奏"（独立节奏线语义的自然结果）。
5. **编辑器行列表记号**——MVP 用全局 R行C列，每方 A–D/1–7 记号延后。

### 变更记录

**v1.0 → v1.0.1**（一审）：编辑器选中/删除交互修正；tick 时序模型明确（BattleStarted=0、双节奏、冷却从实际攻击起算、已提交攻击必中）；新增 HpChanged 与全局 sequence；目标保留与重选规则成文 + BFS 固定邻居顺序；Preview 四态 + 争抢提示 + actionOrder 更名；实现顺序修正（Core Foundation 先行）；schemaVersion/catalogVersion、错误码表、I7–I9、Smoke Test。

**v1.0.1 → v1.0.2**（二审）：
1. 七项未决细节全部裁定：重选后同 tick 可攻击（射程内+冷却就绪）；移动失败不推进 moveReadyTick；catalogVersion 不一致 = 导入错误；保留 TargetAssigned.reason；Unit ID 单调递增不复用、导入后从最大编号续；Smoke Test 增加 bundle 资源检查；timeoutTicks 结算完成后判定且 **wipeout 优先**。
2. **显式棋子目录输入**：新增 `SimulationInput { scenario, catalog, rules }`；simulate / previewInitial 签名变更；禁止隐藏全局数据。
3. **坐标体系**：明确逻辑 offset（1 基，odd-r 固定）↔ 引擎 axial 的关系；新增 `offsetToAxial()` / `axialToOffset()`；场景 position 改为 offset 坐标；新增四类转换测试。
4. **新增 `TargetCleared` 事件**：原目标失效且无有效新目标时清除，播放器移除过期连线；事件增至八类。
5. **移动冷却语义**：四态决策表；攻击等待不重置移动节奏；冷却未就绪但目标在射程外允许移动；仅成功移动推进节奏。
6. 测试补充：坐标转换四类测试、不变量 I10（无目标不行动）、TargetCleared 夹具、Smoke bundle 检查。
