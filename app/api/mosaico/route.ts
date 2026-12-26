import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db, fail } from "../../server";
import { validEmail, verifyEmail } from "../../mail";
import {
  categories,
  occurs,
  key,
  shift,
  overlapsReservation,
  type Entry,
} from "../../planner";
import { applyAction, type Action } from "../../actions";
import { gradeInsights } from "../../gradeInsights";
import { runStudia } from "../../studia-service";

const digest = (token: string) =>
  "mosaico:" + createHash("sha256").update(token).digest("hex");
const response = (body: unknown) =>
  Response.json(body, { headers: { "Cache-Control": "no-store" } });
const expired = () => fail("Inicia sesión de nuevo.", 401);

export async function POST(request: Request) {
  if (process.env.MOSAICO_ENABLED !== "1" || request.headers.has("origin"))
    return fail("Acceso al Mosaico desactivado.", 403);
  const url = new URL(request.url);
  const action = url.searchParams.get("action");
  const size = Number(request.headers.get("content-length"));
  if (!size || size > (action === "voice" ? 1000000 : 1024))
    return fail("Tamaño de petición incorrecto.", 413);
  const sql = db();
  const input =
    action === "voice" ? {} : await request.json().catch(() => null);
  if (!input || typeof input !== "object") return fail("Petición incorrecta.");
  if (action === "login") {
    const email = String(input.email || "")
      .trim()
      .toLowerCase();
    if (!validEmail(email)) return fail("Revisa el correo.");
    const user = sql
      .prepare("SELECT id FROM users WHERE email=? AND verified=1")
      .get(email);
    const scope = "mosaico:" + user?.id;
    if (!input.code) {
      if (user) await verifyEmail(sql, email, scope, undefined);
      return response({ sent: true });
    }
    if (!user || (await verifyEmail(sql, email, scope, input.code)))
      return fail("Código incorrecto o caducado.");
    const token = randomBytes(32).toString("hex");
    sql.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
    sql
      .prepare("INSERT INTO sessions VALUES(?,?,?)")
      .run(digest(token), user.id, Date.now() + 30 * 86400000);
    return response({ token });
  }
  const auth = request.headers.get("authorization") || "";
  if (!/^Bearer [a-f0-9]{64}$/.test(auth)) return expired();
  const hash = digest(auth.slice(7));
  const row = sql
    .prepare(
      "SELECT owner,state,version FROM sessions JOIN users ON users.id=sessions.owner WHERE token=? AND expires>?",
    )
    .get(hash, Date.now());
  if (!row) return expired();
  const owner = String(row.owner);
  sql.exec(
    "CREATE TABLE IF NOT EXISTS mosaico_pending(token TEXT PRIMARY KEY,id TEXT,version INTEGER,items TEXT,expires INTEGER, FOREIGN KEY(token) REFERENCES sessions(token) ON DELETE CASCADE)",
  );
  sql.prepare("DELETE FROM mosaico_pending WHERE expires<=?").run(Date.now());
  if (action === "logout") {
    sql.prepare("DELETE FROM sessions WHERE token=?").run(hash);
    return response({ ok: true });
  }
  if (action === "confirm") {
    const pending = sql
      .prepare("SELECT * FROM mosaico_pending WHERE token=? AND id=?")
      .get(hash, String(input.id));
    if (
      !pending ||
      !sql
        .prepare(
          "UPDATE users SET state=json_set(state,'$.items',json(?)),version=version+1 WHERE id=? AND version=?",
        )
        .run(pending.items, owner, pending.version).changes
    )
      return fail("El calendario cambió o caducó la propuesta.", 409);
    sql.prepare("DELETE FROM mosaico_pending WHERE token=?").run(hash);
    return response({ reply: "Calendario actualizado." });
  }
  const state = JSON.parse(String(row.state));
  const items: Entry[] = state.items || [];
  const now = new Date();
  if (action === "calendar") {
    const date = input.date || key(now);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      key(new Date(date + "T12:00")) !== date
    )
      return fail("Fecha incorrecta.");
    const start = new Date(date.slice(0, 8) + "01T12:00");
    const count = new Date(
      start.getFullYear(),
      start.getMonth() + 1,
      0,
    ).getDate();
    const days = Array.from({ length: count }, (_, i) => {
      const d = key(shift(start, i));
      return items.reduce(
        (mask, e) => (occurs(e, d) ? mask | (1 << e.kind) : mask),
        0,
      );
    });
    const events = items
      .filter((e) => occurs(e, date))
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((e) => ({
        time: e.allDay ? "Todo el día" : e.time,
        kind: e.kind,
        title: (e.kind === 0 ? "Examen de " : "") + e.title.slice(0, 65),
      }));
    const offset = Math.max(0, Number(input.offset) | 0);
    return response({
      date,
      today: key(now),
      first: (start.getDay() + 6) % 7,
      days,
      events: events.slice(offset, offset + 3),
      more: events.length > offset + 3,
    });
  }
  if (action !== "voice") return fail("Acción desconocida.");
  if (request.headers.get("content-type") !== "audio/wav")
    return fail("Se necesita audio WAV.");
  const audio = await request.blob();
  if (audio.size < 1000 || audio.size > 1000000)
    return fail("Vuelve a grabar el mensaje.");
  const form = new FormData();
  form.set("audio", audio, "voice.wav");
  const context = JSON.stringify({
    date: key(now),
    time: now.toTimeString().slice(0, 5),
    items: items.map(({ resourceIds, ...e }) =>
      e.kind === 5 ? { ...e, title: categories[5] } : e,
    ),
    subjects: state.subjects,
    academic: state.academic,
    analytics:
      state.studiaAnalytics === true
        ? gradeInsights(state.grades || [], state.subjects || [], key(now))
        : undefined,
  });
  const result = await runStudia(
    owner,
    new Request(request.url, { method: "POST", body: form }),
    context,
  );
  if (!result.ok) return result;
  const { message, reply, actions } = await result.json();
  if (!actions?.length) return response({ message, reply });
  try {
    const next = (actions as Action[]).reduce(applyAction, items);
    const conflict = next.some(
      (e) =>
        e.kind !== 5 &&
        next.some((b) => b.kind === 5 && overlapsReservation(b, e)),
    );
    const id = randomUUID();
    if (
      !sql
        .prepare(
          "INSERT OR REPLACE INTO mosaico_pending SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM sessions WHERE token=? AND expires>?)",
        )
        .run(
          hash,
          id,
          row.version,
          JSON.stringify(next),
          Date.now() + 300000,
          hash,
          Date.now(),
        ).changes
    )
      return expired();
    return response({
      message,
      reply:
        (conflict ? "Hay coincidencias con tiempo reservado. " : "") + reply,
      id,
    });
  } catch {
    return fail("No pude preparar los cambios. Revisa las fechas.");
  }
}
