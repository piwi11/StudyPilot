import { useEffect, useRef, useState } from "react";
import { Upload, Sparkles, X, FileText } from "lucide-react";
import type { Grade } from "./Analytics";
import type { Subject } from "./Account";
import {
  formats,
  fileType,
  maxBytes,
  maxMB,
  maxRows,
  readTable,
  prepare,
  valid,
  duplicateFlags,
  toGrade,
  fields,
  type Draft,
  type RawGrade,
} from "./gradeImportData";
import styles from "./analytics.module.css";

const labels = {
  subject: "Asignatura",
  kind: "Tipo",
  date: "Fecha",
  score: "Nota / 10",
  weight: "Peso (%)",
  description: "Descripción",
};

export default function GradeImport({
  account,
  subjects,
  grades,
  onImport,
}: {
  account: string;
  subjects: Subject[];
  grades: Grade[];
  onImport: (rows: Grade[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File>();
  const [rows, setRows] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [partial, setPartial] = useState(false);
  const [message, setMessage] = useState("");
  const [bulkDate, setBulkDate] = useState("");
  const [bulkKind, setBulkKind] = useState("");
  useEffect(() => () => controller.current?.abort(), []);
  const duplicates = duplicateFlags(rows, grades);
  const chosen = rows.filter((row) => row.selected);
  const invalid = chosen.filter((row) => !valid(row)).length;
  const repeated = rows.some((row, i) => row.selected && duplicates[i]);
  function clear() {
    controller.current?.abort();
    setBusy(false);
    setRows([]);
    setError("");
    setPartial(false);
    setBulkDate("");
    setBulkKind("");
  }
  async function read(file: File, ai: boolean) {
    clear();
    const ext = fileType(file.name);
    if (!ext || !file.size || file.size > maxBytes) {
      setError(`Elige un archivo compatible de hasta ${maxMB} MB.`);
      setFile(undefined);
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    try {
      let data: RawGrade[];
      if (ai) {
        const body = new FormData();
        body.set("file", file);
        const res = await fetch("/api/grade-import", {
          method: "POST",
          headers: { "x-account": account },
          body,
          signal: abort.signal,
        });
        const result = await res.json();
        if (abort.signal.aborted) return;
        if (!res.ok) throw Error(result.error);
        data = result.rows;
        setPartial(result.incomplete);
      } else {
        if (!["csv", "tsv", "txt"].includes(ext)) return;
        if (file.size > 1024 * 1024)
          throw Error(
            "Para una tabla de más de 1 MB, divide el archivo o usa Studia.",
          );
        data = readTable(await file.text());
        if (abort.signal.aborted) return;
        if (!data.length)
          throw Error(
            "No se reconocen las columnas. Incluye «Asignatura» y «Nota» o prueba con Studia.",
          );
      }
      if (data.length > maxRows)
        throw Error("Divide el archivo en grupos de hasta 100 notas.");
      const next = data.map((row) => prepare(row, subjects));
      const flags = duplicateFlags(next, grades);
      setRows(next.map((row, i) => ({ ...row, selected: !flags[i] })));
    } catch (e) {
      if (!abort.signal.aborted)
        setError(
          e instanceof Error ? e.message : "No se ha podido leer el archivo.",
        );
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  function save() {
    if (!chosen.length || invalid) return;
    if (
      repeated &&
      !confirm(
        "Has seleccionado posibles duplicados. ¿Quieres añadirlos igualmente?",
      )
    )
      return;
    onImport(chosen.map((row) => toGrade(row, subjects)));
    setMessage(
      chosen.length === 1
        ? "1 nota añadida"
        : chosen.length + " notas añadidas",
    );
    dialog.current?.close();
  }
  return (
    <>
      <button
        className={styles.upload}
        onClick={() => {
          setMessage("");
          dialog.current?.showModal();
        }}
      >
        <Upload />
        Importar notas
      </button>
      {message && <small role="status">{message}</small>}
      <dialog
        ref={dialog}
        className={styles.importer}
        aria-labelledby="import-title"
        onClose={() => {
          clear();
          setFile(undefined);
        }}
      >
        <h2 id="import-title">
          <FileText />
          Importar notas
          <button aria-label="Cerrar" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </h2>
        <p>
          Excel, Word, OpenDocument (.ods y .odt), PDF, imágenes, CSV, TSV o TXT
          · Hasta {maxMB} MB y {maxRows} notas de un solo alumno.
        </p>
        <small className={styles.studiaHint}>
          Si eliges la lectura con IA, <Sparkles aria-hidden="true" />{" "}
          <strong>Studia</strong> interpretará los datos del archivo.
        </small>
        <label className={styles.picker}>
          {file?.name || "Seleccionar archivo"}
          <input
            type="file"
            aria-label="Seleccionar archivo"
            accept={Object.keys(formats)
              .map((ext) => "." + ext)
              .join(",")}
            onChange={(e) => {
              const next = e.target.files?.[0];
              e.target.value = "";
              if (next) {
                setFile(next);
                void read(next, false);
              }
            }}
          />
        </label>
        {busy ? (
          <p role="status">Leyendo el archivo…</p>
        ) : (
          !rows.length && (
            <>
              <p>
                Las tablas CSV, TSV y TXT se leen aquí si tienen columnas de
                asignatura y nota.
              </p>
              {file && (
                <div className={styles.ai}>
                  <p>
                    Al usar Studia, enviarás{" "}
                    {fileType(file.name) === "ods"
                      ? "el contenido de las tablas"
                      : "este archivo"}{" "}
                    a OpenAI para extraer las notas, aunque la conexión con
                    Analytics esté desactivada. Elimina antes los datos
                    personales innecesarios. StudyPilot no guarda el archivo ni
                    lo añade al chat.
                  </p>
                  <button
                    className="primary"
                    onClick={() => void read(file, true)}
                  >
                    <Sparkles />
                    Leer con Studia
                  </button>
                </div>
              )}
            </>
          )
        )}
        {error && <p role="alert">{error}</p>}
        {!!rows.length && (
          <>
            <p>
              Comprueba las {rows.length} filas con el archivo original. Las
              fracciones y los porcentajes se convierten a una escala de 0 a 10.
              Desmarca lo que no quieras importar.
            </p>
            {partial && (
              <p role="alert">
                Studia no ha podido leer todo el documento. Revisa si faltan
                notas.
              </p>
            )}
            {rows.some((row) => !row.date || !row.kind.trim()) && (
              <div className={styles.bulk}>
                <label>
                  Fecha que falta
                  <input
                    type="date"
                    value={bulkDate}
                    onChange={(e) => setBulkDate(e.target.value)}
                  />
                </label>
                <label>
                  Tipo que falta
                  <input
                    placeholder="Ej. Examen"
                    maxLength={45}
                    value={bulkKind}
                    onChange={(e) => setBulkKind(e.target.value)}
                  />
                </label>
                <button
                  className={styles.upload}
                  disabled={!bulkDate && !bulkKind.trim()}
                  onClick={() =>
                    setRows(
                      rows.map((row) => ({
                        ...row,
                        date: row.date || bulkDate,
                        kind: row.kind.trim() || bulkKind.trim(),
                      })),
                    )
                  }
                >
                  Rellenar huecos
                </button>
              </div>
            )}
            <div className={styles.preview}>
              {rows.map((row, i) => (
                <div className={styles.record} key={i}>
                  <label>
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={() =>
                        setRows(
                          rows.map((r, j) =>
                            i === j ? { ...r, selected: !r.selected } : r,
                          ),
                        )
                      }
                    />{" "}
                    Fila {i + 1}{" "}
                    {row.original && " · Original: " + row.original}
                    {duplicates[i]
                      ? " · Posible duplicado"
                      : !valid(row)
                        ? " · Revisar datos"
                        : ""}
                  </label>
                  {fields.map((field) => (
                    <label key={field}>
                      {labels[field]}
                      <input
                        type={field === "date" ? "date" : "text"}
                        inputMode={
                          field === "score" || field === "weight"
                            ? "decimal"
                            : undefined
                        }
                        list={
                          field === "subject" ? "grade-subjects" : undefined
                        }
                        value={row[field]}
                        onChange={(e) => {
                          const v = e.target.value;
                          setRows(
                            rows.map((r, j) =>
                              i === j
                                ? {
                                    ...r,
                                    [field]:
                                      field === "score" || field === "weight"
                                        ? v.replace(",", ".")
                                        : v,
                                  }
                                : r,
                            ),
                          );
                        }}
                      />
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
        <div className={styles.actions}>
          {invalid > 0 && (
            <small role="alert">
              Revisa {invalid} filas. Asignatura, tipo, fecha y nota son
              obligatorios. Peso opcional de 0 a 100.
            </small>
          )}
          <button onClick={() => dialog.current?.close()}>Cancelar</button>
          {!!rows.length && (
            <button
              className="primary"
              disabled={!chosen.length || !!invalid}
              onClick={save}
            >
              Importar {chosen.length} {chosen.length === 1 ? "nota" : "notas"}
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
