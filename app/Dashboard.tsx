"use client";
import { recordId } from "./recordId.js";
import { useEffect, useState, useRef, useMemo } from "react";
import { gradeInsights } from "./gradeInsights";
import {
  GripVertical,
  Send,
  ChartColumn,
  PanelLeftClose,
  PanelLeftOpen,
  Clock,
  House,
  UserRound,
  Timer,
  Settings2,
  Settings,
  LayoutGrid,
  Mic,
  Plus,
  ChevronLeft,
  ChevronRight,
  Sun,
  Play,
  Pause,
  RotateCcw,
  X,
  Check,
  Sparkles,
  NotebookPen,
} from "lucide-react";
import {
  occurs,
  reviewSchedule,
  scheduleLabel,
  categories,
  Entry,
  shift,
  key,
} from "./planner";
import { chatModels, voiceModels as voices, selectModel } from "./models";
import { Copilot } from "./DailyPlan";
import Studia from "./Studia";
import Analytics from "./Analytics";
import { matchGrades } from "./gradeMatches";
import { MemoryPanel } from "./memory";

const isTask = (entry: Entry) => entry.kind < 4;

function Focus({ account }: { account: string }) {
  const [minutes, setMinutes] = useState(25);
  const duration = minutes * 60;
  const editor = useRef<HTMLDialogElement>(null);
  const [seconds, setSeconds] = useState(1500),
    [end, setEnd] = useState(0);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(account + "-focus-minutes"));
      if (Number.isInteger(saved) && saved >= 1 && saved <= 180) {
        setMinutes(saved);
        setSeconds(saved * 60);
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSeconds(left);
      if (!left) setEnd(0);
    }, 250);
    return () => clearInterval(id);
  }, [end]);
  return (
    <section id="timer">
      <h2>
        <Timer /> Pomodoro
        <button
          title="Editar duración"
          aria-label="Editar duración"
          onClick={() => editor.current?.showModal()}
        >
          <Settings2 />
        </button>
      </h2>
      <dialog ref={editor}>
        <form
          key={minutes}
          onSubmit={(event) => {
            event.preventDefault();
            const value = Number(
              new FormData(event.currentTarget).get("minutes"),
            );
            setMinutes(value);
            setSeconds(value * 60);
            setEnd(0);
            try {
              localStorage.setItem(account + "-focus-minutes", String(value));
            } catch {}
            editor.current?.close();
          }}
        >
          <h2>Duración del Pomodoro</h2>
          <label>
            Minutos (1–180)
            <input
              type="number"
              name="minutes"
              min="1"
              max="180"
              required
              defaultValue={minutes}
            />
          </label>
          <div className="row">
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget.form?.reset();
                editor.current?.close();
              }}
            >
              Cancelar
            </button>
            <button className="primary">
              {seconds !== duration ? "Guardar y reiniciar" : "Guardar"}
            </button>
          </div>
        </form>
      </dialog>
      <strong>
        {String(Math.floor(seconds / 60)).padStart(2, "0")}:
        {String(seconds % 60).padStart(2, "0")}
      </strong>
      <div className="row">
        <button
          className="primary"
          onClick={() =>
            setEnd(end ? 0 : Date.now() + (seconds || duration) * 1000)
          }
        >
          {end ? <Pause /> : <Play />}
          {end
            ? "Pausar"
            : !seconds || seconds === duration
              ? "Empezar"
              : "Reanudar"}
        </button>
        <button
          aria-label="Reiniciar"
          onClick={() => {
            setSeconds(duration);
            setEnd(0);
          }}
        >
          <RotateCcw />
        </button>
      </div>
    </section>
  );
}
import { Access, Profile, useSave, type User } from "./Account";
export default function Page() {
  return <Access>{(user) => <Dashboard user={user} />}</Access>;
}
const widgets = {
  studia: "Studia",
  copilot: "¿Qué estudio ahora?",
  plan: "Plan del día",
  gradeReminders: "Notas pendientes",
  timer: "Pomodoro",
  deadlines: "Próximas entregas",
};
type WidgetId = keyof typeof widgets;
const ids = Object.keys(widgets) as WidgetId[];

function moveWidget(order: WidgetId[], from: number, to: number) {
  const next = [...order];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

function Dashboard({ user: initial }: { user: User }) {
  const [user, setUser] = useState(initial);
  const name = user.username;
  const [chatModel, setChatModel] = useState(() =>
    selectModel(chatModels, user.state.chatModel),
  );
  const [voiceModel, setVoiceModel] = useState(() =>
    selectModel(voices, user.state.voiceModel),
  );
  const [subjects, setSubjects] = useState(user.state.subjects || []);
  const [grades, setGrades] = useState(user.state.grades || []);
  const [studiaAnalytics, setStudiaAnalytics] = useState(
    user.state.studiaAnalytics ?? false,
  );
  const [dismissedGradeEvents, setDismissedGradeEvents] = useState(
    user.state.dismissedGradeEvents || [],
  );
  const [history, setHistory] = useState(user.state.history || []);
  const { age = "", course = "" } = user.state;
  const [widget, setWidget] = useState<HTMLElement | null>(null);
  const [proactive, setProactive] = useState(user.state.proactive ?? false);
  const [adaptive, setAdaptive] = useState(
    user.state.adaptive ?? user.state.academic?.adaptive ?? true,
  );
  const academic = {
    adaptive,
    preference: user.state.preferences ?? user.state.academic?.preference ?? "",
    ...(user.state.preferences === undefined
      ? {
          priorities: user.state.academic?.priorities,
          goal: user.state.academic?.goal,
          difficulty: user.state.academic?.difficulty,
        }
      : {}),
  };
  const [noticeHours, setNoticeHours] = useState(user.state.noticeHours || 1);

  const [phrase, setPhrase] = useState(0);

  const [tab, setTab] = useState("home");
  const [gradeEvent, setGradeEvent] = useState<Entry>();
  const chat = tab === "chat";
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (chat) return;
    function rotate() {
      try {
        const next =
          (Number(localStorage.getItem(user.id + "-studia-phrase") || 0) + 1) %
          4;
        localStorage.setItem(user.id + "-studia-phrase", String(next));
        setPhrase(next);
      } catch {
        setPhrase((previous) => previous + 1);
      }
    }
    rotate();
    const id = setInterval(rotate, 15 * 60 * 1000);
    return () => clearInterval(id);
  }, [chat]);
  const [today, setToday] = useState(() => new Date());
  const localDay = key(today);
  const insights = useMemo(
    () =>
      studiaAnalytics ? gradeInsights(grades, subjects, localDay) : undefined,
    [studiaAnalytics, grades, subjects, localDay],
  );
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(user.id + "-compact-menu") === "true");
    } catch {}
    const id = setInterval(() => setToday(new Date()), 10000);
    return () => clearInterval(id);
  }, []);
  const toggleLabel = collapsed ? "Ampliar menú" : "Reducir menú";
  const [date, setDate] = useState<Date>(),
    [items, setItems] = useState<Entry[]>(() =>
      (user.state.items || []).map((e) =>
        e.kind === 5 && e.title === "Tiempo libre"
          ? { ...e, title: categories[5] }
          : e,
      ),
    ),
    [weekly, setWeekly] = useState(false),
    [draft, setDraft] = useState<Entry>(),
    [hidden, setHidden] = useState<string[]>(user.state.hidden || []);
  const [widgetOrder, setWidgetOrder] = useState(() => {
    const saved = user.state.widgetOrder ?? [];
    return [
      ...new Set(
        [...saved, ...ids].filter((id): id is WidgetId =>
          ids.some((key) => key === id),
        ),
      ),
    ];
  });
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const preview = drag
    ? moveWidget(widgetOrder, drag.from, drag.to)
    : widgetOrder;
  const modal = useRef<HTMLDialogElement>(null);
  const { warning, logout } = useSave(user, {
    studiaAnalytics,
    dismissedGradeEvents,
    grades,
    chatModel,
    voiceModel,
    items,
    hidden,
    widgetOrder,
    history,
    subjects,
    proactive,
    adaptive,
    noticeHours,
  });
  useEffect(() => setDate(new Date()), []);
  if (!date) return <main>StudyPilot…</main>;
  const selected = key(date),
    isToday = selected === key(today);
  const first = weekly
    ? date
    : new Date(date.getFullYear(), date.getMonth(), 1);
  const start = shift(first, -((first.getDay() + 6) % 7));
  const count = weekly
    ? 7
    : Math.ceil(
        (new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() +
          ((first.getDay() + 6) % 7)) /
          7,
      ) * 7;
  const ordered = [...items].sort((a, b) =>
    (a.date + a.time).localeCompare(b.date + b.time),
  );
  const day = ordered.filter((e) => occurs(e, selected));
  const gradeMatches = matchGrades(
    ordered.filter((e) => e.kind === 0 || e.kind === 1),
    grades,
    subjects,
    categories,
  );
  const assessments = ordered.filter(
    (e) => (e.kind === 0 || e.kind === 1) && (e.done || e.date <= key(today)),
  );
  const ungraded = assessments.filter((e) => !gradeMatches.has(e.id)).reverse();
  const reminders = ungraded.filter(
    (e) =>
      !dismissedGradeEvents.includes(e.id) &&
      (e.done ||
        e.date < key(today) ||
        e.time <= today.toTimeString().slice(0, 5)),
  );
  function openGrade(e: Entry) {
    setGradeEvent(e);
    setTab("analytics");
    window.scrollTo(0, 0);
  }
  const tasks = day.filter(isTask);
  const todayTasks = ordered.filter((e) => isTask(e) && e.date === key(today));
  const nextTask = todayTasks.find((e) => !e.done);
  const nextExam = ordered.find(
    (e) => e.kind === 0 && !e.done && e.date > key(today),
  );
  const phrases = [
    nextTask
      ? "¿Empezamos con " + nextTask.title + "? Un bloque corto puede ayudarte."
      : "" + name + ", hoy tienes las tareas al día.",
    nextExam
      ? "Tu próximo examen es " +
        nextExam.title +
        ". ¿Reservamos un rato para repasar?"
      : "" + name + ", deja un hueco para descansar entre sesiones.",
    nextTask
      ? "En tu plan de hoy tienes " +
        nextTask.title +
        " a las " +
        nextTask.time +
        "."
      : "¿Quieres preparar el plan de mañana, " + name + "?",
    todayTasks.some((e) => e.done)
      ? "¡Buen trabajo, " +
        name +
        "! Ya has completado " +
        todayTasks.filter((e) => e.done).length +
        " de " +
        todayTasks.length +
        " tareas."
      : "" + name + ", ¿qué te gustaría aprender hoy?",
  ];
  const pending = ordered.filter(
    (e) => !e.done && e.date >= key(today) && e.kind < 3,
  );
  function edit(e?: Entry) {
    setDraft(
      e ?? {
        id: "",
        title: "",
        date: selected,
        time: "16:00",
        kind: 2,
        notes: "",
        done: false,
      },
    );
    modal.current?.showModal();
  }
  function move(n: number) {
    setDate(
      weekly
        ? shift(first, n * 7)
        : new Date(first.getFullYear(), first.getMonth() + n, 1),
    );
  }
  function jump(id: string) {
    setHidden(hidden.filter((x) => x !== id));
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  }

  return (
    <>
      <nav className={collapsed ? "compact" : ""}>
        <button
          className="toggle"
          aria-expanded={!collapsed}
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={() => {
            setCollapsed(!collapsed);
            try {
              localStorage.setItem(
                user.id + "-compact-menu",
                String(!collapsed),
              );
            } catch {}
          }}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
        <b>
          <a href="/" aria-label="Volver a la portada de StudyPilot">
            <Send /> <span>StudyPilot</span>
          </a>
        </b>
        <button
          title="Inicio"
          aria-current={tab === "home" ? "page" : undefined}
          aria-label="Inicio"
          onClick={() => {
            setTab("home");
            setDate(new Date());
            window.scrollTo(0, 0);
          }}
        >
          <House />
          <span>Inicio</span>
        </button>
        <button
          title="Studia"
          aria-label="Studia"
          aria-current={chat ? "page" : undefined}
          onClick={() => setTab("chat")}
        >
          <Sparkles />
          <span>Studia</span>
        </button>
        <button
          title="Analytics"
          aria-label="Analytics"
          aria-current={tab === "analytics" ? "page" : undefined}
          onClick={() => {
            setGradeEvent(undefined);
            setTab("analytics");
          }}
        >
          <ChartColumn />
          <span>Analytics</span>
        </button>
        <button
          title="Mi cuenta"
          aria-label="Mi cuenta"
          aria-current={tab === "account" ? "page" : undefined}
          onClick={() => setTab("account")}
        >
          <UserRound />
          <span>Mi cuenta</span>
        </button>
        <button
          className="settings-link"
          title="Ajustes"
          aria-label="Ajustes"
          aria-current={tab === "settings" ? "page" : undefined}
          onClick={() => setTab("settings")}
        >
          <Settings />
          <span>Ajustes</span>
        </button>
      </nav>
      {tab === "analytics" && (
        <Analytics
          account={user.id}
          openStudia={studiaAnalytics ? () => setTab("chat") : undefined}
          subjects={subjects}
          grades={grades}
          change={setGrades}
          pending={ungraded}
          initialGrade={gradeEvent && gradeMatches.get(gradeEvent.id)}
          initialEvent={gradeEvent}
        />
      )}
      {tab === "settings" && (
        <main className="library preferences">
          <div className="account-wrap">
            <header>
              <h1>Ajustes</h1>
              <small>Guardado automático en tu cuenta</small>
            </header>
            <div className="account-grid">
              <div className="settings-left">
                <section>
                  <h2>
                    <LayoutGrid />
                    Widgets de Inicio
                  </h2>
                  <p>Activa los widgets y arrástralos para ordenar Inicio.</p>
                  <div
                    className="switches"
                    onPointerMove={(e) => {
                      if (
                        !drag ||
                        !e.currentTarget.hasPointerCapture(e.pointerId)
                      )
                        return;
                      const rows = Array.from(e.currentTarget.children);
                      const index = rows.findIndex(
                        (row) => e.clientY < row.getBoundingClientRect().bottom,
                      );
                      const to = index === -1 ? rows.length - 1 : index;
                      if (to !== drag.to) setDrag({ ...drag, to });
                    }}
                    onPointerUp={(e) => {
                      if (
                        drag &&
                        e.currentTarget.hasPointerCapture(e.pointerId)
                      ) {
                        setWidgetOrder(preview);
                        setDrag(null);
                      }
                    }}
                    onLostPointerCapture={(e) => {
                      if (e.target === e.currentTarget) setDrag(null);
                    }}
                  >
                    {preview.map((id, index) => (
                      <div
                        className={
                          drag?.to === index
                            ? "widget-row moving"
                            : "widget-row"
                        }
                        key={id}
                      >
                        <button
                          type="button"
                          className="widget-grip"
                          aria-label={`Mover ${widgets[id]}, posición ${index + 1} de ${preview.length}`}
                          title="Arrastra o usa las flechas arriba y abajo"
                          onPointerDown={(e) => {
                            if (e.button !== 0 || !e.isPrimary || drag) return;
                            e.currentTarget
                              .closest(".switches")
                              ?.setPointerCapture(e.pointerId);
                            setDrag({ from: index, to: index });
                          }}
                          onKeyDown={(e) => {
                            if (
                              drag ||
                              !["ArrowUp", "ArrowDown"].includes(e.key)
                            )
                              return;
                            e.preventDefault();
                            const to = index + (e.key === "ArrowUp" ? -1 : 1);
                            if (to >= 0 && to < widgetOrder.length) {
                              const button = e.currentTarget;
                              setWidgetOrder(
                                moveWidget(widgetOrder, index, to),
                              );
                              requestAnimationFrame(() => button.focus());
                            }
                          }}
                        >
                          <GripVertical />
                        </button>
                        <label>
                          <input
                            type="checkbox"
                            checked={!hidden.includes(id)}
                            onChange={() =>
                              setHidden(
                                hidden.includes(id)
                                  ? hidden.filter((x) => x !== id)
                                  : [...hidden, id],
                              )
                            }
                          />
                          {widgets[id]}
                        </label>
                      </div>
                    ))}
                  </div>
                  {dismissedGradeEvents.length > 0 && (
                    <button onClick={() => setDismissedGradeEvents([])}>
                      <RotateCcw /> Recuperar avisos de notas ocultos
                    </button>
                  )}
                </section>
                <MemoryPanel account={user.id} />
              </div>
              <section>
                <h2>
                  <Sparkles />
                  Studia
                </h2>
                <label>
                  Modelo de IA
                  <select
                    value={chatModel}
                    onChange={(e) => setChatModel(e.target.value)}
                  >
                    {chatModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <p>{chatModels.find((m) => m.id === chatModel)?.detail}</p>
                <label>
                  <span>
                    <Mic />
                    Modelo de dictado
                  </span>
                  <select
                    value={voiceModel}
                    onChange={(e) => setVoiceModel(e.target.value)}
                  >
                    {voices.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <p>{voices.find((m) => m.id === voiceModel)?.detail}</p>
                <div className="switches">
                  <label>
                    <input
                      type="checkbox"
                      checked={proactive}
                      onChange={(e) => setProactive(e.target.checked)}
                    />
                    Mensajes proactivos{" "}
                    {user.verified
                      ? "en Studia y por correo"
                      : "(verifica tu correo en Mi cuenta para recibirlos también allí)"}
                  </label>
                  <p>
                    Avisos de exámenes, entregas, sesiones pendientes, días
                    cargados y conflictos de horario mientras usas StudyPilot.
                  </p>
                  {proactive && (
                    <label className="notice-interval">
                      Tiempo mínimo entre avisos
                      <select
                        value={noticeHours}
                        onChange={(e) => setNoticeHours(Number(e.target.value))}
                      >
                        {[1, 3, 6, 12, 24].map((h) => (
                          <option key={h} value={h}>
                            {h} h
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      checked={adaptive}
                      onChange={(event) => setAdaptive(event.target.checked)}
                    />
                    Personalizar mi plan según mis hábitos de estudio
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={studiaAnalytics}
                      aria-describedby="analytics-sharing"
                      onChange={(event) =>
                        setStudiaAnalytics(event.target.checked)
                      }
                    />
                    Usar Analytics en Studia y en mi plan diario
                  </label>
                  <p id="analytics-sharing">
                    Al enviar mensajes, OpenAI recibirá las medias, los tipos de
                    evaluación y las últimas cinco notas por asignatura con
                    fecha y peso, sin descripciones. Las respuestas se guardan
                    en el historial.
                  </p>
                </div>
              </section>
            </div>
          </div>
        </main>
      )}
      {warning && (
        <div className="warning" role="alert">
          {warning}
        </div>
      )}
      {tab === "account" && (
        <Profile
          user={user}
          subjects={subjects}
          change={(next) => {
            setSubjects(next);
            setItems((old) =>
              old.map((e) =>
                e.subjectId && !next.some((s) => s.id === e.subjectId)
                  ? { ...e, subjectId: undefined }
                  : e,
              ),
            );
          }}
          profile={setUser}
          logout={logout}
        />
      )}
      <main hidden={tab !== "home"}>
        <header>
          <div>
            <h1>
              {today.getHours() < 13
                ? "Buenos días"
                : today.getHours() < 20
                  ? "Buenas tardes"
                  : "Buenas noches"}
              , {name} <Sun />
            </h1>
            <p>
              <Sparkles /> Studia · {phrases[phrase % phrases.length]}
            </p>
          </div>
          <time>
            <Clock />
            {today.toLocaleTimeString("es-ES", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
          <button className="primary" onClick={() => edit()}>
            <Plus />
            Nuevo evento
          </button>
        </header>

        <article>
          <section id="calendar">
            <div className="row toolbar">
              <h2>
                {date.toLocaleDateString("es", {
                  month: "long",
                  year: "numeric",
                })}
              </h2>
              <button aria-label="Anterior" onClick={() => move(-1)}>
                <ChevronLeft />
              </button>
              <button onClick={() => setDate(new Date())}>Hoy</button>
              <button aria-label="Siguiente" onClick={() => move(1)}>
                <ChevronRight />
              </button>
              <select
                aria-label="Vista"
                value={Number(weekly)}
                onChange={(e) => setWeekly(!!Number(e.target.value))}
              >
                <option value="0">Mes</option>
                <option value="1">Semana</option>
              </select>
            </div>
            <div
              style={{
                gridTemplateRows:
                  "auto repeat(" + count / 7 + ", minmax(0,1fr))",
              }}
              key={String(weekly) + key(start)}
              className={weekly ? "grid weekly" : "grid"}
            >
              {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
                <small key={d}>{d}</small>
              ))}
              {Array.from({ length: count }, (_, i) => {
                const d = shift(start, i),
                  k = key(d),
                  events = ordered.filter((e) => occurs(e, k));
                return (
                  <div
                    key={k}
                    className={
                      selected === k
                        ? "selected"
                        : !weekly && d.getMonth() !== date.getMonth()
                          ? "outside"
                          : ""
                    }
                    onClick={() => setDate(d)}
                  >
                    <button
                      className={k === key(today) ? "today" : "number"}
                      aria-label={d.toLocaleDateString("es")}
                    >
                      {d.getDate()}
                    </button>
                    {events.slice(0, weekly ? undefined : 2).map((e) => (
                      <button
                        key={e.id}
                        className={"event c" + e.kind}
                        title={categories[e.kind] + " · " + e.title}
                        onClick={() => edit(e)}
                      >
                        {weekly && (
                          <>
                            {scheduleLabel(e)}
                            <br />
                          </>
                        )}
                        {e.title}
                      </button>
                    ))}
                    {!weekly && events.length > 2 && (
                      <button className="more" onClick={() => jump("plan")}>
                        +{events.length - 2} más
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <footer>
              {categories.map((c, i) => (
                <span key={c} className={"c" + i}>
                  {c}
                </span>
              ))}
            </footer>
          </section>
          <aside>
            <section
              id="studia-widget"
              ref={setWidget}
              style={{ order: widgetOrder.indexOf("studia") }}
              hidden={hidden.includes("studia")}
            />
            <section
              id="copilot"
              style={{ order: widgetOrder.indexOf("copilot") }}
              hidden={hidden.includes("copilot")}
            >
              <Copilot
                items={items}
                now={today}
                profile={{
                  ...academic,
                  reviewSubjects: insights?.reviewSubjects,
                }}
                save={(next) => {
                  setItems(next);
                  setDate(today);
                }}
                editPreferences={() => setTab("account")}
              />
            </section>
            <section
              id="plan"
              style={{ order: widgetOrder.indexOf("plan") }}
              hidden={hidden.includes("plan")}
            >
              <h2>
                <NotebookPen />
                {isToday
                  ? "Plan de hoy"
                  : date.toLocaleDateString("es", {
                      day: "numeric",
                      month: "long",
                    })}
                <button aria-label="Añadir" onClick={() => edit()}>
                  <Plus />
                </button>
              </h2>
              {day.length ? (
                <>
                  {tasks.length > 0 && (
                    <progress
                      aria-label="Progreso de tareas"
                      value={tasks.filter((e) => e.done).length}
                      max={tasks.length}
                    />
                  )}
                  {day.map((e) => (
                    <div className={"task c" + e.kind} key={e.id}>
                      {isTask(e) ? (
                        <button
                          aria-label={"Completar " + e.title}
                          aria-pressed={e.done}
                          onClick={() =>
                            setItems(
                              items.map((x) =>
                                x === e ? { ...x, done: !x.done } : x,
                              ),
                            )
                          }
                        >
                          {e.done && <Check />}
                        </button>
                      ) : (
                        <span className="fixed-dot" aria-hidden="true" />
                      )}
                      <button
                        className={
                          "task-name" + (isTask(e) && e.done ? " done" : "")
                        }
                        onClick={() => edit(e)}
                      >
                        <span className="kind">{categories[e.kind]}</span>
                        <span>{e.title}</span>
                      </button>
                      <small>{scheduleLabel(e)}</small>
                      {assessments.includes(e) && (
                        <button
                          className="grade-link"
                          aria-label={"Nota de " + e.title}
                          onClick={() => openGrade(e)}
                        >
                          {gradeMatches
                            .get(e.id)
                            ?.score?.toLocaleString("es-ES") ?? "+ Nota"}
                        </button>
                      )}
                    </div>
                  ))}
                </>
              ) : (
                <p>Sin actividades para este día.</p>
              )}
            </section>
            {reminders.length > 0 && !hidden.includes("gradeReminders") && (
              <section
                style={{ order: widgetOrder.indexOf("gradeReminders") }}
                id="grade-reminders"
              >
                <h2>
                  <ChartColumn /> Notas pendientes{" "}
                  <small>{reminders.length}</small>
                </h2>
                {reminders.map((e) => {
                  const subject = subjects.find((s) => s.id === e.subjectId);
                  return (
                    <div className="grade-reminder" key={e.id}>
                      <div>
                        <strong>{e.title}</strong>
                        <small>
                          {subject?.short ||
                            subject?.name ||
                            categories[e.kind]}{" "}
                          ·{" "}
                          {new Date(e.date + "T12:00").toLocaleDateString(
                            "es-ES",
                            { day: "numeric", month: "short", year: "numeric" },
                          )}
                        </small>
                      </div>
                      <button
                        className="grade-link"
                        aria-label={"Añadir nota de " + e.title}
                        onClick={() => openGrade(e)}
                      >
                        + Nota
                      </button>
                      <button
                        title="Quitar del widget"
                        aria-label={"Quitar del widget: " + e.title}
                        onClick={() =>
                          setDismissedGradeEvents((ids) => [...ids, e.id])
                        }
                      >
                        <X />
                      </button>
                    </div>
                  );
                })}
              </section>
            )}
            <div
              style={{ order: widgetOrder.indexOf("timer") }}
              hidden={hidden.includes("timer")}
            >
              <Focus account={user.id} />
            </div>
            <section
              id="deadlines"
              style={{ order: widgetOrder.indexOf("deadlines") }}
              hidden={hidden.includes("deadlines")}
            >
              <h2>Próximas entregas</h2>
              {pending.slice(0, 4).map((e) => (
                <button key={e.id} className="deadline" onClick={() => edit(e)}>
                  <span className={"c" + e.kind}>
                    {categories[e.kind]} · {e.title}
                  </span>
                  {e.date.slice(5).split("-").reverse().join("/")}
                </button>
              ))}
              {!pending.length && "Todo al día"}
            </section>
          </aside>
        </article>
      </main>
      <Studia
        now={today}
        analytics={insights}
        user={user}
        subjects={subjects}
        history={history}
        setHistory={setHistory}
        course={course}
        age={age}
        items={items}
        update={setItems}
        open={chat}
        widget={tab === "home" && !hidden.includes("studia") ? widget : null}
        academic={academic}
        noticeHours={noticeHours}
        proactive={proactive}
      />
      <dialog ref={modal}>
        <button
          style={{ float: "right" }}
          aria-label="Cerrar"
          onClick={() => modal.current?.close()}
        >
          <X />
        </button>
        {draft ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.kind !== 5 && !draft.title.trim()) return;
              if (
                draft.kind === 5 &&
                !draft.allDay &&
                (!draft.endTime || draft.time >= draft.endTime)
              ) {
                alert("La hora de fin debe ser posterior al inicio.");
                return;
              }
              const next = [
                ...items.filter((x) => x.id !== draft.id),
                {
                  ...draft,
                  title:
                    draft.kind === 5
                      ? draft.title.trim() || categories[5]
                      : draft.title,
                  done: isTask(draft) && draft.done,
                  id: draft.id || recordId(),
                },
              ];
              if (!reviewSchedule(items, next)) return;
              setItems(next);
              setDate(new Date(draft.date + "T12:00"));
              modal.current?.close();
            }}
          >
            <h2>{draft.id ? "Editar evento" : "Nuevo evento"}</h2>
            {draft.kind === 3 && (
              <label>
                Duración en minutos
                <input
                  type="number"
                  min="1"
                  max="240"
                  value={draft.duration ?? ""}
                  placeholder="30"
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      duration: Number(e.target.value) || undefined,
                    })
                  }
                />
              </label>
            )}
            {draft.kind !== 5 && (
              <label>
                Título
                <input
                  required
                  pattern=".*\S.*"
                  value={draft.title}
                  onChange={(e) =>
                    setDraft({ ...draft, title: e.target.value })
                  }
                />
              </label>
            )}
            <label>
              Tipo
              <select
                value={draft.kind}
                onChange={(e) =>
                  setDraft(
                    Number(e.target.value) === 5
                      ? {
                          id: draft.id,
                          kind: 5,
                          title: categories[5],
                          done: false,
                          notes: "",
                          time: "00:00",
                          date: draft.date,
                          endDate: draft.date,
                          allDay: true,
                        }
                      : {
                          ...draft,
                          title: draft.kind === 5 ? "" : draft.title,
                          kind: Number(e.target.value),
                          weekly: false,
                          allDay: false,
                          endDate: undefined,
                          endTime: undefined,
                        },
                  )
                }
              >
                {categories.map((c, i) => (
                  <option key={c} value={i}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Fecha
              <input
                type="date"
                required
                value={draft.date}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    date: e.target.value,
                    endDate:
                      draft.kind === 5 &&
                      ((!draft.weekly &&
                        (!draft.endDate || draft.endDate === draft.date)) ||
                        (draft.endDate && draft.endDate < e.target.value))
                        ? e.target.value
                        : draft.endDate,
                  })
                }
              />
            </label>
            {draft.kind === 5 && (
              <>
                <label>
                  Motivo (opcional)
                  <input
                    list="reservation-reasons"
                    placeholder="Tiempo reservado"
                    maxLength={80}
                    value={draft.title === categories[5] ? "" : draft.title}
                    onChange={(event) =>
                      setDraft({ ...draft, title: event.target.value })
                    }
                  />
                  <datalist id="reservation-reasons">
                    {[
                      "Descanso",
                      "Compromiso",
                      "Vacaciones",
                      "Día ocupado",
                    ].map((reason) => (
                      <option key={reason} value={reason} />
                    ))}
                  </datalist>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!draft.weekly}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        weekly: event.target.checked,
                        endDate:
                          event.target.checked && draft.endDate === draft.date
                            ? ""
                            : draft.endDate || draft.date,
                      })
                    }
                  />{" "}
                  Repetir cada semana
                  {draft.date &&
                    " · " +
                      new Date(draft.date + "T12:00").toLocaleDateString("es", {
                        weekday: "long",
                      })}
                </label>
                {draft.weekly && (
                  <p>
                    Se repite el mismo día de la semana. Si dejas el fin en
                    blanco, se repetirá indefinidamente. Los cambios afectan a
                    toda la serie.
                  </p>
                )}
                <label>
                  {draft.weekly
                    ? "Última fecha (opcional)"
                    : "Hasta (inclusive)"}
                  <input
                    type="date"
                    min={draft.date}
                    required={!draft.weekly}
                    value={draft.endDate || (draft.weekly ? "" : draft.date)}
                    onChange={(e) =>
                      setDraft({ ...draft, endDate: e.target.value })
                    }
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!draft.allDay}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        allDay: e.target.checked,
                        time: e.target.checked ? "00:00" : "16:00",
                        endTime: "18:00",
                      })
                    }
                  />{" "}
                  Días completos
                </label>
                <p>
                  Studia respetará este tiempo. El motivo se verá en tu
                  calendario.
                </p>
              </>
            )}
            {!draft.allDay && (
              <label>
                {draft.kind === 5 ? "Inicio" : "Hora"}
                <input
                  type="time"
                  required
                  value={draft.time}
                  onChange={(e) => setDraft({ ...draft, time: e.target.value })}
                />
              </label>
            )}
            {draft.kind === 5 && !draft.allDay && (
              <label>
                Fin
                <input
                  type="time"
                  required
                  value={draft.endTime || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, endTime: e.target.value })
                  }
                />
              </label>
            )}
            {draft.kind !== 5 && (
              <>
                <label>
                  Asignatura
                  <select
                    value={draft.subjectId || ""}
                    onChange={(e) => {
                      const subject = subjects.find(
                        (s) => s.id === e.target.value,
                      );
                      setDraft({
                        ...draft,
                        subjectId: subject?.id,
                        title: draft.title || subject?.short || "",
                      });
                    }}
                  >
                    <option value="">Sin asignatura</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.short} · {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Detalles
                  <textarea
                    value={draft.notes}
                    onChange={(e) =>
                      setDraft({ ...draft, notes: e.target.value })
                    }
                  />
                </label>
              </>
            )}
            <button className="primary">Guardar</button>
            {draft.id && (
              <button
                type="button"
                onClick={() => {
                  if (
                    confirm(
                      draft.weekly
                        ? "¿Eliminar toda la serie semanal?"
                        : "¿Eliminar este evento?",
                    )
                  ) {
                    setItems(items.filter((x) => x.id !== draft.id));
                    modal.current?.close();
                  }
                }}
              >
                Eliminar
              </button>
            )}
          </form>
        ) : null}
      </dialog>
    </>
  );
}
