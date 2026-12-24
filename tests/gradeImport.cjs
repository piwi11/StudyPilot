const test = require("node:test");
const assert = require("node:assert/strict");
const {
  readTable,
  prepare,
  valid,
  duplicateFlags,
  toGrade,
} = require("../app/gradeImportData.ts");
const subjects = [{ name: "Matemáticas", short: "Mat", id: "m" }];
const raw = {
  subject: "Mat",
  score: "0",
  kind: "Examen",
  date: "12/11/2026",
  weight: "",
  description: "",
};

test("CSV imports Spanish decimals, quoted delimiters and percentages", () => {
  const text =
    '\uFEFFAsignatura;Tipo;Nota;Fecha;Peso (%);Descripción\r\nMat;Trabajo;8,25;5/9/2026;25%;"Parte A; ""B"""';
  const [row] = readTable(text);
  const grade = toGrade(prepare(row, subjects), subjects);
  assert.equal(grade.score, 8.25);
  assert.equal(grade.weight, 25);
  assert.equal(grade.date, "2026-09-05");
  assert.equal(grade.subjectId, "m");
  assert.equal(grade.description, 'Parte A; "B"');
});

test("TSV preserves zero, normalizes explicit scales and flags unknown data", () => {
  const data = readTable("Subject\tGrade\nMath\t18/20\nHistory\t82%");
  assert.deepEqual(
    data.map((x) => prepare(x, []).score),
    ["9", "8.2"],
  );
  assert.ok(!valid(prepare(data[0], [])));
  assert.equal(toGrade(prepare(raw, subjects), subjects).score, 0);
  for (const change of [
    { score: "" },
    { score: "90" },
    { score: "5/0" },
    { date: "31/02/2025" },
    { weight: "110" },
    { score: "A" },
  ])
    assert.ok(!valid(prepare({ ...raw, ...change }, subjects)));
});

test("duplicate review covers existing grades and repeated rows without overwriting", () => {
  const row = prepare(raw, subjects);
  const saved = toGrade(row, subjects);
  assert.deepEqual(duplicateFlags([row, row], []), [false, true]);
  assert.deepEqual(duplicateFlags([row, { ...row, score: "4" }], [saved]), [
    true,
    false,
  ]);
  assert.deepEqual(duplicateFlags([{ ...row, selected: false }, row], []), [
    false,
    false,
  ]);
});

test("misaligned and oversized files are rejected instead of truncated", () => {
  assert.throws(() => readTable("subject,score\nMath,7,5"));
  assert.throws(() => readTable("subject,score\n" + "Math,7\n".repeat(101)));
  assert.deepEqual(readTable("unrecognized\ntext"), []);
});
