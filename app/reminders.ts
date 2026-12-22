import { db, fail } from "./server";
import { deliver } from "./mail";

export async function sendStudiaEmail(
  owner: string,
  message: string,
  args: unknown,
) {
  const sql = db();
  const user = sql
    .prepare("SELECT email FROM users WHERE id=? AND verified=1")
    .get(owner);
  if (!user)
    return fail("Verifica tu correo en Mi cuenta para recibir mensajes.", 403);
  const { subject, body, sendAt } = (args ?? {}) as Record<string, unknown>;
  if (
    typeof subject !== "string" ||
    !subject.trim() ||
    subject.length > 160 ||
    /[\r\n]/.test(subject) ||
    typeof body !== "string" ||
    !body.trim() ||
    body.length > 12000
  )
    return fail(
      "No pude preparar el correo. Prueba con una petición más breve.",
    );
  const success = (reply: string) =>
    Response.json({ message, reply, actions: [] });
  if (sendAt !== null) {
    if (
      typeof sendAt !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(sendAt)
    )
      return fail("Indica la fecha y hora del recordatorio.");
    const due = new Date(sendAt);
    if (!Number.isFinite(+due) || +due <= Date.now())
      return fail("Elige una fecha y hora futuras para el recordatorio.");
    sql
      .prepare(
        "INSERT INTO reminders(owner,email,subject,body,due) VALUES(?,?,?,?,?)",
      )
      .run(owner, user.email, subject, body, +due);
    return success(
      "He programado el correo «" +
        subject +
        "» para el " +
        due.toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short" }) +
        ". El servidor de StudyPilot debe estar encendido para enviarlo a tiempo.",
    );
  }
  const error = await deliver(String(user.email), subject, body, {
    name: "Studia",
  });
  return error
    ? fail(error, 503)
    : success("Te he enviado «" + subject + "» a tu correo verificado.");
}

export async function flushReminders() {
  const sql = db();
  const now = Date.now();
  // Lease each due message so concurrent workers cannot both send it.
  const row = sql
    .prepare(
      `UPDATE reminders SET due=?,attempts=attempts+1 WHERE id=(
 SELECT id FROM reminders WHERE due<=? ORDER BY due LIMIT 1
 ) RETURNING *`,
    )
    .get(now + 300000, now);
  if (!row) return;
  const verified = sql
    .prepare("SELECT 1 FROM users WHERE id=? AND email=? AND verified=1")
    .get(row.owner, row.email);
  if (verified) {
    const error = await deliver(
      String(row.email),
      String(row.subject),
      String(row.body),
      { name: "Studia" },
    );
    if (error && Number(row.attempts) < 3) return;
    if (error) console.error("Scheduled email failed after three attempts.");
  }
  sql.prepare("DELETE FROM reminders WHERE id=?").run(row.id);
}
