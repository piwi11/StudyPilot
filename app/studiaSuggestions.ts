import { key, protectedAt, shift, type Entry } from "./planner";
import type { gradeInsights } from "./gradeInsights";

export type Suggestion = { label: string; prompt: string };

export function suggestions(
  now: Date,
  items: Entry[],
  analytics: ReturnType<typeof gradeInsights> | undefined,
  followUps: Suggestion[],
  page: number,
) {
  const date = key(now);
  const time = now.toTimeString().slice(0, 5);
  const hour = now.getHours();
  const resting = items.some((e) => protectedAt(e, date, time));
  const horizon = key(shift(now, 7));
  const upcoming = items
    .filter(
      (e) =>
        !e.done &&
        e.kind < 4 &&
        e.date <= horizon &&
        (e.date > date || (e.date === date && e.time >= time)),
    )
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const options: Suggestion[] = [];
  function add(label: string, prompt: string) {
    if (!label || !prompt || label.length > 32 || prompt.length > 240) return;
    if (
      options.some(
        (s) =>
          s.label.toLowerCase() === label.toLowerCase() || s.prompt === prompt,
      )
    )
      return;
    options.push({ label, prompt });
  }
  function follow(index: number) {
    const item = followUps[index];
    if (typeof item?.label === "string" && typeof item.prompt === "string")
      add(item.label.trim(), item.prompt.trim());
  }
  follow(0);
  if (resting)
    add(
      "Después de la pausa",
      "¿Cómo puedo retomar el estudio cuando termine mi tiempo reservado?",
    );
  else if (hour >= 21 || hour < 6)
    add(
      "Preparar la mañana",
      "¿Qué puedo dejar preparado para la próxima mañana sin quitarme horas de sueño?",
    );
  else if (hour < 12)
    add("Empezar el día", "¿Por dónde empiezo hoy según mi calendario?");
  else if (hour < 17)
    add("Plan de tarde", "¿Cómo reparto esta tarde entre tareas y descansos?");
  else
    add(
      "Cerrar el día",
      "¿Qué conviene terminar hoy y qué puede esperar a mañana?",
    );

  const next = upcoming[0];
  if (!next || next.date !== date) follow(1);
  if (next) {
    const labels = [
      "Próximo examen",
      "Próximo trabajo",
      "Mis deberes",
      "Próxima sesión",
    ];
    const questions = [
      "¿Cómo preparo mi próximo examen?",
      "¿Cómo divido el próximo trabajo en pasos pequeños?",
      "¿Por dónde empiezo con los próximos deberes?",
      "¿Qué objetivo concreto me propongo para la próxima sesión de estudio?",
    ];
    add(labels[next.kind], questions[next.kind]);
  }
  if (next?.date === date) follow(1);
  if (analytics?.count) {
    if (analytics.reviewSubjects.length)
      add(
        "Qué reforzar",
        "Según mis últimas notas y mi agenda, ¿qué asignatura merece un repaso y cuándo?",
      );
    else if ("terms" in analytics && analytics.terms.length > 1)
      add(
        "Mi evolución",
        "¿Cómo ha cambiado mi rendimiento entre los dos últimos trimestres registrados?",
      );
    else
      add(
        "Mis medias",
        "¿Qué medias llevo por asignatura y qué indican las notas que tengo?",
      );
  }
  follow(2);
  if (upcoming.length > 1)
    add(
      "Ordenar prioridades",
      "¿Qué tareas de esta semana son más urgentes y cuáles puedo agrupar?",
    );
  if (items.some((e) => e.done && e.date === date && e.kind < 4))
    add("Balance de hoy", "¿Qué he completado hoy y qué me queda pendiente?");
  add(
    "Buscar un hueco",
    "¿Cuándo tengo un hueco de 25 minutos para repasar sin mover nada?",
  );
  add(
    "Plan semanal",
    "¿Cómo puedo repartir el estudio de los próximos siete días?",
  );
  add(
    "Ideas de repaso",
    "¿Qué técnica de repaso me recomiendas para recordar mejor lo que estudio?",
  );
  add(
    "Organizar descansos",
    "¿Cómo puedo repartir las pausas en mi próxima sesión de estudio?",
  );
  add(
    "Concentrarme",
    "¿Cómo puedo empezar a estudiar cuando me cuesta concentrarme?",
  );
  const start = (page * 3) % options.length;
  return [...options, ...options].slice(start, start + 3);
}
