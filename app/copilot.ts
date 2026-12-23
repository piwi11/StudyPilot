import { key, shift, occurs, type Entry } from "./planner";

export type AcademicProfile = {
  reviewSubjects?: string[];
  priorities?: string[];
  goal?: string;
  difficulty?: string;
  preference?: string;

  adaptive?: boolean;
};
export function migrateProfile(
  saved: AcademicProfile & { priority?: string; minutes?: number } = {},
): AcademicProfile {
  const { priority, minutes, ...profile } = saved;
  return {
    ...profile,
    priorities: profile.priorities ?? (priority ? [priority] : []),
  };
}
export function progress(items: Entry[], now: Date) {
  const cutoff = key(shift(now, -27));
  const recent = items.filter(
    (e) => e.kind === 3 && e.done && e.date >= cutoff && e.date <= key(now),
  );
  const afternoons = recent.filter((e) => e.time >= "14:00").length;
  const durations = recent
    .flatMap((e) => (e.duration && e.duration > 0 ? [e.duration] : []))
    .sort((a, b) => a - b);
  const mid = Math.floor(durations.length / 2);
  const median = durations.length
    ? (durations[mid] + durations[Math.floor((durations.length - 1) / 2)]) / 2
    : 0;
  return {
    estimatedMinutes:
      durations.length >= 3
        ? Math.max(10, Math.min(90, Math.round(median)))
        : 25,
    samples: durations.length,
    completed: recent.length,
    afternoons,
    mornings: recent.length - afternoons,
  };
}
const minutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");

export function suggest(
  items: Entry[],
  now: Date,
  profile: AcademicProfile,
  budget = 90,
  light = false,
) {
  const today = key(now);
  const current = now.getHours() * 60 + now.getMinutes();
  const start = Math.ceil(current / 5) * 5;
  const limit = Math.min(22 * 60, current + budget);
  const occupied = items
    .filter((e) => occurs(e, today))
    .map((e) => {
      const from = minutes(e.time);
      if (e.kind === 5)
        return e.allDay ? [0, 1440] : [from, minutes(e.endTime || "23:59")];
      return [from, from + (e.kind === 3 ? e.duration || 30 : 60)];
    });
  const estimatedMinutes =
    profile.adaptive === false ? 25 : progress(items, now).estimatedMinutes;
  const recent = key(shift(now, -2));
  const horizon = key(shift(now, 7));
  const source = (e: Entry) => items.find((x) => x.id === e.sourceId);
  const candidates = items
    .filter((e) => {
      if (e.done || e.kind > 3 || e.date > horizon) return false;
      if (e.kind === 3 && e.sourceId) {
        const parent = source(e);
        if (
          !parent ||
          parent.done ||
          parent.date < today ||
          (parent.date === today && minutes(parent.time) <= current)
        )
          return false;
      }
      if (e.kind === 3)
        return (
          e.date >= recent &&
          (e.date < today ||
            (e.date === today &&
              minutes(e.time) + (e.duration || 30) <= current))
        );
      if (e.date < today || (e.date === today && minutes(e.time) <= current))
        return false;
      return !items.some(
        (s) =>
          s.kind === 3 &&
          (s.date >= today ||
            (s.sourceId === e.id && s.date >= recent && !s.done)) &&
          s.date <= e.date &&
          (s.sourceId === e.id ||
            (e.kind === 0 &&
              (e.subjectId
                ? s.subjectId === e.subjectId
                : s.title.toLowerCase().includes(e.title.toLowerCase())) &&
              !s.sourceId)) &&
          (s.date < e.date || s.time < e.time) &&
          (s.date === today || !s.done),
      );
    })
    .map((e) => {
      const priority =
        !!e.subjectId && profile.priorities?.includes(e.subjectId);
      const due = new Date(e.date + "T" + e.time).getTime() - now.getTime();
      const count =
        profile.adaptive === false || !e.subjectId
          ? 0
          : items.filter(
              (s) =>
                s.subjectId === e.subjectId &&
                s.kind === 3 &&
                s.done &&
                s.date >= recent &&
                s.date <= today,
            ).length;
      const review =
        !light &&
        !!e.subjectId &&
        profile.reviewSubjects?.includes(e.subjectId);
      const score =
        (review ? -6 : 0) +
        (e.kind === 3 ? 30 : due / 3600000) +
        (priority ? (light ? 16 : -18) : 0) +
        (light && e.kind === 2 ? -24 : 0) +
        count * 6;
      return { e, score, priority, review };
    })
    .sort((a, b) => a.score - b.score);
  const plan: { entry: Entry; reason: string }[] = [];
  let cursor = start;
  for (const { e, priority, review } of candidates) {
    const target = e.kind === 3 ? source(e) : e;
    const deadline =
      target?.date === today ? Math.min(limit, minutes(target.time)) : limit;
    let from = cursor;
    while (from + 10 <= deadline) {
      const overlap = occupied.find(([a, b]) => from < b && from + 10 > a);
      if (overlap) {
        from = Math.ceil(overlap[1] / 5) * 5;
        continue;
      }
      const until = Math.min(
        deadline,
        ...occupied.filter(([a]) => a >= from).map(([a]) => a),
      );
      const duration = Math.min(light ? 15 : estimatedMinutes, until - from);
      const reason =
        e.kind === 3
          ? "Sesión pendiente del " + e.date
          : (e.kind === 0 ? "Examen" : "Entrega") +
            " " +
            (e.date === today
              ? "hoy"
              : new Date(e.date + "T12:00").toLocaleDateString("es", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                })) +
            " · " +
            e.time;
      const entry: Entry = {
        ...(e.kind === 3
          ? e
          : {
              id: "",
              sourceId: e.id,
              subjectId: e.subjectId,
              notes: "",
              title: (e.kind === 0 ? "Repasar " : "Avanzar · ") + e.title,
            }),
        kind: 3,
        date: today,
        time: clock(from),
        duration,
        done: false,
      };
      plan.push({
        entry,
        reason:
          reason +
          (priority ? " · Prioridad personal" : "") +
          (review ? " · Repaso recomendado por tus últimas notas" : ""),
      });
      cursor = from + duration + 5;
      break;
    }
    if (plan.length === 3 || (light && plan.length)) break;
  }
  return plan;
}
