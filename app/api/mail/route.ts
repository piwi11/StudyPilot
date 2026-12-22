import { db, fail, local, session } from "../../server";
import { deliver } from "../../mail";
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
  if (
    input.type !== "signal" ||
    typeof input.signal !== "string" ||
    !input.signal ||
    typeof input.reply !== "string" ||
    !input.reply ||
    input.reply.length > 4000
  )
    return fail("Aviso no válido.");
  const signal = "signal:" + input.signal;
  const now = Date.now();
  if (
    !sql
      .prepare("INSERT OR IGNORE INTO deliveries VALUES(?,?,?)")
      .run(owner, signal, now).changes
  )
    return Response.json({ ok: true });
  const error = await deliver(
    String(user.email),
    "Recordatorio de Studia",
    input.reply,
    { name: "Studia" },
  );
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
