import { recordId } from "./recordId.js";
import type { Grade } from "./Analytics";
import type { Subject } from "./Account";

export const formats = {
  csv: "text/csv",
  tsv: "text/tsv",
  txt: "text/plain",
  pdf: "application/pdf",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odt: "application/vnd.oasis.opendocument.text",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};
export const maxMB = 25;
export const maxBytes = maxMB * 1024 * 1024;
export const maxRows = 100;
export function fileType(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return Object.hasOwn(formats, ext)
    ? (ext as keyof typeof formats)
    : undefined;
}

export const fields = [
  "subject",
  "kind",
  "date",
  "score",
  "weight",
  "description",
] as const;
export type RawGrade = Record<(typeof fields)[number], string>;
export type Draft = RawGrade & { selected: boolean; original: string };

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const aliases = {
  subject: ["asignatura", "materia", "subject", "curso", "course"],
  kind: [
    "tipo",
    "tipo de evaluacion",
    "prueba",
    "evaluacion",
    "type",
    "kind",
    "assessment",
  ],
  date: ["fecha", "date", "fecha de evaluacion"],
  score: [
    "nota",
    "calificacion",
    "nota sobre 10",
    "grade",
    "score",
    "nota /10",
  ],
  weight: [
    "peso",
    "peso (%)",
    "peso final (%)",
    "porcentaje",
    "weight",
    "weight (%)",
  ],
  description: ["descripcion", "description", "titulo", "title", "comentario"],
};

function splitTable(text: string, sep: string) {
  const table: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? "\n";
    if (c === '"' && (quoted || !cell)) {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === sep || c === "\n")) {
      row.push(cell.trim());
      cell = "";
      if (c === "\n") {
        if (row.some(Boolean)) table.push(row);
        row = [];
        if (table.length > maxRows + 1)
          throw Error("Divide el archivo en grupos de hasta 100 notas.");
      }
    } else cell += c;
  }
  if (quoted) throw Error("Hay comillas sin cerrar en el archivo.");
  return table;
}

export function readTable(text: string): RawGrade[] {
  const source = text
    .trim()
    .replace(/\r\n?/g, "\n")
    .replace(/^sep=.\n/i, "");
  const header = source.split("\n", 1)[0];
  const sep = ["\t", ";", ","].sort(
    (a, b) => header.split(b).length - header.split(a).length,
  )[0];
  const [columns, ...data] = splitTable(source, sep);
  if (!columns || !data.length) return [];
  const indexes = fields.map((field) =>
    columns.findIndex((c) => aliases[field].includes(normalize(c))),
  );
  if (indexes[0] < 0 || indexes[3] < 0) return [];
  if (data.some((row) => row.length !== columns.length))
    throw Error(
      "Hay filas con columnas desalineadas. Revisa los separadores o usa Studia.",
    );
  return data.map(
    (row) =>
      Object.fromEntries(
        fields.map((field, i) => [field, row[indexes[i]] ?? ""]),
      ) as RawGrade,
  );
}

function parseDate(value: string) {
  const m = value.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  const iso = m
    ? m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0")
    : value;
  if (!/^\d{4}-\d\d-\d\d$/.test(iso) || iso < "1900-01-01") return "";
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) && d.toISOString().startsWith(iso)
    ? iso
    : "";
}

function score(value: string) {
  const parts = value
    .replaceAll(",", ".")
    .match(/^(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?)|(%))?$/);
  if (!parts) return "";
  const max = Number(parts[2] ?? (parts[3] ? 100 : 10));
  if (!max || Number(parts[1]) > max) return "";
  return String(Math.round((Number(parts[1]) / max) * 1000) / 100);
}

export function subjectFor(name: string, subjects: Subject[]) {
  const matches = subjects.filter((s) => normalize(s.name) === normalize(name));
  const options = matches.length
    ? matches
    : subjects.filter((s) => normalize(s.short) === normalize(name));
  return options.length === 1 ? options[0] : undefined;
}

export function prepare(raw: RawGrade, subjects: Subject[]): Draft {
  const original = raw.score.trim();
  return {
    subject: subjectFor(raw.subject, subjects)?.name || raw.subject.trim(),
    kind: raw.kind.trim(),
    date: parseDate(raw.date.trim()),
    score: score(original),
    original,
    weight: raw.weight.trim().replace(/%$/, "").trim().replace(",", "."),
    description: raw.description.trim(),
    selected: true,
  };
}

export function valid(row: Draft) {
  const numeric = (n: string, max: number) =>
    /^\d+(\.\d{1,2})?$/.test(n) && Number(n) <= max;
  return (
    !!row.subject.trim() &&
    row.subject.length <= 80 &&
    !!row.kind.trim() &&
    row.kind.length <= 45 &&
    row.description.length <= 200 &&
    !!parseDate(row.date) &&
    numeric(row.score, 10) &&
    (!row.weight || numeric(row.weight, 100))
  );
}

export function duplicateFlags(rows: Draft[], grades: Grade[]) {
  const signature = (g: Grade | Draft) =>
    JSON.stringify([
      normalize(g.subject),
      normalize(g.kind),
      g.date,
      Number(g.score),
      normalize(g.description),
    ]);
  const seen = new Set(grades.map(signature));
  return rows.map((row) => {
    if (!valid(row)) return false;
    const id = signature(row);
    const duplicate = seen.has(id);
    if (row.selected) seen.add(id);
    return duplicate;
  });
}

export function toGrade(row: Draft, subjects: Subject[]): Grade {
  if (!valid(row)) throw Error("Revisa los datos de la nota.");
  const subject = subjectFor(row.subject, subjects);
  return {
    id: recordId(),
    subject: subject?.name || row.subject.trim(),
    subjectId: subject?.id,
    kind: row.kind.trim(),
    date: row.date,
    score: Number(row.score),
    weight: row.weight ? Number(row.weight) : undefined,
    description: row.description.trim(),
  };
}
