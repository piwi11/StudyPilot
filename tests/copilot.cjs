const assert = require("node:assert/strict");
const test = require("node:test");
const ts = require("typescript");
const fs = require("node:fs");
require.extensions[".ts"] = (module, path) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(path, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    path,
  );
const { suggest } = require("../app/copilot.ts");
const { evaluate } = require("../app/signals.ts");
const now = new Date("2026-05-04T15:00");
const exam = {
  id: "exam",
  date: "2026-05-05",
  time: "16:00",
  kind: 0,
  title: "Physics",
  done: false,
  notes: "",
};
const rest = {
  ...exam,
  id: "rest",
  date: "2026-05-04",
  kind: 5,
  time: "15:20",
  endTime: "16:00",
};
const missed = {
  ...exam,
  date: "2026-05-03",
  kind: 3,
  id: "review",
  sourceId: "exam",
};
test("protect breaks and respect the available time", () => {
  assert.equal(suggest([exam, rest], now, {})[0].entry.duration, 20);
  assert.equal(suggest([exam, { ...rest, allDay: true }], now, {}).length, 0);
  assert.equal(suggest([exam], now, {}, 15)[0].entry.duration, 15);
  assert.equal(
    suggest([exam, { ...rest, time: "14:30" }], now, {})[0].entry.time,
    "16:00",
  );
});
test("move a missed session only once and before its deadline", () => {
  const plan = suggest([exam, missed], now, {});
  assert.deepEqual(
    plan.map((p) => p.entry.id),
    ["review"],
  );
  assert.equal(suggest([exam, plan[0].entry], now, {}).length, 0);
  assert.equal(
    suggest([{ ...exam, date: rest.date, time: "15:05" }, missed], now, {})
      .length,
    0,
  );
});
test("priority, light mode and breaks", () => {
  const other = {
    ...exam,
    id: "other",
    title: "Art",
    subjectId: "art",
    time: "17:00",
  };
  const plan = suggest([exam, other], now, { priorities: ["math", "art"] });
  assert.equal(plan[0].entry.sourceId, "other");
  assert.equal(plan[1].entry.time, "15:30");
  const light = suggest(
    [exam, other],
    now,
    { priorities: ["math", "art"] },
    90,
    true,
  );
  assert.equal(light.length, 1);
  assert.equal(light[0].entry.duration, 15);
});
test("disable adaptation to completed sessions", () => {
  const items = [
    exam,
    ...[1, 2, 3].map((n) => ({
      ...missed,
      id: String(n),
      duration: 30,
      done: true,
    })),
  ];
  assert.equal(suggest(items, now, {})[0].entry.duration, 30);
  assert.equal(suggest(items, now, { adaptive: false })[0].entry.duration, 25);
});
test("missed sessions and workload respect rest and deduplication", () => {
  const signal = evaluate([missed], [], [], now).next.signal;
  assert.match(signal, /missed/);
  assert.equal(evaluate([missed], [], [{ signal }], now).next, undefined);
  assert.equal(
    evaluate([missed, { ...rest, allDay: true }], [], [], now).next,
    undefined,
  );
  const busy = [1, 2, 3, 4].map((n) => ({
    ...exam,
    id: String(n),
    kind: 2,
    time: "1" + (n + 5) + ":00",
  }));
  assert.match(evaluate(busy, [], [], now).next.signal, /workload/);
});
const {
  occurs,
  protectedAt,
  overlapsReservation,
  categories,
} = require("../app/planner.ts");
const { applyAction } = require("../app/actions.ts");
const { progress, migrateProfile } = require("../app/copilot.ts");
test("weekly reservations protect only the chosen weekday through the inclusive end", () => {
  const block = { ...rest, weekly: true, endDate: "2026-05-18" };
  assert.ok(occurs(block, "2026-05-18"));
  assert.ok(!occurs(block, "2026-05-25"));
  assert.ok(!occurs(block, "2026-05-05"));
  assert.ok(!occurs(block, "2026-04-27"));
  assert.ok(protectedAt(block, "2026-05-11", "15:20"));
  assert.ok(!protectedAt(block, "2026-05-11", "16:00"));
  assert.ok(
    overlapsReservation(block, {
      ...missed,
      date: "2026-05-11",
      time: "15:10",
      duration: 20,
    }),
  );
  assert.equal(
    suggest(
      [block, { ...exam, date: "2026-05-12" }],
      new Date("2026-05-11T15:00"),
      {},
    )[0].entry.duration,
    20,
  );
});
test("weekly chat actions keep private calendar labels and resume notices on the next day", () => {
  const [block] = applyAction([], {
    operation: "create",
    event: {
      ...rest,
      weekly: true,
      allDay: true,
      endDate: "",
      title: "Family",
    },
  });
  assert.ok(occurs(block, "2027-05-03"));
  const [updated] = applyAction([block], {
    operation: "update",
    event: { ...block, title: categories[5] },
  });
  assert.equal(updated.title, "Family");
  assert.equal(
    evaluate([updated], [], [], new Date("2026-05-11T15:00")).wake,
    9 * 3600000,
  );
});
test("migrate one priority and estimate duration from recent completed sessions", () => {
  assert.deepEqual(migrateProfile({ priority: "art", minutes: 60 }), {
    priorities: ["art"],
  });
  const history = [15, 35, 180].map((duration) => ({
    ...missed,
    duration,
    done: true,
  }));
  assert.equal(progress(history.slice(0, 2), now).estimatedMinutes, 25);
  assert.equal(
    progress(
      [
        ...history,
        { ...missed, duration: 12 },
        { ...missed, date: "2025-01-01", done: true, duration: 15 },
      ],
      now,
    ).estimatedMinutes,
    35,
  );
});
