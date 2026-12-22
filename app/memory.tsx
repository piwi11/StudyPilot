"use client";
import { useRef, useState } from "react";
import { NotebookPen, X, Download } from "lucide-react";
import { RichText } from "./Markdown";

export function MemoryPanel({ account }: { account: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState("");
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  async function sync(write = false) {
    if (
      write &&
      !draft.trim() &&
      saved &&
      !confirm("¿Olvidar todos los recuerdos de Studia?")
    )
      return;
    if (!write) {
      setLoaded(false);
      dialog.current?.showModal();
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/memory", {
        method: write ? "PUT" : "GET",
        headers: { "x-account": account, "Content-Type": "application/json" },
        body: write
          ? JSON.stringify({ previous: saved, text: draft })
          : undefined,
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error);
        return;
      }
      setSaved(data.text);
      setDraft(data.text);
      setLoaded(true);
      setEditing(false);
    } catch {
      setError("No se pudo acceder a los recuerdos. Vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }
  function close() {
    if (
      !busy &&
      (!editing ||
        draft === saved ||
        confirm("¿Descartar los cambios sin guardar?"))
    )
      dialog.current?.close();
  }
  return (
    <section className="memory-panel">
      <h2>
        <NotebookPen />
        Memoria de Studia
      </h2>
      <p>
        Studia consulta tus preferencias al responder. Borrar el chat conserva
        estos recuerdos.
      </p>
      <button className="primary" disabled={busy} onClick={() => sync()}>
        Ver recuerdos
      </button>
      <dialog
        ref={dialog}
        className="memories"
        aria-labelledby="memory-title"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <button style={{ float: "right" }} aria-label="Cerrar" onClick={close}>
          <X />
        </button>
        <h2 id="memory-title">Recuerdos de Studia</h2>
        <p>recuerdos.md · Se comparte con OpenAI al enviar un mensaje.</p>
        {error && <p role="alert">{error}</p>}
        {busy && <p>Un momento…</p>}
        {loaded &&
          (editing ? (
            <>
              <textarea
                aria-label="Editar recuerdos en Markdown"
                rows={10}
                value={draft}
                maxLength={3000}
                onChange={(e) => setDraft(e.target.value)}
              />
              <small>{draft.length}/3000</small>
              <div className="row">
                <button
                  onClick={() => {
                    setEditing(false);
                    setDraft(saved);
                    setError("");
                  }}
                  disabled={busy}
                >
                  Cancelar
                </button>
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => sync(true)}
                >
                  Guardar
                </button>
              </div>
            </>
          ) : (
            <>
              {saved ? (
                <RichText text={saved} />
              ) : (
                <p>
                  Aún no hay recuerdos. Prueba a decir «Prefiero estudiar en
                  bloques de 30 minutos».
                </p>
              )}
              <div className="row">
                <button className="primary" onClick={() => setEditing(true)}>
                  Editar
                </button>
                <a
                  download="recuerdos.md"
                  href={
                    "data:text/markdown;charset=utf-8," +
                    encodeURIComponent(saved)
                  }
                >
                  <Download size={16} /> Descargar
                </a>
              </div>
            </>
          ))}
      </dialog>
    </section>
  );
}
