import { validEmail, verifyEmail } from "./mail";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import path from "node:path";
import { developmentAddresses } from "../scripts/lan.cjs";
export const dataDir = path.resolve(
  ".studypilot",
  process.env.STUDYPILOT_TEST_DB === "1" ? "tests" : "data",
);
let connection: DatabaseSync | undefined;
export function db() {
  if (connection) return connection;
  const dir = dataDir;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const sql = new DatabaseSync(path.join(dir, "planner.sqlite"));
  sql.exec(`PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT, login TEXT UNIQUE, email TEXT UNIQUE, salt TEXT, hash BLOB, state TEXT DEFAULT '{}', version INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, owner TEXT, expires INTEGER);
CREATE TABLE IF NOT EXISTS materials(owner TEXT,id TEXT,meta TEXT,content BLOB,PRIMARY KEY(owner,id));
CREATE TRIGGER IF NOT EXISTS require_material_owner BEFORE INSERT ON materials
WHEN NOT EXISTS (SELECT 1 FROM users WHERE id=NEW.owner)
BEGIN SELECT RAISE(ABORT,'Unknown material owner'); END;
CREATE TABLE IF NOT EXISTS email_codes(email TEXT PRIMARY KEY,scope TEXT,id TEXT UNIQUE,digest TEXT,created INTEGER,remaining INTEGER);
CREATE TABLE IF NOT EXISTS reminders(id INTEGER PRIMARY KEY,owner TEXT REFERENCES users(id) ON DELETE CASCADE,email TEXT,subject TEXT,body TEXT,due INTEGER,attempts INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS reminders_due ON reminders(due);
CREATE TABLE IF NOT EXISTS deliveries(owner TEXT REFERENCES users(id) ON DELETE CASCADE,signal TEXT,created INTEGER,PRIMARY KEY(owner,signal));
CREATE TABLE IF NOT EXISTS attempts(login TEXT PRIMARY KEY,count INTEGER,until INTEGER);`);
  if (
    !sql
      .prepare("SELECT 1 FROM pragma_table_info('users') WHERE name='verified'")
      .get()
  )
    sql.exec("ALTER TABLE users ADD COLUMN verified INTEGER DEFAULT 0");
  connection = sql;
  return sql;
}
export function local(request: Request) {
  try {
    const origin = new URL(request.headers.get("origin") || request.url);
    return (
      (["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) ||
        (process.env.NODE_ENV === "development" &&
          developmentAddresses().includes(origin.hostname))) &&
      origin.host === request.headers.get("host") &&
      (request.method === "GET" || !!request.headers.get("origin"))
    );
  } catch {
    return false;
  }
}
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function session() {
  const jar = await cookies();
  const token = digest(jar.get("sp-session")?.value || "");
  const row = db()
    .prepare("SELECT owner FROM sessions WHERE token=? AND expires>?")
    .get(token, Date.now());
  return { jar, token, owner: row?.owner as string | undefined };
}
export const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
function hashPassword(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}
export async function authenticate(request: Request) {
  if (!local(request)) return fail("Origen no permitido", 403);
  const { jar, token } = await session();
  const sql = db();
  const input = await request.json();
  if (input.action === "logout") {
    sql.prepare("DELETE FROM sessions WHERE token=?").run(token);
    jar.delete("sp-session");
    return Response.json({ ok: true });
  }
  const username = String(input.username || "")
    .normalize("NFKC")
    .trim();
  const login = username.toLowerCase(),
    email = String(input.email || "")
      .trim()
      .toLowerCase();
  const password = String(input.password || "");
  if (input.action === "reset") {
    if (!validEmail(email)) return fail("Revisa el correo electrónico.");
    const user = sql
      .prepare("SELECT id,login,salt FROM users WHERE email=? AND verified=1")
      .get(email);
    const scope = "reset:" + user?.id;
    if (!input.code) {
      if (user) await verifyEmail(sql, email, scope, undefined);
      return Response.json({ verification: true });
    }
    if (password.length < 10 || password.length > 256)
      return fail("Usa entre 10 y 256 caracteres.");
    if (!user || (await verifyEmail(sql, email, scope, input.code)))
      return fail(
        "Código incorrecto, agotado o caducado. Puedes solicitar otro.",
      );
    const salt = randomBytes(16).toString("hex");
    const hash = await hashPassword(password, salt);
    sql.exec("BEGIN IMMEDIATE");
    try {
      if (
        !sql
          .prepare(
            "UPDATE users SET salt=?,hash=? WHERE id=? AND email=? AND verified=1 AND salt=?",
          )
          .run(salt, hash, user.id, email, user.salt).changes
      ) {
        sql.exec("ROLLBACK");
        return fail("La cuenta ha cambiado. Solicita otro código.", 409);
      }
      sql.prepare("DELETE FROM sessions WHERE owner=?").run(user.id);
      sql
        .prepare("DELETE FROM attempts WHERE login IN (?,?)")
        .run(user.login, email);
      sql
        .prepare("DELETE FROM email_codes WHERE scope IN (?,?)")
        .run(scope, user.id);
      sql.exec("COMMIT");
    } catch {
      sql.exec("ROLLBACK");
      return fail("No se pudo actualizar la contraseña.", 500);
    }
    return Response.json({ ok: true });
  }
  const register = input.action === "register";
  if (!login || login.length > 254 || !password || password.length > 256)
    return fail("Revisa tus datos.");
  if (
    register &&
    (!/^[\p{L}\p{N}_.-]{2,40}$/u.test(username) ||
      !validEmail(email) ||
      password.length < 10)
  )
    return fail(
      "Usa un usuario de 2 a 40 caracteres sin espacios, correo válido y contraseña de al menos 10 caracteres.",
    );
  sql.prepare("DELETE FROM attempts WHERE until<?").run(Date.now());
  const attempts = sql
    .prepare(
      "INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(login) DO UPDATE SET count=count+1 RETURNING count",
    )
    .get(login, Date.now() + 600000);
  if (Number(attempts?.count) > 10)
    return fail("Demasiados intentos. Espera diez minutos.", 429);
  const user = sql
    .prepare("SELECT id,salt,hash FROM users WHERE login=? OR email=?")
    .get(login, login);
  if (register) {
    if (user || sql.prepare("SELECT 1 FROM users WHERE email=?").get(email))
      return fail("Usuario o correo ya registrado.", 409);
    const response = await verifyEmail(
      sql,
      email,
      "register:" + login,
      input.code,
    );
    if (response) return response;
  }
  const salt =
    register || !user ? randomBytes(16).toString("hex") : String(user.salt);
  const hash = await hashPassword(password, salt);
  const id = register ? crypto.randomUUID() : String(user?.id);
  if (register) {
    if (
      !sql
        .prepare(
          "INSERT OR IGNORE INTO users(id,username,login,email,salt,hash,verified) VALUES(?,?,?,?,?,?,1)",
        )
        .run(id, username, login, email, salt, hash).changes
    )
      return fail("Usuario o correo ya registrado.", 409);
  } else if (
    !user ||
    !sql
      .prepare("SELECT 1 FROM users WHERE id=? AND salt=?")
      .get(user.id, salt) ||
    !timingSafeEqual(hash, user.hash as Uint8Array)
  )
    return fail("Usuario o contraseña incorrectos.", 401);
  sql.prepare("DELETE FROM attempts WHERE login=?").run(login);
  sql
    .prepare("DELETE FROM sessions WHERE token=? OR expires<?")
    .run(token, Date.now());
  const value = randomBytes(32).toString("hex");
  const lifetime = 7 * 86400;
  sql
    .prepare("INSERT INTO sessions VALUES(?,?,?)")
    .run(digest(value), id, Date.now() + lifetime * 1000);
  jar.set("sp-session", value, {
    httpOnly: true,
    sameSite: "strict",
    secure: request.url.startsWith("https:"),
    path: "/",
    maxAge: lifetime,
  });
  return Response.json({ ok: true });
}
