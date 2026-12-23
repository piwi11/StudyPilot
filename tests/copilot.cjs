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
const { gradeInsights } = require("../app/gradeInsights.ts");
const { suggestions } = require("../app/studiaSuggestions.ts");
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
test("Studia suggests three editable prompts without grades and rotates locally", () => {
  const first = suggestions(now, [], undefined, [], 0);
  const more = suggestions(now, [], undefined, [], 1);
  assert.equal(new Set([...first, ...more].map((s) => s.prompt)).size, 6);
  assert.equal(first.length, 3);
  assert.notEqual(
    suggestions(new Date("2026-05-04T22:00"), [], undefined, [], 0)[0].label,
    first[0].label,
  );
  assert.match(
    suggestions(now, [{ ...rest, allDay: true }], undefined, [], 0)[0].prompt,
    /reservado/,
  );
  assert.equal(
    suggestions(now, [exam], undefined, [], 0)[1].label,
    "Próximo examen",
  );
  assert.deepEqual(
    suggestions(now, [{ ...exam, done: true }], undefined, [], 0),
    first,
  );
});
test("follow-ups use current context and skip duplicates or invalid labels", () => {
  const follow = { label: "Más ejemplos", prompt: "¿Me das otro ejemplo?" };
  const options = suggestions(
    now,
    [],
    { count: 3, reviewSubjects: ["p"] },
    [follow, follow, { label: "", prompt: "" }],
    0,
  );
  assert.deepEqual(options[0], follow);
  assert.equal(new Set(options.map((s) => s.label)).size, 3);
  assert.equal(options[2].label, "Qué reforzar");
});
test("analytics summarizes grades without exposing descriptions or event IDs", () => {
  const subjects = [{ id: "p", name: "Physics" }];
  const grades = [0, 8, 7, 4, 6, 5].map((score, i) => ({
    score,
    subjectId: "p",
    subject: "Old name",
    description: "private",
    eventId: "private",
    kind: i ? "Quiz" : "Exam",
    date: i ? "2026-04-0" + i : "2025-12-01",
    weight: [25, 50][i],
  }));
  const result = gradeInsights(grades, subjects, "2026-05-04");
  assert.equal(result.mean, 5);
  assert.equal(result.count, 6);
  assert.equal(result.terms.length, 2);
  assert.equal(result.types.find((t) => t.name === "Exam").mean, 0);
  const physics = result.bySubject[0];
  assert.equal(physics.name, "Physics");
  assert.equal(physics.weightPercent, 75);
  assert.equal(physics.weightedMean, 5.33);
  assert.deepEqual(
    physics.latest.map((g) => g.score),
    [5, 6, 4, 7, 8],
  );
  assert.deepEqual(result.reviewSubjects, ["p"]);
  assert.ok(!JSON.stringify(result).includes("private"));
  grades[0].weight = 60;
  assert.equal(
    gradeInsights(grades, subjects, "2026-05-04").bySubject[0].weightedMean,
    undefined,
  );
  for (const date of ["2026-09-01", "2026-01-01", "2025-10-01"]) {
    assert.deepEqual(gradeInsights(grades, subjects, date).reviewSubjects, []);
  }
  assert.equal(gradeInsights([], subjects, "2026-05-04").count, 0);
});
test("grade preferences favor close deadlines, preserving urgent work and light mode", () => {
  const other = { ...exam, id: "other", subjectId: "o", time: "14:00" };
  const physics = { ...exam, subjectId: "p" };
  const profile = { reviewSubjects: ["p"] };
  const events = [other, physics];
  assert.equal(suggest(events, now, {})[0].entry.sourceId, "other");
  const first = suggest(events, now, profile)[0];
  assert.equal(first.entry.sourceId, "exam");
  assert.match(first.reason, /últimas notas/);
  assert.equal(
    suggest(events, now, profile, 90, true)[0].entry.sourceId,
    "other",
  );
  assert.equal(
    suggest(
      [{ ...other, date: "2026-05-04", time: "17:00" }, physics],
      now,
      profile,
    )[0].entry.sourceId,
    "other",
  );
  assert.deepEqual(
    suggest([...events, { ...rest, allDay: true }], now, profile),
    [],
  );
});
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
