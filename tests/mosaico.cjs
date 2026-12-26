const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  ts = require("typescript");
const root = process.cwd();
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "mosaico-"));
process.chdir(dir);
Object.assign(process.env, {
  SMTP_HOST: "test",
  SMTP_USER: "test",
  SMTP_PASS: "test",
  OPENAI_API_KEY: "test",
  MOSAICO_ENABLED: "1",
});
let pin;
require("nodemailer").createTransport = () => ({
  sendMail: async (m) => {
    pin = m.text.match(/\d{6}/)[0];
  },
});
require.extensions[".ts"] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
const { POST } = require("../app/api/mosaico/route.ts");
const sql = require("../app/server.ts").db();
const email = "student@example.org";
let token = "";
const call = (action, data = {}) => {
  const voice = action === "voice";
  const body = voice ? Buffer.alloc(5000) : JSON.stringify(data);
  return POST(
    new Request("http://localhost/api/mosaico?action=" + action, {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "content-length": String(body.length),
        "content-type": voice ? "audio/wav" : "application/json",
      },
      body,
    }),
  );
};
async function test() {
  sql
    .prepare("INSERT INTO users(id,email,verified) VALUES(?,?,1)")
    .run(crypto.randomUUID(), email);
  assert.equal((await call("calendar")).status, 401);
  await call("login", { email });
  assert.ok(pin);
  token = (await (await call("login", { email, code: pin })).json()).token;
  assert.equal(token.length, 64);
  assert.equal((await call("login", { email, code: pin })).status, 400);
  const date = "2027-03-10";
  const event = {
    title: "Inglés",
    date,
    time: "09:00",
    kind: 0,
    notes: "",
    done: false,
    id: "",
  };
  global.fetch = async (url) =>
    Response.json(
      url.endsWith("transcriptions")
        ? { text: "Añade el examen" }
        : {
            status: "completed",
            output: [
              {
                type: "message",
                content: [
                  {
                    text: JSON.stringify({
                      reply: "¿Confirmas?",
                      actions: [{ operation: "create", event }],
                    }),
                  },
                ],
              },
            ],
          },
    );
  const calendar = async () => (await call("calendar", { date })).json();
  const proposal = await (await call("voice")).json();
  assert.ok(proposal.id, JSON.stringify(proposal));
  assert.deepEqual((await calendar()).events, []);
  assert.equal((await call("confirm", proposal)).status, 200);
  assert.equal((await call("confirm", proposal)).status, 409);
  const month = await calendar();
  assert.equal(month.first, 0);
  assert.equal(month.days[9], 1);
  assert.equal(month.events[0].title, "Examen de Inglés");
  assert.equal((await call("logout")).status, 200);
  assert.equal((await call("calendar")).status, 401);
  console.log("Mosaico integration passed");
}
test().finally(() => {
  sql.close();
  process.chdir(root);
  fs.rmSync(dir, { recursive: true });
});
