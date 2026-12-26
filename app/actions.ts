import { recordId } from "./recordId.js";
import { categories, type Entry } from "./planner";
export type Action = {
  operation: "create" | "update" | "delete";
  event: Entry;
};
export function applyAction(items: Entry[], action: Action) {
  const { operation, event } = action;
  const previous = items.find((i) => i.id === event.id);
  if (operation !== "create" && !previous) throw Error("Evento desconocido");
  if (operation === "delete") return items.filter((i) => i !== previous);
  if (
    !["create", "update"].includes(operation) ||
    typeof event.title !== "string" ||
    !event.title.trim() ||
    typeof event.notes !== "string" ||
    typeof event.done !== "boolean" ||
    !Number.isInteger(event.kind) ||
    event.kind < 0 ||
    event.kind > 5 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(event.date) ||
    new Date(event.date).toISOString().slice(0, 10) !== event.date ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(event.time)
  )
    throw Error("Evento inválido");
  if (event.kind === 5) {
    const end = event.endDate || event.date;
    if (event.weekly !== undefined && typeof event.weekly !== "boolean")
      throw Error("Repetición inválida");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
      new Date(end).toISOString().slice(0, 10) !== end ||
      end < event.date ||
      (!event.allDay &&
        (!event.endTime ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(event.endTime) ||
          event.time >= event.endTime))
    )
      throw Error("Intervalo inválido");
    return [
      ...items.filter((i) => operation === "create" || i !== previous),
      {
        ...event,
        endDate: event.weekly && !event.endDate ? "" : end,
        title:
          event.title === categories[5] && previous?.kind === 5
            ? previous.title
            : event.title.trim().slice(0, 80),
        notes: "",
        time: event.allDay ? "00:00" : event.time,
        done: false,
        id: operation === "create" ? recordId() : event.id,
      },
    ];
  }
  let title = event.title.trim();
  let notes = event.notes;
  if (event.kind === 0 && title !== previous?.title) {
    const subject = title.replace(/^examen(?:\s+de)?[\s:–-]+/i, "").trim();
    const parts = subject.match(
      /^(.+?)(?:\s*[:–-]\s*|\s+)(temas?\s+\d.*|capítulos?\s+\d.*|unidades?\s+\d.*)$/i,
    );
    title = parts?.[1] || subject || title;
    if (parts && !notes.toLowerCase().includes(parts[2].toLowerCase())) {
      notes = [notes, parts[2][0].toUpperCase() + parts[2].slice(1)]
        .filter(Boolean)
        .join("\n");
    }
  }
  const next = {
    ...event,
    duration: event.kind === 3 ? previous?.duration : undefined,
    sourceId: event.kind === 3 ? previous?.sourceId : undefined,
    subjectId: operation === "update" ? previous?.subjectId : undefined,
    resourceIds: operation === "update" ? previous?.resourceIds : undefined,
    title,
    notes,
    id: operation === "create" ? recordId() : event.id,
    done: event.kind !== 4 && event.done,
  };
  return operation === "create"
    ? [...items, next]
    : items.map((i) => (i === previous ? next : i));
}
