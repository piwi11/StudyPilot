import { session, local, fail } from "../../server";
import { readMemory, replaceMemory } from "../../memory-store";

export async function GET(request: Request) {
  const { owner } = await session();
  if (!owner || request.headers.get("x-account") !== owner)
    return fail("Inicia sesión de nuevo.", 401);
  return Response.json(
    { text: readMemory(owner) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function PUT(request: Request) {
  const { owner } = await session();
  if (!owner || !local(request) || request.headers.get("x-account") !== owner)
    return fail("Inicia sesión de nuevo.", 401);
  const { previous, text } = await request.json();
  if (!replaceMemory(owner, previous, text))
    return fail(
      "El documento ha cambiado. Vuelve a abrirlo antes de editar.",
      409,
    );
  return Response.json({ text: readMemory(owner) });
}
