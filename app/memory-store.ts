import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { dataDir, db } from "./server";

function location(owner: string) {
  if (!/^[a-f0-9-]{36}$/i.test(owner)) throw Error("Invalid account");
  return path.join(dataDir, owner, "recuerdos.md");
}
function write(owner: string, text: string) {
  const file = location(owner);
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + "." + crypto.randomUUID() + ".tmp";
  writeFileSync(temp, text, { mode: 0o600 });
  try {
    renameSync(temp, file);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
}
export function readMemory(owner: string) {
  const file = location(owner);
  const user = db()
    .prepare(
      "SELECT json_extract(state,'$.notes') AS notes FROM users WHERE id=?",
    )
    .get(owner);
  if (!user) throw Error("Missing account");
  if (!existsSync(file)) {
    const old: { text: string }[] = JSON.parse(String(user.notes || "[]"));
    write(owner, old.map((n) => "- " + n.text).join("\n"));
  }
  if (user.notes)
    db()
      .prepare("UPDATE users SET state=json_remove(state,'$.notes') WHERE id=?")
      .run(owner);
  return readFileSync(file, "utf8");
}
export function replaceMemory(owner: string, previous: string, next: string) {
  if (
    typeof next !== "string" ||
    next.length > 3000 ||
    readMemory(owner) !== previous
  )
    return false;
  write(owner, next.trim());
  return true;
}
export function deleteMemory(owner: string) {
  const file = location(owner);
  if (existsSync(file)) unlinkSync(file);
}
