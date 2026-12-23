import type { Grade } from "./Analytics";
import type { Subject } from "./Account";

export function schoolYear(date: string) {
  return Number(date.slice(0, 4)) - (date.slice(5, 7) < "09" ? 1 : 0);
}

export function term(g: Grade) {
  const month = Number(g.date.slice(5, 7));
  const start = schoolYear(g.date);
  return (
    start +
    "/" +
    String(start + 1).slice(-2) +
    " · " +
    (month >= 9 ? 1 : month <= 3 ? 2 : 3) +
    ".º trim."
  );
}

export const mean = (rows: Grade[]) =>
  rows.reduce((sum, g) => sum + g.score, 0) / rows.length;

export function weights(rows: Grade[]) {
  let total = 0,
    sum = 0;
  for (const g of rows) {
    total += g.weight || 0;
    sum += g.score * (g.weight || 0);
  }
  return {
    total,
    weightedMean: total > 0 && total <= 100.00001 ? sum / total : undefined,
  };
}

const round = (n: number) => Number(n.toFixed(2));
function stats(rows: Grade[]) {
  return { count: rows.length, mean: round(mean(rows)) };
}
function groups(rows: Grade[], label: (g: Grade) => string) {
  const buckets = new Map<string, Grade[]>();
  for (const g of rows) {
    const name = label(g);
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name)!.push(g);
  }
  return Array.from(buckets, ([name, items]) => ({ name, ...stats(items) }));
}

export function gradeInsights(
  grades: Grade[],
  subjects: Subject[],
  today: string,
) {
  const rows = grades
    .map((g) => ({
      ...g,
      subject: subjects.find((s) => s.id === g.subjectId)?.name || g.subject,
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!rows.length) return { count: 0, reviewSubjects: [] as string[] };
  const reviewSubjects: string[] = [];
  const bySubject = groups(rows, (g) => g.subject).map((group) => {
    const items = rows.filter((g) => g.subject === group.name);
    const { total, weightedMean } = weights(items);
    const subject = subjects.find(
      (s) => s.name.toLowerCase() === group.name.toLowerCase(),
    );
    const recent = items
      .filter(
        (g) => g.date <= today && schoolYear(g.date) === schoolYear(today),
      )
      .slice(0, 3);
    if (subject && recent.length >= 2 && mean(recent) < 6)
      reviewSubjects.push(subject.id);
    return {
      ...group,
      weightPercent: round(total),
      weightedMean:
        weightedMean === undefined ? undefined : round(weightedMean),
      terms: groups(items, term),
      types: groups(items, (g) => g.kind),
      latest: items
        .slice(0, 5)
        .map(({ date, kind, score, weight }) => ({
          date,
          kind,
          score,
          weight,
        })),
    };
  });
  return {
    ...stats(rows),
    reviewSubjects,
    bySubject,
    terms: groups(rows, term),
    types: groups(rows, (g) => g.kind),
  };
}
