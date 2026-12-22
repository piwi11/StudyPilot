// Run in a separate Node process with an isolated database and fake SMTP.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const path = require("node:path");
const temp = fs.mkdtempSync(
  path.join(require("node:os").tmpdir(), "studypilot-"),
);
const original = process.cwd();
const inbox = [];
const jar = {
  set(name, value) {
    this[name] = { value };
  },
  get(name) {
    return this[name];
  },
};
require("next/headers").cookies = async () => jar;
const preview = require("nodemailer").createTransport({
  streamTransport: true,
  buffer: true,
});
require("nodemailer").createTransport = () => ({
  sendMail: async (message) => inbox.push(message),
});
require.extensions[".ts"] = (module, file) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
fs.cpSync(
  path.join(original, "app", "mail-icons"),
  path.join(temp, "app", "mail-icons"),
  { recursive: true },
);
process.chdir(temp);
const account = require("../app/api/account/route.ts");
const mail = require("../app/api/mail/route.ts");
const { db } = require("../app/server.ts");
const request = (data, id = "") =>
  new Request("http://localhost/api/account", {
    method: "POST",
    headers: { host: "localhost", origin: "http://localhost", "x-account": id },
    body: JSON.stringify(data),
  });
const code = () => inbox.at(-1).text.match(/\d{6}/)[0];
async function test() {
  const registration = {
    action: "register",
    username: "student",
    password: "example-password",
    email: "student@example.com",
  };
  const register = (code) => account.POST(request({ ...registration, code }));
  delete process.env.SMTP_HOST;
  assert.equal((await register()).status, 503);
  Object.assign(process.env, {
    SMTP_HOST: "example.com",
    SMTP_USER: "test@example.com",
    SMTP_PASS: "fake",
  });
  assert.equal((await (await register()).json()).verification, true);
  assert.equal((await register()).status, 429);
  assert.equal((await register("invalid")).status, 400);
  assert.equal((await account.GET()).status, 401);
  assert.equal((await register(code())).status, 200);
  const user = await (await account.GET()).json();
  assert.equal(user.verified, 1);
  const patch = (code) =>
    account.PATCH(
      request(
        {
          username: user.username,
          previousUsername: user.username,
          previousEmail: user.email,
          email: "new@example.com",
          code,
        },
        user.id,
      ),
    );
  assert.equal((await (await patch()).json()).verification, true);
  assert.equal((await (await account.GET()).json()).email, user.email);
  assert.equal((await patch(code())).status, 200);
  const { evaluate } = require("../app/signals.ts");
  const { next } = evaluate(
    [{ id: "a", kind: 0, title: "Science", date: "2026-01-03", time: "12:00" }],
    [],
    [],
    new Date("2026-01-02T10:00"),
  );
  assert.ok(next);
  const alert = { type: "signal", signal: next.signal, reply: next.reply };
  const send = (data) => mail.POST(request(data, user.id));
  assert.equal((await send(alert)).status, 200);
  await send(alert);
  assert.equal(inbox.length, 3);
  assert.equal(inbox.at(-1).text, next.reply);
  assert.equal(inbox.at(-1).to.address, "new@example.com");
  const studia = require("../app/api/studia/route.ts");
  const { flushReminders } = require("../app/reminders.ts");
  process.env.OPENAI_API_KEY = "mock";
  let sendAt = null;
  global.fetch = async (url, options) => {
    const payload = JSON.parse(options.body);
    assert.equal(payload.tools[0].name, "send_email");
    return Response.json({
      status: "completed",
      output: [
        {
          type: "function_call",
          name: "send_email",
          arguments: JSON.stringify({
            subject: "Science revision",
            body: "<script> & chapter 2",
            sendAt,
          }),
        },
      ],
    });
  };
  async function ask() {
    const form = new FormData();
    form.set("message", "Please remind me to revise chapter two.");
    form.set("context", "{}");
    return studia.POST(
      new Request("http://localhost/api/studia", {
        method: "POST",
        headers: {
          host: "localhost",
          origin: "http://localhost",
          "x-account": user.id,
        },
        body: form,
      }),
    );
  }
  assert.equal((await ask()).status, 200);
  assert.equal(inbox.length, 4);
  assert.match(inbox.at(-1).html, /&lt;script&gt; &amp; chapter 2/);
  assert.ok(inbox.every((m) => m.html.includes("#344f43") && m.text));
  sendAt = "2099-01-01T10:00";
  assert.equal((await ask()).status, 200);
  await flushReminders();
  assert.equal(inbox.length, 4);
  db().exec("UPDATE reminders SET due=0");
  await Promise.all([flushReminders(), flushReminders()]);
  assert.equal(inbox.length, 5);
  const email = "new@example.com";
  const reset = (code, password = "replacement-password", address = email) =>
    account.POST(request({ action: "reset", email: address, password, code }));
  assert.equal(
    (await reset(undefined, undefined, "unknown@example.com")).status,
    200,
  );
  assert.equal(inbox.length, 5);
  assert.equal((await reset()).status, 200);
  assert.equal(inbox.length, 6);
  for (const [index, mail] of inbox.entries()) {
    const studia = index >= 2 && index <= 4;
    assert.equal(mail.html.includes("Enviado por Studia"), studia);
    assert.equal(mail.html.includes("✈"), false);
    const mime = (await preview.sendMail(mail)).message.toString();
    assert.match(mime, /Content-ID: <studypilot@studypilot.local>/i);
    assert.equal(/Content-ID: <studia@studypilot.local>/i.test(mime), studia);
    assert.equal(mail.attachments.length, studia ? 2 : 1);
    for (const image of mail.attachments)
      assert.ok(mail.html.includes("cid:" + image.cid));
  }
  const pin = code();
  assert.equal((await reset(pin, "short")).status, 400);
  assert.equal(
    (await reset(pin === "000000" ? "111111" : "000000")).status,
    400,
  );
  assert.equal((await reset(pin)).status, 200);
  assert.equal((await account.GET()).status, 401);
  assert.equal((await reset(pin)).status, 400);
  const login = (password) =>
    account.POST(request({ action: "login", username: email, password }));
  assert.equal((await login(registration.password)).status, 401);
  assert.equal((await login("replacement-password")).status, 200);
  console.log("Mail integration tests passed");
}
test().finally(() => {
  db().close();
  process.chdir(original);
  fs.rmSync(temp, { recursive: true });
});
