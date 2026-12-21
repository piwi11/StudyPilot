import { db, fail, local, session } from "../../server";
function list(owner: string) {
  return Response.json(
    db()
      .prepare("SELECT meta FROM materials WHERE owner=?")
      .all(owner)
      .map((r) => JSON.parse(String(r.meta))),
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function GET(request: Request) {
  const { owner } = await session();
  const query = new URL(request.url).searchParams;
  if (!owner || owner !== query.get("account"))
    return fail("Sesión caducada", 401);
  const id = query.get("id");
  if (!id) return list(owner);
  const row = db()
    .prepare("SELECT meta,content FROM materials WHERE owner=? AND id=?")
    .get(owner, id);
  if (!row?.content) return fail("Archivo no encontrado", 404);
  const { file } = JSON.parse(String(row.meta));
  return new Response(new Uint8Array(row.content as Uint8Array), {
    headers: {
      "Content-Type": file.type,
      "Content-Disposition":
        "inline; filename*=UTF-8''" + encodeURIComponent(file.name),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Cache-Control": "private, no-store",
    },
  });
}
export async function POST(request: Request) {
  const { owner } = await session();
  if (!owner || !local(request) || owner !== request.headers.get("x-account"))
    return fail("Sesión caducada", 401);
  const form = await request.formData();
  const id = String(form.get("id"));
  if (!/^[a-f0-9-]{36}$/.test(id)) return fail("Material inválido");
  const sql = db();
  if (form.has("remove"))
    sql.prepare("DELETE FROM materials WHERE owner=? AND id=?").run(owner, id);
  else {
    const { title, body, description, file } = JSON.parse(
      String(form.get("meta")),
    );
    const upload = form.get("file");
    const meta = { id, title, body, description };
    if (upload instanceof File) {
      if (
        ![
          "application/pdf",
          "image/png",
          "image/jpeg",
          "image/webp",
          "text/plain",
        ].includes(upload.type)
      )
        return fail("Formato no válido");
      const data = Buffer.from(await upload.arrayBuffer());
      sql.prepare("INSERT OR REPLACE INTO materials VALUES(?,?,?,?)").run(
        owner,
        id,
        JSON.stringify({
          ...meta,
          file: { name: upload.name, size: data.length, type: upload.type },
        }),
        data,
      );
    } else if (file) {
      const existing = sql
        .prepare("SELECT meta FROM materials WHERE owner=? AND id=?")
        .get(owner, id);
      if (!existing) return fail("Archivo no encontrado", 404);
      sql.prepare("UPDATE materials SET meta=? WHERE owner=? AND id=?").run(
        JSON.stringify({
          ...meta,
          file: JSON.parse(String(existing.meta)).file,
        }),
        owner,
        id,
      );
    } else
      sql
        .prepare("INSERT OR REPLACE INTO materials VALUES(?,?,?,NULL)")
        .run(owner, id, JSON.stringify(meta));
  }
  return list(owner);
}
