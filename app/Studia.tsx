"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, Send, Square, Sparkles, Trash2, X } from "lucide-react";
import { reviewSchedule, key, type Entry } from "./planner";
import { applyAction } from "./actions";
import type { Resource } from "./Context";
import type { Subject, User, Turn } from "./Account";
import { evaluate } from "./signals";
export default function Studia({
  user,
  subjects,
  history,
  setHistory,
  course,
  age,
  resources,
  items,
  update,
  open,
  widget,
  proactive,
}: {
  user: User;
  subjects: Subject[];
  history: Turn[];
  setHistory: React.Dispatch<React.SetStateAction<Turn[]>>;
  course: string;
  age: string;
  resources: Resource[];
  items: Entry[];
  update: (entries: Entry[]) => void;
  open: boolean;
  widget: HTMLElement | null;
  proactive: boolean;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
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
  }, [history, open, busy]);
  function save(turn: Turn) {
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
      const pause = Math.max(quiet, last + 3600000 - now.getTime());
      if (pause > 0) {
        timer = setTimeout(check, pause);
        return;
      }
      const { next, wake } = evaluate(items, subjects, history, now);
      if (next) {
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
        "¿Borrar la conversación y su historial en tu cuenta? Los eventos del calendario se conservarán.",
      )
    )
      return;
    try {
      setHistory([]);
      setText("");
      setClip(undefined);
      setUndo(undefined);
      setError("");
    } catch {
      setError("No se pudo borrar el historial de tu cuenta.");
    }
  }
  async function send(audio?: Blob) {
    setBusy(true);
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
          items: before,
          subjects,
          course,
          age,
          library: resources.map(({ id, title, description, file }) => ({
            id,
            title,
            description,
            filename: file?.name,
          })),
          recent: history.slice(-6),
        }),
      );
      if (audio)
        form.set(
          "audio",
          audio,
          audio.type.includes("mp4") ? "voice.mp4" : "voice.webm",
        );
      else form.set("message", text);
      const res = await fetch("/api/studia", {
        headers: { "x-account": user.id },
        method: "POST",
        body: form,
      });
      let data = await res.json();
      if (!res.ok) {
        setError(data.error);
        return;
      }
      if (data.readIds?.length) {
        const selected = resources.filter((r) => data.readIds.includes(r.id));
        if (
          !selected.length ||
          selected.reduce(
            (sum, r) => sum + (r.file?.size || 0) + r.body.length * 4,
            0,
          ) > 10500000
        ) {
          setError(
            "No puedo consultar esos materiales juntos. Prueba con uno cada vez.",
          );
          return;
        }
        form.delete("audio");
        form.set("message", data.message);
        form.set(
          "materials",
          JSON.stringify(selected.map(({ id, body }) => ({ id, body }))),
        );
        for (const resource of selected)
          if (resource.file && resource.url) {
            const download = await fetch(resource.url);
            if (!download.ok) throw Error();
            form.set(resource.id, await download.blob(), resource.file.name);
          }
        const response = await fetch("/api/studia", {
          headers: { "x-account": user.id },
          method: "POST",
          body: form,
        });
        data = await response.json();
        if (!response.ok) {
          setError(data.error);
          return;
        }
      }
      if (data.actions.length) {
        if (before !== current.current) {
          setError("El calendario ha cambiado. Repite la petición.");
          return;
        }
        const after: Entry[] = data.actions.reduce(applyAction, before);
        for (const event of after) {
          if (before.includes(event) || event.subjectId) continue;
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
              "He conservado tu tiempo libre. No se ha aplicado ningún cambio.",
          });
          if (!audio) setText("");
          return;
        }
        update(after);
        setUndo({ before, after });
      }
      save({ message: data.message, reply: data.reply });
      if (!audio) setText("");
    } catch {
      setError(
        "No pude completar la petición. Revisa la conexión y vuelve a intentarlo.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function record() {
    setBusy(true);
    setError("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      recorder.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      const timeout = setTimeout(() => {
        if (r.state === "recording") stop(false);
      }, 60000);
      r.onstop = () => {
        clearTimeout(timeout);
        r.stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        if (recorder.current === r) {
          recorder.current = null;
          setClip(new Blob(chunks, { type: r.mimeType }));
        }
      };
      r.start();
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setError("No se pudo grabar. Comprueba el permiso del micrófono.");
    } finally {
      setBusy(false);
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
      {error && <p role="alert">{error}</p>}
      {clip ? (
        <div className="row">
          Audio listo
          <button onClick={() => setClip(undefined)}>Descartar</button>
          <button
            className="primary"
            onClick={() => {
              setClip(undefined);
              void send(clip);
            }}
          >
            Enviar audio
          </button>
        </div>
      ) : recording ? (
        <div className="row">
          Grabando · máximo 1 min
          <button onClick={() => stop(true)} aria-label="Cancelar audio">
            <X />
          </button>
          <button className="primary" onClick={() => stop(false)}>
            <Square />
            Detener
          </button>
        </div>
      ) : (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && text.trim()) void send();
          }}
        >
          {mic}
          <textarea
            rows={1}
            maxLength={8000}
            aria-label="Mensaje"
            placeholder="Escribe a Studia…"
            value={text}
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
            disabled={busy || !text.trim()}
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
      {!open &&
        widget &&
        createPortal(
          <>
            <h2>
              <Sparkles />
              Studia
            </h2>
            <div className="last-reply" aria-live="polite">
              {busy
                ? "Un momento…"
                : history.at(-1)?.reply || "¿Qué quieres organizar hoy?"}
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
        <section className="thread" aria-live="polite">
          {!history.length && <p>¿Qué quieres organizar o estudiar hoy?</p>}
          {history.map((turn, i) => (
            <div key={i}>
              {turn.message && <p className="question">{turn.message}</p>}
              <p>{turn.reply}</p>
            </div>
          ))}
          {busy && <p>Un momento…</p>}
          <div ref={bottom} />
        </section>
        {open && controls}
        <small>
          OpenAI recibe el mensaje o audio, el calendario, el chat reciente, el
          índice de Contexto y los materiales consultados.
        </small>
      </main>
    </>
  );
}
