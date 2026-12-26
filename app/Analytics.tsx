import { recordId } from "./recordId.js";
import { useRef, useState } from "react";
import {
  ChartBar,
  Sparkles,
  ChartScatter,
  NotebookPen,
  ChevronDown,
  Pencil,
  Trash2,
  Check,
} from "lucide-react";
import type { Subject } from "./Account";
import { categories, key, type Entry } from "./planner";
import styles from "./analytics.module.css";
import GradeImport from "./GradeImport";
import { term, mean, weights } from "./gradeInsights";

export type Grade = {
  eventId?: string;
  id: string;
  subject: string;
  subjectId?: string;
  date: string;
  kind: string;
  description: string;
  score: number;
  weight?: number;
};
const kinds = ["Examen", "Trabajo", "Presentación", "Proyecto", "Práctica"];
const format = (n: number) =>
  n.toLocaleString("es-ES", { maximumFractionDigits: 2 });
const day = (date: string) =>
  new Date(date + "T12:00").toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const normalize = (s: string) => s.trim().toLocaleLowerCase("es");
function Charts({ rows }: { rows: Grade[] }) {
  const [group, setGroup] = useState("subject");
  const groups = new Map<string, Grade[]>();
  for (const g of rows) {
    const label =
      group === "term" ? term(g) : group === "kind" ? g.kind : g.subject;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(g);
  }
  const time = (g: Grade) => Date.parse(g.date);
  const first = rows.at(-1)!,
    last = rows[0];
  const range = time(last) - time(first);
  return (
    <div className={styles.charts}>
      <section>
        <h2>
          <ChartBar /> Media por
          <select
            aria-label="Comparar medias por"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            <option value="subject">asignatura</option>
            <option value="term">trimestre</option>
            <option value="kind">tipo de evaluación</option>
          </select>
        </h2>
        <p>
          {group === "term"
            ? "Sep–dic · Ene–mar · Abr–ago"
            : "Media simple sobre 10"}
        </p>
        <div className={styles.bars}>
          {Array.from(groups)
            .sort(([a], [b]) => a.localeCompare(b, "es"))
            .map(([label, grades]) => (
              <div key={label} title={grades.length + " evaluaciones"}>
                <span>{label}</span>
                <div>
                  <i style={{ width: mean(grades) * 10 + "%" }} />
                </div>
                <strong>{format(mean(grades))}</strong>
              </div>
            ))}
        </div>
      </section>
      <section>
        <h2>
          <ChartScatter /> Notas en el tiempo
        </h2>
        <p>Cada punto representa una evaluación.</p>
        <div className={styles.plot}>
          {[0, 5, 10].map((n) => (
            <span key={n} style={{ bottom: n * 10 + "%" }}>
              <small>{n}</small>
            </span>
          ))}
          {rows.map((g) => (
            <i
              key={g.id}
              title={[day(g.date), g.subject, g.kind, format(g.score)].join(
                " · ",
              )}
              style={{
                left:
                  (range ? ((time(g) - time(first)) / range) * 100 : 50) + "%",
                bottom: g.score * 10 + "%",
              }}
            />
          ))}
        </div>
        <div className={styles.axis}>
          {range ? (
            <>
              <span>{day(first.date)}</span>
              <span>{day(last.date)}</span>
            </>
          ) : (
            day(first.date)
          )}
        </div>
      </section>
    </div>
  );
}

export default function Analytics({
  account,
  openStudia,
  pending,
  initialGrade,
  initialEvent,
  subjects,
  grades,
  change,
}: {
  pending: Entry[];
  account: string;
  openStudia?: () => void;
  initialGrade?: Grade;
  initialEvent?: Entry;
  subjects: Subject[];
  grades: Grade[];
  change: (grades: Grade[]) => void;
}) {
  const [event, setEvent] = useState(initialEvent);
  const [expanded, setExpanded] = useState(!!initialEvent || !!initialGrade);
  const [edit, setEdit] = useState<Grade>(initialGrade);
  const [custom, setCustom] = useState(!!edit && !kinds.includes(edit.kind));
  const subjectName = subjects.find((s) => s.id === event?.subjectId)?.name;
  const [filter, setFilter] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const all = grades
    .map((g) => ({
      ...g,
      subject: subjects.find((s) => s.id === g.subjectId)?.name || g.subject,
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const names = Array.from(new Set(all.map((g) => g.subject))).sort();
  const options = Array.from(
    new Set([...subjects.map((s) => s.name), ...names]),
  );
  const selected = names.includes(filter) ? filter : "";
  const rows = all.filter((g) => !selected || g.subject === selected);
  const { total, weightedMean } = weights(rows);
  function reset() {
    setExpanded(false);
    setEvent(undefined);
    setEdit(undefined);
    setCustom(false);
    form.current?.reset();
  }
  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <div className={styles.heading}>
          <h1>Analytics</h1>
          <GradeImport
            account={account}
            subjects={subjects}
            grades={all}
            onImport={(added) => {
              change([...added, ...grades]);
              setFilter("");
            }}
          />
          {openStudia && (
            <button className="primary" onClick={openStudia}>
              <Sparkles /> Consultar a Studia
            </button>
          )}
        </div>
        <section>
          <h2>
            <button
              type="button"
              className={styles.toggle}
              aria-expanded={expanded}
              aria-controls="grade-editor"
              onClick={() => setExpanded((open) => !open)}
            >
              <NotebookPen />
              {edit
                ? "Editar nota"
                : event
                  ? "Nota del calendario"
                  : "Nueva nota"}
              <ChevronDown aria-hidden="true" />
            </button>
          </h2>
          <div id="grade-editor" className={styles.editor} inert={!expanded}>
            <div>
              {!edit && !event && pending.length > 0 && (
                <label>
                  ¿Ya tienes la nota?
                  <select
                    value=""
                    onChange={(e) => {
                      setEvent(
                        pending.find((item) => item.id === e.target.value),
                      );
                      setCustom(false);
                    }}
                  >
                    <option value="" disabled>
                      Elegir un examen o trabajo del calendario
                    </option>
                    {pending.map((item) => (
                      <option key={item.id} value={item.id}>
                        {day(item.date)} · {categories[item.kind]} ·{" "}
                        {item.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <form
                ref={form}
                key={edit?.id || event?.id || "new"}
                className={styles.form}
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const value = (name: string) =>
                    String(data.get(name) || "").trim();
                  const match = options.find(
                    (s) => normalize(s) === normalize(value("subject")),
                  );
                  const subject = match || value("subject");
                  const kind = custom ? value("custom") : value("kind");
                  const grade = {
                    id: edit?.id || recordId(),
                    eventId: edit?.eventId ?? event?.id,
                    subject,
                    subjectId: subjects.find((s) => s.name === subject)?.id,
                    kind:
                      all.find((g) => normalize(g.kind) === normalize(kind))
                        ?.kind || kind,
                    date: value("date"),
                    description: value("description"),
                    score: Number(value("score")),
                    weight: value("weight")
                      ? Number(value("weight"))
                      : undefined,
                  };
                  change([grade, ...grades.filter((g) => g.id !== grade.id)]);
                  if (selected !== subject) setFilter("");
                  reset();
                }}
              >
                <label>
                  Asignatura
                  <input
                    required
                    pattern=".*\S.*"
                    maxLength={80}
                    list="grade-subjects"
                    name="subject"
                    defaultValue={edit?.subject ?? subjectName}
                    placeholder="Ej. Matemáticas"
                  />
                </label>
                <datalist id="grade-subjects">
                  {options.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <label>
                  Tipo de evaluación
                  <select
                    name="kind"
                    defaultValue={
                      edit
                        ? custom
                          ? "Otro"
                          : edit.kind
                        : event
                          ? categories[event.kind]
                          : "Examen"
                    }
                    onChange={(e) => setCustom(e.target.value === "Otro")}
                  >
                    {[...kinds, "Otro"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                {custom && (
                  <label>
                    Nombre del tipo
                    <input
                      name="custom"
                      required
                      pattern=".*\S.*"
                      maxLength={45}
                      defaultValue={edit?.kind}
                      placeholder="Ej. Debate"
                    />
                  </label>
                )}
                <label>
                  Fecha
                  <input
                    type="date"
                    name="date"
                    required
                    min="1900-01-01"
                    max="9999-12-31"
                    defaultValue={edit?.date || event?.date || key(new Date())}
                  />
                </label>
                <label>
                  Nota sobre 10
                  <input
                    type="number"
                    name="score"
                    required
                    min="0"
                    max="10"
                    step="0.01"
                    placeholder="8,5"
                    defaultValue={edit?.score}
                  />
                </label>
                <label>
                  Peso final (%) <small>Opcional</small>
                  <input
                    type="number"
                    name="weight"
                    min="0"
                    max="100"
                    step="0.01"
                    placeholder="25"
                    defaultValue={edit?.weight}
                  />
                </label>
                <label className={styles.description}>
                  Descripción <small>Opcional</small>
                  <input
                    name="description"
                    maxLength={200}
                    placeholder="Ej. Ecuaciones de segundo grado"
                    defaultValue={edit?.description ?? event?.title}
                  />
                </label>
                <div className="row">
                  {(edit || event) && (
                    <button type="button" onClick={reset}>
                      Cancelar
                    </button>
                  )}
                  <button className="primary">
                    <Check />
                    {edit ? "Guardar cambios" : "Guardar nota"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
        {all.length > 0 && (
          <>
            <div className={styles.summary}>
              <select
                aria-label="Filtrar por asignatura"
                value={selected}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">Todas las asignaturas</option>
                {names.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              <span>
                Media simple <strong>{format(mean(rows))}</strong>
              </span>
              <span>
                Mejor nota{" "}
                <strong>{format(Math.max(...rows.map((g) => g.score)))}</strong>
              </span>
              {selected && total > 0 && (
                <span>
                  {weightedMean === undefined
                    ? "Revisa los pesos"
                    : "Media ponderada " + format(weightedMean)}{" "}
                  · {format(total)} % registrado
                </span>
              )}
            </div>
            <Charts rows={rows} />
          </>
        )}
        <section>
          <h2>Historial de notas · {rows.length}</h2>
          {!rows.length && (
            <p>
              Guarda tu primera nota para empezar a comparar asignaturas,
              trimestres y tipos de evaluación.
            </p>
          )}
          {rows.map((g) => (
            <div className={styles.entry} key={g.id}>
              <strong>{format(g.score)}</strong>
              <div>
                {g.subject} · {g.kind}
                {g.description && <p>{g.description}</p>}
              </div>
              <small>
                {day(g.date)}
                {g.weight !== undefined && " · " + format(g.weight) + " %"}
              </small>
              <div className="row">
                <button
                  title="Editar nota"
                  onClick={() => {
                    setEvent(undefined);
                    setEdit(g);
                    setExpanded(true);
                    setCustom(!kinds.includes(g.kind));
                    requestAnimationFrame(() =>
                      form.current
                        ?.closest("section")
                        ?.scrollIntoView({ block: "start" }),
                    );
                  }}
                >
                  <Pencil />
                </button>
                <button
                  title="Eliminar nota"
                  onClick={() => {
                    if (confirm("¿Eliminar esta nota de " + g.subject + "?")) {
                      if (edit?.id === g.id) reset();
                      change(grades.filter((x) => x.id !== g.id));
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
