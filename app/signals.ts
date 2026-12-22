import { protectedAt, key, shift, type Entry } from "./planner";
import type { Subject, Turn } from "./Account";
export function evaluate(
  items: Entry[],
  subjects: Subject[],
  history: Turn[],
  now: Date,
) {
  const minute = 60000,
    day = 1440 * minute;
  const time = (e: Entry) => new Date(e.date + "T" + e.time).getTime();
  const pending = items
    .filter((e) => e.kind !== 5 && !e.done && time(e) > now.getTime())
    .sort((a, b) => time(a) - time(b));
  const seen = new Set(history.map((t) => t.signal));
  const candidates: { signal: string; reply: string; priority: number }[] = [];
  let wake = Infinity;
  const blocks = items.filter((e) => e.kind === 5);
  const active = blocks.find((b) =>
    protectedAt(b, key(now), now.toTimeString().slice(0, 5)),
  );
  if (active) {
    const end = active.allDay
      ? new Date(
          (active.weekly ? key(now) : active.endDate || active.date) + "T00:00",
        )
      : new Date(key(now) + "T" + active.endTime);
    if (active.allDay) end.setDate(end.getDate() + 1);
    return { next: undefined, wake: end.getTime() - now.getTime() };
  }
  const today = key(now);
  const recent = key(shift(now, -1));
  for (const entry of items) {
    if (
      entry.kind !== 3 ||
      entry.done ||
      entry.date < recent ||
      entry.date > today
    )
      continue;
    const delay =
      time(entry) + ((entry.duration || 30) + 15) * minute - now.getTime();
    const signal = [entry.id, entry.date, entry.time, "missed"].join("/");
    if (delay > 0) wake = Math.min(wake, delay);
    else if (!seen.has(signal))
      candidates.push({
        signal,
        priority: 2,
        reply:
          "«" +
          entry.title +
          "» sigue sin marcar. ¿La terminaste o buscamos otro hueco?",
      });
  }
  const loads = new Map<string, number>();
  for (const entry of pending) {
    if (entry.kind > 3 || entry.date > key(shift(now, 3))) continue;
    loads.set(entry.date, (loads.get(entry.date) || 0) + 1);
  }
  for (const [date, count] of loads) {
    const signal = "workload/" + date;
    if (count >= 4 && !seen.has(signal))
      candidates.push({
        signal,
        priority: 2,
        reply:
          "Tienes " +
          count +
          " compromisos académicos el " +
          date +
          ". ¿Repartimos el trabajo para dejarte descansos?",
      });
  }
  for (const [i, e] of pending.entries()) {
    const left = time(e) - now.getTime();
    const title = subjects.find((s) => s.id === e.subjectId)?.short || e.title;
    function consider(
      threshold: number,
      reason: string,
      priority: number,
      reply: string,
    ) {
      const signal = [e.id, e.date, e.time, reason].join("/");
      if (seen.has(signal)) return;
      if (left > threshold) wake = Math.min(wake, left - threshold);
      else candidates.push({ signal, priority, reply });
    }
    const other = pending[i + 1];
    if (e.kind === 0)
      for (const block of blocks) {
        const gap =
          time(e) -
          new Date((block.endDate || block.date) + "T00:00").getTime();
        if (
          !block.weekly &&
          block.allDay &&
          gap >= day &&
          gap < 4 * day &&
          time(block) > now.getTime()
        )
          consider(
            time(e) - time(block) + 7 * day,
            "break/" + block.id,
            5,
            `Tienes el examen de ${title} justo después de tus días reservados. ¿Preparamos un repaso antes del ${block.date}?`,
          );
      }
    if (other && time(other) === time(e))
      consider(
        2 * day,
        "conflict/" + other.id,
        4,
        `«${e.title}» y «${other.title}» coinciden el ${e.date} a las ${e.time}. ¿Movemos una de las dos?`,
      );
    if (
      e.kind === 0 &&
      !items.some(
        (x) =>
          x.kind === 3 &&
          time(x) < time(e) &&
          time(x) > time(e) - 7 * day &&
          (x.done || time(x) > now.getTime()) &&
          (e.subjectId
            ? x.subjectId === e.subjectId
            : x.sourceId === e.id ||
              x.title.toLowerCase().includes(title.toLowerCase())),
      )
    )
      consider(
        7 * day,
        "exam",
        2,
        `No veo un repaso de ${title} para el examen del ${e.date}. ¿Buscamos un hueco?`,
      );
    if (e.kind === 1 || e.kind === 2)
      consider(
        day,
        "deadline",
        3,
        `La entrega de «${e.title}» es el ${e.date} a las ${e.time}. ¿Qué falta por terminar?`,
      );
    if (e.kind === 3 || e.kind === 4)
      consider(
        20 * minute,
        "soon",
        1,
        `«${e.title}» empieza a las ${e.time}. ¿Tienes todo preparado?`,
      );
  }
  return { next: candidates.sort((a, b) => b.priority - a.priority)[0], wake };
}
