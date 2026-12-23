const test = require("node:test");
const assert = require("node:assert/strict");
const { matchGrades } = require("../app/gradeMatches.ts");
const { categories } = require("../app/planner.ts");

const subject = { id: "math", name: "Matemáticas", short: "Mat" };
const exam = {
  id: "a",
  title: "Álgebra",
  kind: 0,
  date: "2026-10-15",
  subjectId: subject.id,
};
const second = { ...exam, id: "b", title: "Geometría" };
const grade = {
  id: "manual",
  kind: "Examen",
  date: exam.date,
  subject: " mat ",
  description: "",
  score: 0,
};
const match = (events, grades) =>
  matchGrades(events, grades, [subject], categories);

test("manual grades match a unique date, category and subject, including zero", () => {
  assert.equal(match([exam], [grade]).get(exam.id), grade);
  for (const change of [
    { date: "2026-10-16" },
    { kind: "Trabajo" },
    { subjectId: "other" },
  ]) {
    assert.equal(match([exam], [{ ...grade, ...change }]).size, 0);
  }
});

test("ambiguous matches stay pending unless a title identifies one exam", () => {
  assert.equal(match([exam, second], [grade]).size, 0);
  assert.equal(match([exam], [grade, { ...grade, id: "other" }]).size, 0);
  const named = { ...grade, description: " ÁLGEBRA " };
  assert.deepEqual([...match([exam, second], [named]).keys()], [exam.id]);
  const unnamed = { ...exam, subjectId: undefined };
  assert.equal(match([unnamed], [grade]).size, 0);
  assert.equal(match([unnamed], [named]).get(exam.id), named);
});

test("explicit links survive date edits and cannot satisfy a second event", () => {
  const linked = { ...grade, eventId: exam.id };
  const events = [{ ...exam, date: "2026-11-01" }, second];
  assert.deepEqual([...match(events, [linked]).keys()], [exam.id]);
  assert.equal(match(events, [linked, grade]).get(second.id), grade);
  assert.equal(match(events, []).size, 0);
});
