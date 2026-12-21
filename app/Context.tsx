"use client";
import { useEffect, useRef, useState } from "react";
import { FileText, NotebookPen, Plus, X } from "lucide-react";
export type Resource = {
  id: string;
  title: string;
  description: string;
  body: string;
  file?: Pick<File, "name" | "type" | "size">;
  url?: string;
};
export async function library(
  account: string,
  change?: Resource | string,
): Promise<Resource[]> {
  const form = new FormData();
  if (typeof change === "string") {
    form.set("id", change);
    form.set("remove", "true");
  } else if (change) {
    form.set("id", change.id);
    form.set("meta", JSON.stringify(change));
    if (change.file instanceof File) form.set("file", change.file);
  }
  const endpoint = "/api/materials?account=" + account;
  const r = await fetch(
    endpoint,
    change
      ? { method: "POST", headers: { "x-account": account }, body: form }
      : { cache: "no-store" },
  );
  if (!r.ok) throw Error();
  return (await r.json()).map((item: Resource) => ({
    ...item,
    url: endpoint + "&id=" + item.id,
  }));
}
export function ResourceLink({ item }: { item: Resource }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (item.file) {
      setUrl(item.url || "");
      return;
    }
    const link = URL.createObjectURL(
      new Blob([item.body], { type: "text/plain;charset=utf-8" }),
    );
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [item]);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {item.file?.name || "Abrir nota"}
    </a>
  );
}
export function Context({
  account,
  resources,
  onChange,
}: {
  account: string;
  resources: Resource[];
  onChange: (items: Resource[], removed?: string) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Resource>();
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  function edit(item?: Resource) {
    setError("");
    setDraft(item || { id: "", title: "", description: "", body: "" });
    modal.current?.showModal();
  }
  async function persist(remove = false) {
    if (!draft || saving) return;
    if (
      remove &&
      !confirm("¿Eliminar este material y quitar sus enlaces del calendario?")
    )
      return;
    if (
      !remove &&
      (!draft.title.trim() || (!draft.file && !draft.body.trim()))
    ) {
      setError("Añade un título y escribe una nota o selecciona un archivo.");
      return;
    }
    setSaving(true);
    try {
      const items = await library(
        account,
        remove ? draft.id : { ...draft, id: draft.id || crypto.randomUUID() },
      );
      onChange(items, remove ? draft.id : undefined);
      modal.current?.close();
    } catch {
      setError(
        "No se pudo guardar el cambio. Comprueba el espacio del servidor.",
      );
    } finally {
      setSaving(false);
    }
  }
  const filtered = resources.filter((r) =>
    [r.title, r.description, r.body, r.file?.name]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <main className="library">
      <header>
        <h1>Contexto</h1>
        <button className="primary" onClick={() => edit()}>
          <Plus />
          Añadir material
        </button>
      </header>
      <p>
        Se guarda en tu cuenta. Al hablar con Studia se comparten títulos y
        descripciones con OpenAI. Studia puede consultar el contenido relevante
        para responderte.
      </p>
      <input
        type="search"
        aria-label="Buscar en contexto"
        placeholder="Buscar notas y archivos…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="resources">
        {filtered.map((r) => (
          <section key={r.id}>
            <h2>
              {r.file ? <FileText /> : <NotebookPen />}
              {r.title}
            </h2>
            <p>{r.description}</p>
            <p className="excerpt">{r.body}</p>
            <ResourceLink item={r} />
            <button onClick={() => edit(r)}>Editar</button>
          </section>
        ))}
      </div>
      {!filtered.length && (
        <p>
          {resources.length
            ? "Sin coincidencias."
            : "Añade apuntes o un examen escaneado para consultarlos con Studia."}
        </p>
      )}
      <dialog ref={modal}>
        <button
          aria-label="Cerrar"
          style={{ float: "right" }}
          onClick={() => modal.current?.close()}
        >
          <X />
        </button>
        {draft && (
          <form
            key={draft.id}
            onSubmit={(e) => {
              e.preventDefault();
              void persist();
            }}
          >
            <h2>{draft.id ? "Editar material" : "Nuevo material"}</h2>
            <label>
              Título
              <input
                required
                maxLength={100}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Descripción breve
              <input
                maxLength={350}
                placeholder="Ej. Control corregido de álgebra"
                value={draft.description}
                onChange={(e) =>
                  setDraft({ ...draft, description: e.target.value })
                }
              />
            </label>
            <label>
              Nota
              <textarea
                rows={5}
                maxLength={30000}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
            </label>
            <label>
              Archivo · PDF, JPG, PNG, WebP o TXT
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  e.target.value = "";
                  if (
                    ![
                      "application/pdf",
                      "image/jpeg",
                      "image/png",
                      "image/webp",
                      "text/plain",
                    ].includes(file.type) ||
                    !file.size
                  ) {
                    setError("Elige un archivo válido.");
                    return;
                  }
                  setError("");
                  setDraft({
                    ...draft,
                    file,
                    title: draft.title || file.name.slice(0, 100),
                  });
                }}
              />
            </label>
            {draft.file && (
              <button
                type="button"
                onClick={() => setDraft({ ...draft, file: undefined })}
              >
                {draft.file.name} · Quitar
              </button>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="row">
              <button disabled={saving} className="primary">
                Guardar
              </button>
              {draft.id && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => persist(true)}
                >
                  Eliminar
                </button>
              )}
            </div>
          </form>
        )}
      </dialog>
    </main>
  );
}
