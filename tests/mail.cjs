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
  const alert = { type: "signal", signal: "one", reply: "Reminder" };
  const send = (data) => mail.POST(request(data, user.id));
  assert.equal((await send(alert)).status, 200);
  await send(alert);
  assert.equal(inbox.length, 3);
  assert.equal(inbox.at(-1).to.address, "new@example.com");
  const date = "2026-01-02";
  assert.equal(
    (
      await send({
        type: "today",
        date,
        items: [
          { date, time: "10:00", kind: 1, title: "Project" },
          { date: "2026-01-03", title: "Tomorrow" },
        ],
      })
    ).status,
    200,
  );
  assert.match(inbox.at(-1).text, /Project/);
  assert.doesNotMatch(inbox.at(-1).text, /Tomorrow/);
  const { mailRequest } = require("../app/mail-request.ts");
  assert.equal(
    mailRequest(
      "Envíame un correo con lo que tengo para el siguiente examen y los días de estudio",
    ),
    "exam",
  );
  assert.equal(mailRequest("Mándame por correo mi próximo examen"), "exam");
  assert.equal(mailRequest("Envíame al correo lo que tengo para hoy"), "today");
  assert.equal(
    mailRequest("No me mandes por correo mi próximo examen"),
    undefined,
  );
  assert.ok(
    inbox.every((message) => message.html.includes("<html") && message.text),
  );
  assert.ok(inbox[0].html.includes(inbox[0].text.match(/\d{6}/)[0]));
  const query = { type: "exam", date, time: "09:00", subjects: [], items: [] };
  assert.equal((await send(query)).status, 400);
  const entry = {
    date,
    time: "10:00",
    kind: 3,
    title: "Revision",
    subjectId: "a",
  };
  query.items = [
    {
      ...entry,
      time: "14:00",
      kind: 0,
      title: "Science",
      notes: "<script> & chapter 2",
    },
    entry,
    { ...entry, subjectId: "b", title: "Unrelated" },
    { ...entry, time: "15:00", title: "Late" },
  ];
  assert.equal((await send(query)).status, 200);
  const report = inbox.at(-1);
  assert.match(report.html, /&lt;script&gt; &amp; chapter 2/);
  assert.match(report.text, /Revision/);
  assert.doesNotMatch(report.html, /Unrelated|Late|<script>/);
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
