import type { Grade } from "./Analytics";
import type { Subject } from "./Account";
import type { Entry } from "./planner";

const normalize = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");

export function matchGrades(
  events: Entry[],
  grades: Grade[],
  subjects: Subject[],
  categories: string[],
) {
  const matches = new Map<string, Grade>();
  const manual = grades.filter((grade) => {
    if (!grade.eventId) return true;
    matches.set(grade.eventId, grade);
    return false;
  });
  const names = new Map(
    subjects.map((s) => [s.id, [normalize(s.name), normalize(s.short)]]),
  );
  // Resolve exact titles first, then accept only unambiguous subject matches.
  for (const byTitle of [true, false]) {
    const candidates = new Map<string, Grade[]>();
    const counts = new Map<Grade, number>();
    const used = new Set(matches.values());
    for (const event of events) {
      if (matches.has(event.id)) continue;
      const options = manual.filter((grade) => {
        if (
          used.has(grade) ||
          grade.date !== event.date ||
          normalize(grade.kind) !== normalize(categories[event.kind])
        )
          return false;
        if (event.subjectId) {
          if (
            grade.subjectId
              ? grade.subjectId !== event.subjectId
              : !names.get(event.subjectId)?.includes(normalize(grade.subject))
          )
            return false;
        }
        return byTitle
          ? !!grade.description.trim() &&
              normalize(grade.description) === normalize(event.title)
          : !!event.subjectId;
      });
      candidates.set(event.id, options);
      for (const grade of options)
        counts.set(grade, (counts.get(grade) ?? 0) + 1);
    }
    for (const [id, options] of candidates) {
      if (options.length === 1 && counts.get(options[0]) === 1)
        matches.set(id, options[0]);
    }
  }
  return matches;
}
