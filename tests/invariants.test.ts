// 不变量检查器变异回归（T6 最终验收补强，主控指令第 3 项）：
// 把阶段 5 的一次性变异自检固化为自动化测试——对合法事件流注入违规，断言检查器
// 必须稳定检出（assert.throws + 消息锚定不变量编号），保证检查器非空转。
//
// 变异构造方式：structuredClone 合法流 → 注入/重排/篡改 → 按新位置重排 sequence
// （引擎 pushEvent 本就按产出位置赋 sequence，重排语义与真实缺陷一致）。
// 检查器接缝：(SimulationInput, BattleEvent[]) → 违规时抛出断言异常。
// 注：本文件直接构造部分越界事件（如离盘移动）——非法事件正是变异注入的对象，
// 但场景输入本身仍为合法 SimulationInput。
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { BattleEvent } from "../src/engine/events.ts";
import { simulate } from "../src/engine/simulate.ts";
import type { SimulationInput } from "../src/engine/types.ts";
import { defaultCatalog, defaultRules, loadScenarioFixture } from "./fixtures/loaders.ts";
import { assertEventStructure, checkReplayInvariants } from "./helpers/invariants.ts";

function inputFor(scenarioName: string): SimulationInput {
  return {
    scenario: loadScenarioFixture(scenarioName) as SimulationInput["scenario"],
    catalog: defaultCatalog(),
    rules: defaultRules(),
  };
}

/** 按产出位置重排 sequence（与引擎 pushEvent 赋值语义一致）。 */
function renumber(events: BattleEvent[]): void {
  events.forEach((event, index) => {
    event.sequence = index + 1;
  });
}

function mutated(base: BattleEvent[], mutate: (list: BattleEvent[]) => void): BattleEvent[] {
  const list = structuredClone(base);
  mutate(list);
  renumber(list);
  return list;
}

function firstIndexOf(list: BattleEvent[], type: BattleEvent["type"]): number {
  return list.findIndex((event) => event.type === type);
}

// 合法基准流：F1（贴脸互殴，r1 于 t121 被击杀）、F5（集火同步互殴，r1 于 t41 被击杀
// 且其同 tick 已提交攻击照常命中——攻击方方向 I4 的同 tick 边界锚点）、
// F9（含 TargetCleared 窗口）、F2（含移动）。
const f1Input = inputFor("f1-initial-engagement");
const f1Events: BattleEvent[] = simulate(f1Input);
const f5Input = inputFor("f5-focus-aggregation");
const f5Events: BattleEvent[] = simulate(f5Input);
const f9Input = inputFor("f9-target-cleared-recovery");
const f9Events: BattleEvent[] = simulate(f9Input);
const f2Input = inputFor("f2-first-move-timing");
const f2Events: BattleEvent[] = simulate(f2Input);

describe("invariants：变异回归（I4 / I9 / I10 等违规注入必须被检出）", () => {
  it("正向对照：合法基准流（F1/F9/F2）通过重放与结构检查（检查器非全报错的对照面）", () => {
    checkReplayInvariants(f1Input, f1Events);
    checkReplayInvariants(f9Input, f9Events);
    checkReplayInvariants(f2Input, f2Events);
    assertEventStructure(f1Events);
  });

  it("I4：UnitDied 提前到同 tick 首个 Attack 之前（重排 sequence）→ 检出", () => {
    const mutatedEvents = mutated(f1Events, (list) => {
      const diedIndex = firstIndexOf(list, "UnitDied");
      const attackIndex = list.findIndex(
        (event) => event.type === "Attack" && event.tick === list[diedIndex]!.tick,
      );
      assert.ok(diedIndex >= 0 && attackIndex >= 0, "基准流前提：击杀 tick 同时含 Attack 与 UnitDied");
      const [died] = list.splice(diedIndex, 1);
      list.splice(attackIndex, 0, died!);
    });
    assert.throws(() => checkReplayInvariants(f1Input, mutatedEvents), /I4/);
  });

  it("生命周期（死亡结算）：攻击者死亡后的下一 tick 再发起攻击 → 检出", () => {
    // F5：r1 于 t41 被击杀（其自身 t41 的已提交攻击合法且照常命中——同 tick 语义）。
    // 注入 r1 在 t52（间隔 11 ≥ 冷却 10，排除 I6 干扰）的再次攻击，并附链自洽的
    // HpChanged（u1 在 t41 后 hp = 300，再扣 70 → 230）——除死亡攻击方外全自洽。
    // 约束来源：§结算顺序 3 死亡结算后单位退出行动序（生命周期），非 I4 主体句。
    const mutatedEvents = mutated(f5Events, (list) => {
      const endedIndex = firstIndexOf(list, "BattleEnded");
      list.splice(
        endedIndex,
        0,
        {
          type: "Attack",
          sequence: 0,
          tick: 52,
          attackerId: "r1",
          targetId: "u1",
          damage: 70,
        } as BattleEvent,
        {
          type: "HpChanged",
          sequence: 0,
          tick: 52,
          unitId: "u1",
          hpBefore: 300,
          totalDamage: 70,
          hpAfter: 230,
        } as BattleEvent,
      );
    });
    assert.throws(
      () => checkReplayInvariants(f5Input, mutatedEvents),
      /死亡后行为 tick 52：已死亡单位 r1（于 tick 41 死亡）仍发起 Attack/,
    );
  });

  it("生命周期（死亡结算）：死亡记录不因遍历顺序漏检——同 tick 攻击置于其 UnitDied 之后 → 检出", () => {
    // 把 r1 的 t41 已提交攻击挪到其 UnitDied 事件之后（同 tick）：死亡记录先入
    // diedAt，同 tick sequence 条款必须检出——证明死亡记录的登记与校验不依赖
    // 攻击事件在流中的出现位置。
    const mutatedEvents = mutated(f5Events, (list) => {
      const attackIndex = list.findIndex(
        (event) => event.type === "Attack" && event.attackerId === "r1" && event.tick === 41,
      );
      const diedIndex = list.findIndex(
        (event) => event.type === "UnitDied" && event.unitId === "r1",
      );
      assert.ok(attackIndex >= 0 && diedIndex > attackIndex, "基准流前提：合法序为 Attack 先于 UnitDied");
      const [attack] = list.splice(attackIndex, 1);
      list.splice(diedIndex, 0, attack!); // 前删后原 diedIndex 位置即 UnitDied 之后，插入其处 = 紧随其后
    });
    assert.throws(
      () => checkReplayInvariants(f5Input, mutatedEvents),
      /死亡后行为 tick 41：r1 的 Attack 未先于其自身 UnitDied/,
    );
  });

  it("生命周期边界：攻击方死亡 tick 的已提交攻击（先于其 UnitDied）不被误报", () => {
    // F5 原生流本身即含"攻击方同 tick 战死仍命中"（r1 的 t41 攻击）——合法流全检
    // 通过即证明同 tick 已提交攻击与死亡后攻击的边界正确。
    checkReplayInvariants(f5Input, f5Events);
    const t41 = f5Events.filter((event) => event.tick === 41);
    assert.deepEqual(
      t41.map((event) => event.type),
      ["Attack", "Attack", "Attack", "HpChanged", "HpChanged", "UnitDied", "BattleEnded"],
      "前提：r1 的 Attack 与其 UnitDied 同 tick 且 Attack 在前",
    );
  });

  it("I9（结算顺序 2）：Attack.damage 汇总与 HpChanged.totalDamage 不一致 → 检出", () => {
    const mutatedEvents = mutated(f1Events, (list) => {
      const attack = list[firstIndexOf(list, "Attack")] as Extract<
        BattleEvent,
        { type: "Attack" }
      >;
      attack.damage += 1;
    });
    assert.throws(
      () => checkReplayInvariants(f1Input, mutatedEvents),
      /totalDamage 与该 tick 已提交 Attack\.damage 之和（\d+）不一致/,
    );
  });

  it("I9（结算顺序 2）：受攻击目标的 HpChanged 被删除 → 检出", () => {
    // 删除流中最后一条 HpChanged（F1：r1@t121 的击杀记录）——该目标该 tick 仍有
    // 已提交攻击，HpChanged 缺失必须检出；删除末条可保持 hpBefore 链自洽，
    // 确保命中的是"缺失"条款而非链式条款。
    const mutatedEvents = mutated(f1Events, (list) => {
      const hpIndexes = list
        .map((event, index) => (event.type === "HpChanged" ? index : -1))
        .filter((index) => index >= 0);
      list.splice(hpIndexes.at(-1)!, 1);
    });
    assert.throws(() => checkReplayInvariants(f1Input, mutatedEvents), /HpChanged 缺失或多条/);
  });

  it("I9（事件 schema）：无攻击来源的 HpChanged（孤儿记录）→ 检出", () => {
    // 在无攻击的 tick 2 插入 u1 的零伤害 HpChanged（链值取当时 HP，链检查自洽），
    // 由"无任何已提交攻击来源"条款检出。
    const mutatedEvents = mutated(f1Events, (list) => {
      const insertAt = list.findIndex((event) => event.tick === 11);
      list.splice(insertAt, 0, {
        type: "HpChanged",
        sequence: 0,
        tick: 2,
        unitId: "u1",
        hpBefore: 605,
        totalDamage: 0,
        hpAfter: 605,
      } as BattleEvent);
    });
    assert.throws(() => checkReplayInvariants(f1Input, mutatedEvents), /无任何已提交攻击来源/);
  });

  it("I9：hpAfter ≤ 0 而删除对应 UnitDied → 检出", () => {
    const mutatedEvents = mutated(f1Events, (list) => {
      list.splice(firstIndexOf(list, "UnitDied"), 1);
    });
    assert.throws(() => checkReplayInvariants(f1Input, mutatedEvents), /hpAfter ≤ 0 却无 UnitDied/);
  });

  it("I10：TargetCleared 窗口内注入 Attack → 检出（F9 清除窗口）", () => {
    const mutatedEvents = mutated(f9Events, (list) => {
      const clearedIndex = firstIndexOf(list, "TargetCleared");
      list.splice(clearedIndex + 1, 0, {
        type: "Attack",
        sequence: 0,
        tick: list[clearedIndex]!.tick,
        attackerId: "u1",
        targetId: "r2",
        damage: 70,
      } as BattleEvent);
    });
    assert.throws(() => checkReplayInvariants(f9Input, mutatedEvents), /I10.*无有效目标却攻击/);
  });

  it("I10：TargetCleared 窗口内注入 UnitMoved → 检出", () => {
    const mutatedEvents = mutated(f9Events, (list) => {
      const clearedIndex = firstIndexOf(list, "TargetCleared");
      list.splice(clearedIndex + 1, 0, {
        type: "UnitMoved",
        sequence: 0,
        tick: list[clearedIndex]!.tick,
        unitId: "u1",
        from: { q: 5, r: 3 },
        to: { q: 5, r: 2 },
      } as BattleEvent);
    });
    assert.throws(() => checkReplayInvariants(f9Input, mutatedEvents), /I10.*无有效目标却移动/);
  });

  it("I2：UnitMoved 进入 tick 开始被占格 → 检出", () => {
    // F2 t5：把 r1 的移动目标格改为 u1 的 tick 开始占格 (1,1)（axial）。
    const mutatedEvents = mutated(f2Events, (list) => {
      const moved = list.find(
        (event): event is Extract<BattleEvent, { type: "UnitMoved" }> =>
          event.type === "UnitMoved" && event.tick === 5 && event.unitId === "r1",
      );
      assert.ok(moved, "基准流前提：F2 t5 存在 r1 的移动");
      moved.to = { q: 1, r: 1 };
    });
    assert.throws(() => checkReplayInvariants(f2Input, mutatedEvents), /I2.*tick 开始被占格/);
  });

  it("I3：攻击已在先前 tick 死亡的目标 → 检出", () => {
    // F1 r1 于 t121 死亡；在其后追加 t122 对 r1 的攻击与 HpChanged（链值自洽）。
    const mutatedEvents = mutated(f1Events, (list) => {
      const endedIndex = firstIndexOf(list, "BattleEnded");
      list.splice(
        endedIndex,
        0,
        {
          type: "Attack",
          sequence: 0,
          tick: 122,
          attackerId: "u1",
          targetId: "r1",
          damage: 70,
        } as BattleEvent,
        {
          type: "HpChanged",
          sequence: 0,
          tick: 122,
          unitId: "r1",
          hpBefore: -10,
          totalDamage: 70,
          hpAfter: -80,
        } as BattleEvent,
      );
    });
    assert.throws(() => checkReplayInvariants(f1Input, mutatedEvents), /I3.*已于 tick 121 死亡/);
  });

  it("I6：同一攻击者相邻攻击间隔小于冷却 → 检出", () => {
    // 最小合成流：t1 与 t2 各有一次 u1 攻击（间隔 1 < cd 10），HP 链自洽，
    // 隔离 I6 单项（其余不变量均满足）。
    const { input, events } = syntheticEngagement();
    // r1 = 哨兵-盾卫（cd 14）在映射迭代中先于 u1（疾风剑士，cd 10）被检出
    assert.throws(() => checkReplayInvariants(input, events), /I6.*相邻攻击间隔 1 < 冷却 14/);
  });

  it("I7：首次移动早于 moveIntervalTicks → 检出", () => {
    // 合成流：t1 即移动到空格（I2 通过），I7 首移条款检出。
    const { input } = syntheticEngagement();
    const events: BattleEvent[] = [
      {
        type: "BattleStarted",
        sequence: 1,
        tick: 0,
        scenarioId: "fixture-f1-initial-engagement",
        rulesSnapshot: { ticksPerSecond: 10, moveIntervalTicks: 5, timeoutTicks: 600 },
      },
      { type: "TargetAssigned", sequence: 2, tick: 1, unitId: "u1", targetId: "r1", reason: "initial" },
      { type: "UnitMoved", sequence: 3, tick: 1, unitId: "u1", from: { q: 1, r: 1 }, to: { q: 1, r: 0 } },
    ];
    assert.throws(() => checkReplayInvariants(input, events), /I7.*首次移动 tick 1 < moveIntervalTicks/);
  });

  it("I2 补充：from 与重放位置不一致 → 检出", () => {
    const mutatedEvents = mutated(f2Events, (list) => {
      const moved = list.find(
        (event): event is Extract<BattleEvent, { type: "UnitMoved" }> =>
          event.type === "UnitMoved" && event.tick === 5 && event.unitId === "r1",
      );
      assert.ok(moved, "基准流前提：F2 t5 存在 r1 的移动");
      moved.from = { q: 4, r: 0 };
    });
    assert.throws(() => checkReplayInvariants(f2Input, mutatedEvents), /I2.*from 与重放位置不一致/);
  });

  it("I8：sequence 跳号 → 结构检查检出", () => {
    const mutatedEvents = structuredClone(f1Events);
    mutatedEvents.splice(5, 1); // 删除中间事件且不重排 sequence → 跳号
    assert.throws(() => assertEventStructure(mutatedEvents), /I8/);
  });
});

/** F1 几何的最小互殴合成流（t1/t2 各一轮，HP 链自洽），用于隔离 I6 单项。 */
function syntheticEngagement(): { input: SimulationInput; events: BattleEvent[] } {
  const input = inputFor("f1-initial-engagement");
  const events: BattleEvent[] = [
    {
      type: "BattleStarted",
      sequence: 1,
      tick: 0,
      scenarioId: "fixture-f1-initial-engagement",
      rulesSnapshot: { ticksPerSecond: 10, moveIntervalTicks: 5, timeoutTicks: 600 },
    },
    { type: "TargetAssigned", sequence: 2, tick: 1, unitId: "r1", targetId: "u1", reason: "initial" },
    { type: "TargetAssigned", sequence: 3, tick: 1, unitId: "u1", targetId: "r1", reason: "initial" },
    { type: "Attack", sequence: 4, tick: 1, attackerId: "r1", targetId: "u1", damage: 45 },
    { type: "Attack", sequence: 5, tick: 1, attackerId: "u1", targetId: "r1", damage: 70 },
    { type: "HpChanged", sequence: 6, tick: 1, unitId: "r1", hpBefore: 900, totalDamage: 70, hpAfter: 830 },
    { type: "HpChanged", sequence: 7, tick: 1, unitId: "u1", hpBefore: 650, totalDamage: 45, hpAfter: 605 },
    { type: "Attack", sequence: 8, tick: 2, attackerId: "r1", targetId: "u1", damage: 45 },
    { type: "Attack", sequence: 9, tick: 2, attackerId: "u1", targetId: "r1", damage: 70 },
    { type: "HpChanged", sequence: 10, tick: 2, unitId: "r1", hpBefore: 830, totalDamage: 70, hpAfter: 760 },
    { type: "HpChanged", sequence: 11, tick: 2, unitId: "u1", hpBefore: 605, totalDamage: 45, hpAfter: 560 },
  ];
  return { input, events };
}
