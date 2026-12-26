import { session, fail, local } from "../../server";
import { runStudia } from "../../studia-service";
export async function POST(request: Request) {
  const { owner } = await session();
  if (!owner || request.headers.get("x-account") !== owner)
    return fail("Inicia sesión de nuevo.", 401);
  if (!local(request))
    return fail("Studia solo está disponible en local.", 403);
  return runStudia(owner, request);
}
