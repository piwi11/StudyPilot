"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, Send, Square, Sparkles, Trash2, X } from "lucide-react";
import { key, type Entry } from "./planner";
import { applyAction } from "./actions";
import type { Resource } from "./Context";
type Turn = { message: string; reply: string };
export default function Studia({
  resources,
  items,
  update,
  open,
  widget,
  proactive,
}: {
  resources: Resource[];
  items: Entry[];
  update: (entries: Entry[]) => void;
  open: boolean;
  widget: HTMLElement | null;
  proactive: boolean;
}) {
  const [history, setHistory] = useState<Turn[]>([]);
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
    try {
      setHistory(JSON.parse(localStorage.getItem("studia-chat") || "[]"));
    } catch {}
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
    const next = [...history, turn];
    setHistory(next);
    try {
      localStorage.setItem("studia-chat", JSON.stringify(next));
    } catch {
      setError("No se pudo guardar la conversación en este navegador.");
    }
  }
  const lastCheck = useRef(Date.now());
  useEffect(() => {
    if (!proactive) {
      lastCheck.current = Date.now();
      return;
    }
    const id = setInterval(() => {
      const now = new Date();
      if (
        document.hidden ||
        busy ||
        recording ||
        clip ||
        text ||
        now.getHours() < 8 ||
        now.getHours() >= 21 ||
        now.getTime() - lastCheck.current < 90 * 60000
      )
        return;
      const time = now.toTimeString().slice(0, 5);
      const next = items
        .filter((e) => e.date === key(now) && !e.done && e.time > time)
        .sort((a, b) => a.time.localeCompare(b.time))[0];
      const reply = next
        ? "Martín, a las " +
          next.time +
          " tienes " +
          next.title +
          ". ¿Necesitas preparar algo?"
        : "Martín, ¿te apetece revisar el plan de mañana?";
      lastCheck.current = now.getTime();
      if (!history.some((t) => t.reply === reply)) save({ message: "", reply });
    }, 60000);
    return () => clearInterval(id);
  }, [proactive, busy, recording, clip, text, items, history]);
  function resetChat() {
    if (
      !confirm(
        "¿Borrar la conversación y su historial en este navegador? Los eventos del calendario se conservarán.",
      )
    )
      return;
    try {
      localStorage.removeItem("studia-chat");
      setHistory([]);
      setText("");
      setClip(undefined);
      setUndo(undefined);
      setError("");
    } catch {
      setError("No se pudo borrar el historial del navegador.");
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
      const res = await fetch("/api/studia", { method: "POST", body: form });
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
          if (resource.file) form.set(resource.id, resource.file);
        const response = await fetch("/api/studia", {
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
        const after = data.actions.reduce(applyAction, before);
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
