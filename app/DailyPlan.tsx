import { recordId } from "./recordId.js";
import { useEffect, useRef, useState } from "react";
import { Sparkles, X, CalendarPlus } from "lucide-react";
import { suggest, type AcademicProfile } from "./copilot";
import { key, protectedAt, type Entry } from "./planner";

export function Copilot({
  items,
  now,
  profile,
  save,
  editPreferences,
}: {
  items: Entry[];
  now: Date;
  profile: AcademicProfile;
  save: (items: Entry[]) => void;
  editPreferences: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [budget, setBudget] = useState(90);
  const [light, setLight] = useState(false);
  const [saved, setSaved] = useState("");
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(""), 4500);
    return () => clearTimeout(timer);
  }, [saved]);
  const plan = suggest(items, now, profile, budget, light);
  const first = plan[0];
  const today = key(now);
  const time = now.toTimeString().slice(0, 5);
  const resting = items.some((e) => protectedAt(e, today, time));
  const booked = items
    .filter(
      (e) =>
        e.kind === 3 &&
        !e.done &&
        e.date === today &&
        new Date(today + "T" + e.time).getTime() + (e.duration || 30) * 60000 >
          now.getTime(),
    )
    .sort((a, b) => a.time.localeCompare(b.time))[0];
  const summary = resting
    ? "Ahora tienes tiempo reservado."
    : booked && (!first || booked.time <= first.entry.time)
      ? booked.time + " · " + booked.title
      : first
        ? first.entry.time +
          " · " +
          first.entry.title +
          " · " +
          first.entry.duration +
          " min"
        : items.some((e) => e.date === today && e.done)
          ? "Buen trabajo hoy. Puedes revisar tu agenda."
          : "Revisemos juntos tu agenda de hoy.";
  return (
    <>
      <div className="daily-tip">
        <button
          className="primary"
          onClick={() => {
            setSaved("");
            dialog.current?.showModal();
          }}
        >
          <Sparkles />
          ¿Qué estudio ahora?
        </button>
        <span role="status">{saved || summary}</span>
      </div>
      <dialog className="daily-plan" ref={dialog} aria-label="Plan de Studia">
        <button
          className="close-plan"
          aria-label="Cerrar"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2>
          <Sparkles />
          Tu plan de hoy
        </h2>
        <label>
          Tiempo disponible desde ahora
          <select
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value))}
          >
            {[15, 30, 45, 60, 90, 120, 180].map((n) => (
              <option key={n} value={n}>
                {n} min
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={light}
            onChange={(e) => setLight(e.target.checked)}
          />{" "}
          Hoy prefiero algo ligero · hasta 15 min
        </label>
        {resting && <p>Studia respetará tu reserva.</p>}
        {booked && (
          <p>
            Ya en tu agenda · {booked.time} · {booked.title}
          </p>
        )}
        {plan.map(({ entry, reason }) => (
          <div className="study-slot" key={entry.id || entry.sourceId}>
            <small>
              {entry.time} · {entry.duration} min ·{" "}
              {entry.id ? "Mover sesión" : "Nuevo bloque"}
            </small>
            <div>{entry.title}</div>
            <small>{reason}</small>
          </div>
        ))}
        {!first && !booked && (
          <p>
            No hay bloques nuevos que encajen antes de las 22 h. Prueba con más
            tiempo o revisa tus próximas entregas y exámenes.
          </p>
        )}
        <p>
          Reservo 60 min para eventos sin hora de fin y 30 min para sesiones sin
          duración. Dejo 5 min entre propuestas.
        </p>
        {first && (
          <button
            className="primary"
            onClick={() => {
              const additions = plan.map(({ entry }) => ({
                ...entry,
                id: entry.id || recordId(),
              }));
              save([
                ...items.filter((e) => !additions.some((a) => a.id === e.id)),
                ...additions,
              ]);
              setSaved(
                "Plan guardado · " +
                  first.entry.time +
                  " · " +
                  first.entry.title,
              );
              dialog.current?.close();
            }}
          >
            <CalendarPlus />
            Guardar plan en el calendario
          </button>
        )}
        <button
          onClick={() => {
            dialog.current?.close();
            editPreferences();
          }}
        >
          Editar preferencias
        </button>
      </dialog>
    </>
  );
}
