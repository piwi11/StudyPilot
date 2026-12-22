import { verifyEmail, validEmail } from "../../mail";
import { authenticate, db, fail, local, session } from "../../server";
import { deleteMemory } from "../../memory-store";
export const POST = authenticate;
export async function PATCH(request: Request) {
  const { owner } = await session();
  if (!local(request) || !owner || request.headers.get("x-account") !== owner)
    return fail("Sesión caducada", 401);
  const input = await request.json();
  const username = String(input.username ?? "")
    .normalize("NFKC")
    .trim();
  const email = String(input.email ?? "")
    .trim()
    .toLowerCase();
  const age = String(input.age ?? "");
  const course = String(input.course ?? "").trim();
  const preferences = String(input.preferences ?? "").trim();
  if (!/^[\p{L}\p{N}_.-]{2,40}$/u.test(username))
    return fail(
      "Usa de 2 a 40 letras, números, puntos, guiones o guiones bajos.",
    );
  if (!validEmail(email)) return fail("Revisa el correo electrónico.");
  if (
    (age && (!/^\d+$/.test(age) || Number(age) < 1 || Number(age) > 120)) ||
    course.length > 80 ||
    preferences.length > 1200
  )
    return fail("Revisa la edad, el curso y las preferencias.");
  const existing = db()
    .prepare("SELECT email,verified FROM users WHERE id=?")
    .get(owner)!;
  if (existing.email !== email || !existing.verified) {
    if (
      db()
        .prepare("SELECT 1 FROM users WHERE email=? AND id<>?")
        .get(email, owner)
    )
      return fail("Correo ya registrado.", 409);
    const response = await verifyEmail(db(), email, owner, input.code);
    if (response) return response;
  }
  const result = db()
    .prepare(
      "UPDATE OR IGNORE users SET verified=1,username=?,login=?,email=?,state=json_patch(state,?) WHERE id=? AND username=? AND email=?",
    )
    .run(
      username,
      username.toLowerCase(),
      email,
      JSON.stringify({
        age,
        course,
        preferences,
        academic: {
          priority: null,
          priorities: null,
          goal: null,
          difficulty: null,
          preference: null,
          minutes: null,
        },
      }),
      owner,
      input.previousUsername,
      input.previousEmail,
    );
  if (!result.changes)
    return fail(
      "El usuario o el correo ya están en uso, o el perfil ha cambiado en otra pestaña.",
      409,
    );
  return Response.json({ username, email, age, course, preferences });
}
export async function DELETE(request: Request) {
  const { owner, jar } = await session();
  if (!local(request) || !owner || request.headers.get("x-account") !== owner)
    return fail("Sesión caducada", 401);
  const sql = db();
  sql.exec("BEGIN IMMEDIATE");
  try {
    sql.prepare("DELETE FROM email_codes WHERE scope=?").run(owner);
    sql.prepare("DELETE FROM materials WHERE owner=?").run(owner);
    sql.prepare("DELETE FROM sessions WHERE owner=?").run(owner);
    sql
      .prepare(
        "DELETE FROM attempts WHERE login IN (SELECT login FROM users WHERE id=? UNION SELECT email FROM users WHERE id=?)",
      )
      .run(owner, owner);
    sql.prepare("DELETE FROM users WHERE id=?").run(owner);
    deleteMemory(owner);
    sql.exec("COMMIT");
  } catch {
    sql.exec("ROLLBACK");
    return fail("No se pudo borrar el perfil.", 500);
  }
  jar.delete("sp-session");
  return Response.json({ ok: true });
}
export async function GET() {
  const { owner } = await session();
  if (!owner) return fail("Inicia sesión", 401);
  const user = db()
    .prepare(
      "SELECT id,username,email,verified,state,version FROM users WHERE id=?",
    )
    .get(owner)!;
  return Response.json(
    { ...user, state: JSON.parse(String(user.state)) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function PUT(request: Request) {
  const { owner } = await session();
  if (!local(request) || !owner || request.headers.get("x-account") !== owner)
    return fail("Sesión caducada", 401);
  const { state, version } = await request.json();
  // Keep the separately edited profile intact during automatic planner saves.
  delete state.age;
  delete state.course;
  delete state.bio;
  delete state.preferences;
  delete state.academic;
  delete state.notes;
  const result = db()
    .prepare(
      "UPDATE users SET state=json_patch(state,?),version=version+1 WHERE id=? AND version=?",
    )
    .run(JSON.stringify(state), owner, version);
  return result.changes
    ? Response.json({ ok: true })
    : fail("Otra pestaña ha actualizado tus datos.", 409);
}
