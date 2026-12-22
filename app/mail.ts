import path from "node:path";
import nodemailer from "nodemailer";
import { createHash, randomInt, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

export function validEmail(email: string) {
  return (
    email.length <= 254 &&
    /^[a-z0-9._%+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)
  );
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type Sender = { name: "StudyPilot"; pin: string } | { name: "Studia" };
function emailHtml(subject: string, text: string, sender: Sender) {
  const pin = sender.name === "StudyPilot" ? sender.pin : undefined;
  const title = escapeHtml(subject.replace(" · StudyPilot", ""));
  const sections = text
    .split("\n\n")
    .map((paragraph, index) => {
      const body = escapeHtml(paragraph).replaceAll("\n", "<br>");
      if (pin && index === 0)
        return `<p>Introduce este código en StudyPilot. Caduca en 10 minutos.</p><div style="background:#dee9dc;color:#344f43;border-radius:12px;padding:18px 4px;font:bold 30px monospace;letter-spacing:5px;text-align:center">${pin}</div>`;
      return `<p style="margin:16px 0 0;padding:14px 16px;background:${index === 0 ? "#dee9dc" : "#faf6eb"};border-radius:10px;overflow-wrap:anywhere">${body}</p>`;
    })
    .join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>
 <body style="margin:0;background-color:#faf6eb;background-image:linear-gradient(#aa937014 1px,transparent 1px),linear-gradient(90deg,#aa937014 1px,transparent 1px);background-size:24px 24px;font:16px/1.6 Nunito,'Trebuchet MS',sans-serif;color:#393731">
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 12px">
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fffef9;border:1px solid #dedacc;border-radius:18px;text-align:left">
 <tr><td style="background:#344f43;color:#fffcf5;padding:18px 24px;border-radius:18px 18px 0 0;font:700 29px Caveat,'Segoe Print',cursive"><strong><img src="cid:studypilot@studypilot.local" width="32" height="32" alt="" style="vertical-align:middle;border:0;margin-right:6px"> StudyPilot</strong></td></tr>
 <tr><td style="padding:26px 24px"><h1 style="font-size:24px;line-height:1.3;margin:0;color:#393731">${title}</h1>${sender.name === "Studia" ? '<div style="font:600 13px Nunito,Arial,sans-serif;color:#645e55;margin-top:8px"><img src="cid:studia@studypilot.local" width="18" height="18" alt="" style="vertical-align:middle;border:0;margin-right:5px"> Enviado por Studia</div>' : ""}${sections}</td></tr>
 <tr><td style="padding:18px 24px;border-top:1px solid #dedacc;font-size:13px;color:#645e55">StudyPilot · Mensaje automático. No respondas a este correo.</td></tr>
 </table></td></tr></table></body></html>`;
}

export async function deliver(
  to: string,
  subject: string,
  text: string,
  sender: Sender,
) {
  const {
    SMTP_HOST: host,
    SMTP_USER: user,
    SMTP_PASS: pass,
    SMTP_FROM: from = user,
  } = process.env;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!host || !user || !pass || !from)
    return "El servidor de correo todavía no está configurado.";
  try {
    const transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: true,
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
    });
    await transport.sendMail({
      from,
      to: { name: "", address: to },
      subject,
      text,
      html: emailHtml(subject, text, sender),
      attachments: (sender.name === "Studia"
        ? ["studypilot", "studia"]
        : ["studypilot"]
      ).map((name) => ({
        filename: name + ".png",
        path: path.join(process.cwd(), "app", "mail-icons", name + ".png"),
        cid: name + "@studypilot.local",
        contentType: "image/png",
        contentDisposition: "inline" as const,
      })),
    });
  } catch {
    return "No se pudo enviar el correo. Inténtalo más tarde.";
  }
}

function digest(id: string, code: string) {
  return createHash("sha256")
    .update(id + code)
    .digest("hex");
}

export async function verifyEmail(
  sql: DatabaseSync,
  email: string,
  scope: string,
  code: unknown,
) {
  const now = Date.now();
  sql.prepare("DELETE FROM email_codes WHERE created<=?").run(now - 600000);
  if (!code) {
    const id = randomUUID();
    const pin = randomInt(1000000).toString().padStart(6, "0");
    if (
      !sql
        .prepare(
          `INSERT INTO email_codes VALUES(?,?,?,?,?,5)
 ON CONFLICT(email) DO UPDATE SET scope=excluded.scope,id=excluded.id,digest=excluded.digest,created=excluded.created,remaining=5
 WHERE email_codes.created<=?`,
        )
        .run(email, scope, id, digest(id, pin), now, now - 60000).changes
    )
      return Response.json(
        { error: "Espera un minuto entre envíos." },
        { status: 429 },
      );
    const error = await deliver(
      email,
      scope.startsWith("reset:")
        ? "Restablece tu contraseña de StudyPilot"
        : "Verifica tu correo de StudyPilot",
      `Tu código ${scope.startsWith("reset:") ? "para cambiar tu contraseña" : "de verificación"} es ${pin}. Caduca en 10 minutos.\n\nNo compartas este código. Si no lo has solicitado, ignora este mensaje.`,
      { name: "StudyPilot", pin },
    );
    if (error) {
      sql.prepare("DELETE FROM email_codes WHERE id=?").run(id);
      return Response.json({ error }, { status: 503 });
    }
    return Response.json({ verification: true });
  }
  const row = sql
    .prepare(
      "UPDATE email_codes SET remaining=remaining-1 WHERE email=? AND scope=? AND remaining>0 RETURNING id,digest",
    )
    .get(email, scope);
  if (
    !row ||
    typeof code !== "string" ||
    !/^\d{6}$/.test(code) ||
    row.digest !== digest(String(row.id), code) ||
    !sql.prepare("DELETE FROM email_codes WHERE id=?").run(row.id).changes
  )
    return Response.json(
      {
        error: "Código incorrecto, agotado o caducado. Puedes solicitar otro.",
      },
      { status: 400 },
    );
}
