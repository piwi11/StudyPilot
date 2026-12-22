import type { Entry } from "./planner";
import type { Subject } from "./Account";

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function mailRequest(text: string) {
  const command = normalize(text);
  if (
    !/\b(?:correo|email|mail|e-mail)\b/.test(command) ||
    !/\b(?:envia|manda|pasa|envie|mande|pase|envias|mandas|envies|mandes)(?:r|rme|me|melo|rmelo|lo)?\b/.test(
      command,
    ) ||
    /\b(?:no|nunca|sin|evita|borrador|redacta|ejemplo|como puedo|como se)\b|@/.test(
      command,
    )
  )
    return;
  if (
    /\b(?:siguiente|proximo)\s+examen\b|\bexamen\s+(?:siguiente|proximo|que viene)\b/.test(
      command,
    )
  )
    return "exam";
  if (/\bhoy\b/.test(command) && !/\b(?:manana|ayer|examen)\b/.test(command))
    return "today";
}

export function examSummary(
  items: Entry[],
  subjects: Subject[],
  date: string,
  time: string,
) {
  const stamp = (entry: Entry) => entry.date + "T" + entry.time;
  const upcoming = items
    .filter((e) => !e.done && stamp(e) >= date + "T" + time)
    .sort((a, b) => stamp(a).localeCompare(stamp(b)));
  const exam = upcoming.find((e) => e.kind === 0);
  if (!exam) return;
  const subject = subjects.find((s) => s.id === exam.subjectId);
  const labels = [exam.title, subject?.name, subject?.short]
    .filter(Boolean)
    .map((label) => normalize(label!).trim())
    .filter(Boolean);
  const sessions = upcoming.filter((e) => {
    if (e.kind !== 3 || stamp(e) >= stamp(exam)) return false;
    if (exam.subjectId && e.subjectId) return exam.subjectId === e.subjectId;
    const words = " " + normalize(e.title).replace(/[^\p{L}\d]+/gu, " ") + " ";
    return labels.some((label) => words.includes(" " + label + " "));
  });
  const format = (e: Entry) =>
    new Date(e.date + "T12:00").toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }) +
    " · " +
    e.time;
  return [
    "Examen de " + exam.title + "\n" + format(exam),
    exam.notes?.trim() || "No hay temario anotado para este examen.",
    "Sesiones de estudio pendientes",
    ...sessions.map(
      (e) => format(e) + "\n" + e.title + (e.notes ? " · " + e.notes : ""),
    ),
    sessions.length
      ? ""
      : "No encuentro sesiones de estudio programadas para esta asignatura antes del examen.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
