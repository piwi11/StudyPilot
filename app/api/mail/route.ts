import { examSummary } from "../../mail-request";
import { db, fail, local, session } from "../../server";
import { deliver } from "../../mail";
import { occurs, scheduleLabel, categories, type Entry } from "../../planner";

export async function POST(request: Request) {
  const { owner } = await session();
  if (!local(request) || !owner || request.headers.get("x-account") !== owner)
    return fail("Sesión caducada", 401);
  const input = await request.json();
  const sql = db();
  const user = sql
    .prepare("SELECT email FROM users WHERE id=? AND verified=1")
    .get(owner);
  if (!user)
    return fail("Verifica tu correo en Mi cuenta para recibir mensajes.", 403);
  const summary = input.type === "today" || input.type === "exam";
  let subject, text, signal;
  if (summary) {
    const date = input.date;
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Array.isArray(input.items))
      return fail("Revisa la agenda.");
    if (input.type === "exam") {
      if (!Array.isArray(input.subjects) || !/^\d\d:\d\d$/.test(input.time))
        return fail("Revisa la agenda.");
      text = examSummary(input.items, input.subjects, date, input.time);
      if (!text)
        return fail(
          "No encuentro ningún examen pendiente en tu calendario. No he enviado el correo.",
        );
      subject = "Tu próximo examen y tus días de estudio · StudyPilot";
      signal = "exam";
    } else {
      const entries = (input.items as Entry[])
        .filter((e) => occurs(e, date))
        .sort((a, b) => a.time.localeCompare(b.time));
      subject = "Tu agenda de hoy · StudyPilot";
      text =
        date.split("-").reverse().join("/") +
        "\n\n" +
        (entries
          .map(
            (e) =>
              `${scheduleLabel(e)} · ${categories[e.kind]} · ${e.title}${e.done ? " (hecho)" : ""}`,
          )
          .join("\n") || "Hoy no tienes eventos programados.");
      signal = "today";
    }
  } else {
    if (
      input.type !== "signal" ||
      typeof input.signal !== "string" ||
      !input.signal ||
      typeof input.reply !== "string"
    )
      return fail("Aviso no válido.");
    signal = "signal:" + input.signal;
    subject = "Recordatorio de Studia";
    text = input.reply;
  }
  const now = Date.now();
  sql
    .prepare(
      "DELETE FROM deliveries WHERE owner=? AND signal IN ('today','exam') AND created<=?",
    )
    .run(owner, now - 30000);
  if (
    !sql
      .prepare("INSERT OR IGNORE INTO deliveries VALUES(?,?,?)")
      .run(owner, signal, now).changes
  )
    return summary
      ? fail("Espera 30 segundos antes de pedir otro resumen.", 429)
      : Response.json({ ok: true });
  const error = await deliver(String(user.email), subject, text);
  if (error) {
    sql
      .prepare(
        "DELETE FROM deliveries WHERE owner=? AND signal=? AND created=?",
      )
      .run(owner, signal, now);
    return fail(error, 503);
  }
  return Response.json({ ok: true });
}
