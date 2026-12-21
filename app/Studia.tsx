"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Send, Square, Sparkles, Trash2, X } from "lucide-react";
import { key, type Entry } from "./planner";
import { applyAction } from "./actions";
type Turn = { message: string; reply: string };
export default function Studia({
  items,
  update,
  open,
  show,
}: {
  items: Entry[];
  update: (entries: Entry[]) => void;
  open: boolean;
  show: () => void;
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
    show();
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
  return (
    <>
      {!open && (
        <div className="quick-mic">
          {recording || clip ? (
            <button onClick={show}>{clip ? "Audio listo" : "Grabando…"}</button>
          ) : (
            mic
          )}
        </div>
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
              <p className="question">{turn.message}</p>
              <p>{turn.reply}</p>
            </div>
          ))}
          {busy && <p>Un momento…</p>}
          <div ref={bottom} />
        </section>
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
        <small>
          Al enviar compartes tu mensaje o audio, el calendario y el contexto
          reciente con OpenAI.
        </small>
      </main>
    </>
  );
}
