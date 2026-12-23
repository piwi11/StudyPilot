"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, Send, Check, Sparkles, Trash2, X, RefreshCw } from "lucide-react";
import { suggestions, type Suggestion } from "./studiaSuggestions";
import { categories, reviewSchedule, key, type Entry } from "./planner";
import { applyAction } from "./actions";
import { RichText } from "./Markdown";
import type { Subject, User, Turn } from "./Account";
import { progress } from "./copilot";
import { evaluate } from "./signals";
async function sendEmail(owner: string, payload: object) {
  const response = await fetch("/api/mail", {
    method: "POST",
    headers: { "x-account": owner, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error((await response.json()).error);
}
export default function Studia({
  now,
  analytics,
  user,
  subjects,
  history,
  setHistory,
  course,
  age,
  items,
  update,
  open,
  widget,
  proactive,
  academic,
  noticeHours,
}: {
  user: User;
  now: Date;
  analytics?: ReturnType<typeof import("./gradeInsights").gradeInsights>;
  subjects: Subject[];
  history: Turn[];
  setHistory: React.Dispatch<React.SetStateAction<Turn[]>>;
  course: string;
  age: string;
  items: Entry[];
  update: (entries: Entry[]) => void;
  open: boolean;
  widget: HTMLElement | null;
  proactive: boolean;
  academic: import("./copilot").AcademicProfile;
  noticeHours: number;
}) {
  const [text, setText] = useState("");
  const [phase, setPhase] = useState("");
  const busy = Boolean(phase);
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState<{ turn: Turn; shown: string }>();
  const [started, setStarted] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [bars, setBars] = useState<number[]>([]);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setStep(0);
    if (!phase) return;
    const id = setInterval(() => setStep((n) => n + 1), 2400);
    return () => clearInterval(id);
  }, [phase]);
  const phrases =
    phase === "chat"
      ? ["Pensando…", "Preparando la respuesta…", "Un momento más…"]
      : phase === "voice"
        ? ["Transcribiendo…", "Pasando tu voz a texto…"]
        : ["Activando el micrófono…"];
  const status = (
    <span className="thinking" role="status" key={step}>
      {phrases[step % phrases.length]}
    </span>
  );
  const latest = history.at(-1);
  const [page, setPage] = useState(0);
  const [followUps, setFollowUps] = useState<{
    turn: Turn;
    created: number;
    options: Suggestion[];
  }>();
  const currentOptions =
    followUps &&
    followUps.turn === latest &&
    (!latest.usedAnalytics || analytics) &&
    now.getTime() - followUps.created < 45 * 60_000
      ? followUps.options
      : [];
  const reply = latest === typed?.turn ? typed?.shown : latest?.reply;
  useEffect(() => {
    if (!typed || typed.turn !== latest) return;
    const turn = typed.turn;
    const chars = Array.from(turn.reply);
    const start = performance.now();
    const id = setInterval(() => {
      const count = Math.ceil(
        (performance.now() - start) * Math.max(0.065, chars.length / 5000),
      );
      if (count >= chars.length) {
        clearInterval(id);
        setTyped(undefined);
      } else setTyped({ turn, shown: chars.slice(0, count).join("") });
    }, 32);
    return () => clearInterval(id);
  }, [typed?.turn, latest]);

  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<Blob>();
  const [undo, setUndo] = useState<{ before: Entry[]; after: Entry[] }>();
  const recorder = useRef<MediaRecorder | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const current = useRef(items);
  useEffect(() => {
    current.current = items;
  }, [items]);
  useEffect(() => {
    return () => {
      const r = recorder.current;
      if (r) {
        r.onstop = null;
        r.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);
  useEffect(() => {
    if (open) bottom.current?.scrollIntoView({ block: "nearest" });
  }, [history, open, busy, reply]);
  function save(turn: Turn, options?: Suggestion[]) {
    setPage(0);
    setFollowUps(
      Array.isArray(options)
        ? { turn, created: Date.now(), options: options.slice(0, 3) }
        : undefined,
    );
    if (
      turn.message &&
      turn.message !== "Deshacer" &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      setTyped({ turn, shown: "" });
    setHistory((old) => [...old, turn]);
  }
  useEffect(() => {
    if (!proactive || busy || recording || clip || text) return;
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      clearTimeout(timer);
      if (document.hidden) return;
      const now = new Date();
      const morning = new Date(now);
      morning.setHours(8, 0, 0, 0);
      if (now.getHours() >= 21) morning.setDate(morning.getDate() + 1);
      const quiet = morning.getTime() - now.getTime();
      const last =
        history
          .slice()
          .reverse()
          .find((t) => t.sentAt)?.sentAt || 0;
      const pause = Math.max(
        quiet,
        last + noticeHours * 3600000 - now.getTime(),
      );
      if (pause > 0) {
        timer = setTimeout(check, pause);
        return;
      }
      const { next, wake } = evaluate(items, subjects, history, now);
      if (next) {
        if (user.verified)
          void sendEmail(user.id, {
            type: "signal",
            signal: next.signal,
            reply: user.username + ", " + next.reply,
          }).catch((error) => setError(error.message));
        setHistory((old) =>
          old.some((t) => t.signal === next.signal)
            ? old
            : [
                ...old,
                {
                  message: "",
                  reply: user.username + ", " + next.reply,
                  signal: next.signal,
                  sentAt: Date.now(),
                },
              ],
        );
      } else if (isFinite(wake))
        timer = setTimeout(check, Math.min(wake, 2147483647));
    }
    timer = setTimeout(check, 1200);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [
    proactive,
    noticeHours,
    busy,
    recording,
    clip,
    text,
    items,
    subjects,
    history,
    user,
    setHistory,
  ]);
  function resetChat() {
    if (
      !confirm(
        "¿Borrar la conversación y su historial en tu cuenta? Los eventos y los apuntes se conservarán.",
      )
    )
      return;
    try {
      setHistory([]);
      setFollowUps(undefined);
      setPage(0);
      setText("");
      setClip(undefined);
      setUndo(undefined);
      setError("");
    } catch {
      setError("No se pudo borrar el historial de tu cuenta.");
    }
  }
  async function send() {
    setPhase("chat");
    setError("");
    const before = current.current;
    try {
      const form = new FormData();
      const now = new Date();
      form.set(
        "context",
        JSON.stringify({
          date: key(now),
          time: now.toTimeString().slice(0, 5),
          items: before.map(({ resourceIds, ...entry }) =>
            entry.kind === 5 ? { ...entry, title: categories[5] } : entry,
          ),
          subjects,
          analytics,
          academic: {
            ...academic,
            estimatedMinutes:
              academic.adaptive === false
                ? 25
                : progress(before, now).estimatedMinutes,
          },
          course,
          age,
          recent: history
            .slice(-3)
            .filter((t) => analytics || !t.usedAnalytics)
            .map((t) => ({
              message: t.message.slice(-600),
              reply: t.reply.slice(-900),
            })),
        }),
      );
      form.set("message", text);
      const res = await fetch("/api/studia", {
        headers: { "x-account": user.id },
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
        return;
      }
      if (data.actions.length) {
        if (before !== current.current) {
          setError("El calendario ha cambiado. Repite la petición.");
          return;
        }
        const after: Entry[] = data.actions.reduce(applyAction, before);
        for (const event of after) {
          if (before.includes(event) || event.kind === 5 || event.subjectId)
            continue;
          const subject = subjects.find((s) =>
            [s.name, s.short].some(
              (label) => label.toLowerCase() === event.title.toLowerCase(),
            ),
          );
          if (subject) event.subjectId = subject.id;
        }
        if (!reviewSchedule(before, after)) {
          save({
            message: data.message,
            reply:
              "He conservado tu tiempo reservado. No se ha aplicado ningún cambio.",
          });
          setText("");
          return;
        }
        update(after);
        setUndo({ before, after });
      }
      save(
        {
          usedAnalytics: !!analytics,
          message: data.message,
          reply:
            data.reply +
            (data.memoryStatus ? "\n\n*" + data.memoryStatus + "*" : ""),
        },
        data.suggestions,
      );
      setText("");
    } catch {
      setError(
        "No pude completar la petición. Revisa la conexión y vuelve a intentarlo.",
      );
    } finally {
      setPhase("");
    }
  }
  async function transcribe(audio: Blob) {
    setClip(audio);
    setPhase("voice");
    setError("");
    try {
      const form = new FormData();
      const ext = audio.type.includes("mp4")
        ? "mp4"
        : audio.type.includes("ogg")
          ? "ogg"
          : "webm";
      form.set("audio", audio, "voice." + ext);
      const res = await fetch("/api/studia", {
        method: "POST",
        headers: { "x-account": user.id },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
        return;
      }
      setText((old) => [old.trimEnd(), data.message].filter(Boolean).join(" "));
      setClip(undefined);
      requestAnimationFrame(() => input.current?.focus());
    } catch {
      setError("No se pudo transcribir el audio. Puedes reintentarlo.");
    } finally {
      setPhase("");
    }
  }
  useEffect(() => {
    const stream = recorder.current?.stream;
    if (!recording || !stream) return;
    let ctx: AudioContext | undefined, analyser: AnalyserNode | undefined;
    try {
      ctx = new AudioContext();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      void ctx.resume();
    } catch {
      analyser = undefined;
    }
    const samples = new Uint8Array(512);
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
      analyser?.getByteTimeDomainData(samples);
      const peak = analyser
        ? samples.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0)
        : 0;
      setBars((old) => [...old.slice(-89), Math.min(28, 3 + peak * 0.65)]);
    }, 75);
    return () => {
      clearInterval(id);
      void ctx?.close();
    };
  }, [recording, started]);
  async function record() {
    setPhase("mic");
    setError("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream, { audioBitsPerSecond: 48000 });
      recorder.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        if (recorder.current === r) {
          recorder.current = null;
          void transcribe(new Blob(chunks, { type: r.mimeType }));
        }
      };
      r.start(1000);
      setBars([]);
      setElapsed(0);
      setStarted(Date.now());
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setError("No se pudo grabar. Comprueba el permiso del micrófono.");
    } finally {
      setPhase("");
    }
  }
  function stop(cancel: boolean) {
    const r = recorder.current;
    if (!r || r.state === "inactive") return;
    if (cancel) recorder.current = null;
    r.stop();
  }
  const mic = (
    <button
      type="button"
      aria-label="Grabar audio para Studia"
      title="Grabar audio para Studia"
      disabled={busy || recording}
      onClick={record}
    >
      <Mic />
    </button>
  );
  const controls = (
    <>
      {" "}
      {undo?.after === items && (
        <button
          onClick={() => {
            update(undo.before);
            setUndo(undefined);
            save({
              message: "Deshacer",
              reply: "He restaurado el calendario anterior.",
            });
          }}
        >
          Deshacer último cambio
        </button>
      )}
      {text.length > 8000 && (
        <p>Divide el mensaje en partes de hasta 8000 caracteres.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {clip ? (
        busy ? (
          <div className="voice-bar">{status}</div>
        ) : (
          <div className="row">
            <button
              onClick={() => {
                setClip(undefined);
                setError("");
              }}
            >
              Descartar
            </button>
            <button onClick={() => transcribe(clip)}>Reintentar</button>
          </div>
        )
      ) : recording ? (
        <div className="voice-bar">
          <button
            title="Cancelar audio"
            aria-label="Cancelar audio"
            onClick={() => stop(true)}
          >
            <X />
          </button>
          <div className="wave" aria-hidden="true">
            {bars.map((h, i) => (
              <i key={i} style={{ height: h }} />
            ))}
          </div>
          <span>
            {String(Math.floor(elapsed / 60)).padStart(2, "0")}:
            {String(elapsed % 60).padStart(2, "0")}
          </span>
          <button
            className="primary"
            title="Detener y transcribir"
            aria-label="Detener y transcribir"
            onClick={() => stop(false)}
          >
            <Check />
          </button>
        </div>
      ) : (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && text.trim() && text.length <= 8000) void send();
          }}
        >
          {mic}
          <textarea
            ref={input}
            rows={1}
            maxLength={8000}
            aria-label="Mensaje"
            placeholder={
              phase === "mic" ? "Activando micrófono…" : "Escribe a Studia…"
            }
            value={open && phase === "chat" ? "" : text}
            disabled={busy}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button
            className="primary"
            disabled={busy || !text.trim() || text.length > 8000}
            aria-label="Enviar"
          >
            <Send />
          </button>
        </form>
      )}
    </>
  );
  return (
    <>
      {!open && !widget && recording && (
        <div className="floating-voice">{controls}</div>
      )}
      {!open &&
        widget &&
        createPortal(
          <>
            <h2>
              <Sparkles />
              Studia
            </h2>
            <div className="last-reply" tabIndex={0} aria-live="polite">
              {phase === "chat" ? (
                status
              ) : (
                <RichText text={reply ?? "¿Qué quieres organizar hoy?"} />
              )}
            </div>
            {controls}
          </>,
          widget,
        )}
      <main className="chat" hidden={!open}>
        <button
          className="reset-chat"
          disabled={busy || recording}
          title="Borrar conversación"
          aria-label="Borrar conversación"
          onClick={resetChat}
        >
          <Trash2 size={17} />
        </button>
        <h2>
          <Sparkles />
          Studia
        </h2>
        <section className="thread" tabIndex={0} aria-live="polite">
          {!history.length && <p>¿Qué quieres organizar o estudiar hoy?</p>}
          {history.map((turn, i) => (
            <div key={i}>
              {turn.message && <p className="question">{turn.message}</p>}
              <RichText text={turn === latest ? (reply ?? "") : turn.reply} />
            </div>
          ))}
          {phase === "chat" && (
            <>
              <p className="question">{text}</p>
              <p>{status}</p>
            </>
          )}
          <div ref={bottom} />
        </section>
        {open && !busy && !recording && !clip && !text && (
          <div className="row chat-prompts">
            {suggestions(now, items, analytics, currentOptions, page).map(
              ({ label, prompt }) => (
                <button
                  key={label}
                  title={prompt}
                  onClick={() => {
                    setText(prompt);
                    input.current?.focus();
                  }}
                >
                  {label}
                </button>
              ),
            )}
            <button
              title="Otras sugerencias"
              aria-label="Otras sugerencias"
              onClick={() => setPage((value) => value + 1)}
            >
              <RefreshCw size={16} />
            </button>
          </div>
        )}
        {open && controls}
        <small>
          OpenAI recibe el mensaje o audio, el calendario, las asignaturas, la
          edad, el curso, las preferencias, los apuntes y hasta tres
          intercambios recientes.
          {analytics &&
            " Analytics activo: también se incluyen medias y notas recientes."}
        </small>
      </main>
    </>
  );
}
