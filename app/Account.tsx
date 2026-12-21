"use client";
import { useEffect, useRef, useState } from "react";
import {
  Send,
  LogOut,
  UserRound,
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import type { Entry } from "./planner";
export type Subject = {
  id: string;
  name: string;
  short: string;
  language: string;
};
export type Turn = {
  message: string;
  reply: string;
  signal?: string;
  sentAt?: number;
};
export type State = {
  chatModel: string;
  voiceModel: string;
  items: Entry[];
  hidden: string[];
  subjects: Subject[];
  history: Turn[];
  proactive: boolean;
  course?: string;
  age?: string;
  bio?: string;
};
export type User = {
  id: string;
  username: string;
  email: string;
  state: Partial<State>;
  version: number;
};
export function Access({
  children,
}: {
  children: (user: User) => React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>();
  const [register, setRegister] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch("/api/account", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401) setUser(null);
        else if (r.ok) setUser(await r.json());
        else throw Error();
      })
      .catch(() => {
        setUser(null);
        setError("No se pudo conectar al servidor.");
      });
    const channel = new BroadcastChannel("sp-account");
    channel.onmessage = () => location.reload();
    return () => channel.close();
  }, []);
  if (user === undefined) return <div className="access">StudyPilot…</div>;
  if (user) return children(user);
  return (
    <div className="access">
      <section>
        <b>
          <Send /> StudyPilot
        </b>
        <h2>{register ? "Crear cuenta" : "Iniciar sesión"}</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const data = Object.fromEntries(new FormData(e.currentTarget));
            try {
              const r = await fetch("/api/account", {
                method: "POST",
                body: JSON.stringify({
                  ...data,
                  action: register ? "register" : "login",
                }),
              });
              if (!r.ok) {
                setError((await r.json()).error);
                return;
              }
              refreshAccounts();
            } catch {
              setError("No se pudo conectar al servidor.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            {register ? "Nombre de usuario" : "Usuario o correo electrónico"}
            <input
              name="username"
              required
              autoComplete="username"
              maxLength={register ? 40 : 254}
            />
          </label>
          {register && (
            <label>
              Correo electrónico
              <input name="email" type="email" autoComplete="email" required />
            </label>
          )}
          <label>
            Contraseña
            <input
              name="password"
              type="password"
              required
              minLength={register ? 10 : 1}
              maxLength={256}
              placeholder={register ? "Mínimo 10 caracteres" : ""}
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="primary">
            {register ? "Crear cuenta" : "Entrar"}
          </button>
        </form>
        <button
          onClick={() => {
            setRegister(!register);
            setError("");
          }}
        >
          {register ? "Ya tengo cuenta" : "Crear una cuenta"}
        </button>
      </section>
    </div>
  );
}
function refreshAccounts() {
  new BroadcastChannel("sp-account").postMessage("refresh");
  location.reload();
}
export function useSave(user: User, state: State) {
  const queue = useRef(Promise.resolve()),
    version = useRef(user.version);
  const last = useRef(JSON.stringify(state)),
    failed = useRef(false);
  const [warning, setWarning] = useState("");
  useEffect(() => {
    const json = JSON.stringify(state);
    if (last.current === json) return;
    last.current = json;
    queue.current = queue.current
      .then(async () => {
        if (failed.current) return;
        const r = await fetch("/api/account", {
          method: "PUT",
          headers: { "x-account": user.id },
          body: JSON.stringify({ version: version.current, state }),
        });
        if (!r.ok) throw Error();
        version.current++;
      })
      .catch(() => {
        failed.current = true;
        setWarning(
          "No se guardaron los últimos cambios. Comprueba tu conexión o si tienes otra sesión abierta y recarga.",
        );
      });
  }, [state, user]);
  async function logout() {
    await queue.current;
    if (
      failed.current &&
      !confirm("Hay cambios sin guardar. ¿Cerrar sesión igualmente?")
    )
      return;
    try {
      const r = await fetch("/api/account", {
        method: "POST",
        body: JSON.stringify({ action: "logout" }),
      });
      if (!r.ok) throw Error();
      refreshAccounts();
    } catch {
      setWarning("No se pudo cerrar sesión. Vuelve a intentarlo.");
    }
  }
  return { warning, logout };
}

export function Profile({
  user,
  subjects,
  change,
  profile,
  logout,
}: {
  user: User;
  subjects: Subject[];
  change: (s: Subject[]) => void;
  profile: (u: User) => void;
  logout: () => void;
}) {
  const [editing, setEditing] = useState<Subject>();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [bio, setBio] = useState(user.state.bio || "");
  const [dirty, setDirty] = useState(false);
  function edit(s?: Subject) {
    setEditing(s);
    dialog.current?.showModal();
  }
  return (
    <main className="library profile">
      <div className="account-wrap">
        <header>
          <h1>Mi cuenta</h1>
          <button onClick={logout}>
            <LogOut />
            Cerrar sesión
          </button>
        </header>
        <section className="identity">
          <div className="avatar">
            {user.username.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h2>{user.username}</h2>
            <p>
              {[
                user.state.course,
                subjects.length === 1
                  ? "1 asignatura"
                  : subjects.length + " asignaturas",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </section>
        <div className="account-grid">
          <section>
            <h2>
              <UserRound />
              Mi perfil
            </h2>
            <form
              onChange={() => {
                setNotice("");
                setDirty(true);
              }}
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const fields = Object.fromEntries(new FormData(form));
                setPending(true);
                try {
                  const r = await fetch("/api/account", {
                    method: "PATCH",
                    headers: {
                      "x-account": user.id,
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                      ...fields,
                      previousUsername: user.username,
                      previousEmail: user.email,
                    }),
                  });
                  const data = await r.json();
                  if (!r.ok) {
                    setNotice(data.error);
                    return;
                  }
                  const { username, email, bio, course, age } = data;
                  profile({
                    ...user,
                    username,
                    email,
                    state: { ...user.state, age, course, bio },
                  });
                  setBio(bio);
                  setDirty(false);
                  setNotice("Cambios guardados");
                } catch {
                  setNotice("No se pudo guardar. Vuelve a intentarlo.");
                } finally {
                  setPending(false);
                }
              }}
            >
              <fieldset
                disabled={pending}
                key={user.username + ":" + user.email}
              >
                <label>
                  Nombre de usuario
                  <input
                    required
                    name="username"
                    minLength={2}
                    maxLength={40}
                    autoComplete="username"
                    defaultValue={user.username}
                  />
                </label>
                <label>
                  Correo electrónico
                  <input
                    required
                    name="email"
                    type="email"
                    maxLength={254}
                    autoComplete="email"
                    defaultValue={user.email}
                  />
                </label>
                <div className="study-fields">
                  <label>
                    Edad
                    <input
                      type="number"
                      min="1"
                      max="120"
                      name="age"
                      defaultValue={user.state.age}
                    />
                  </label>
                  <label>
                    Curso o estudios
                    <input
                      name="course"
                      maxLength={80}
                      defaultValue={user.state.course}
                      placeholder="Ej. 4.º ESO"
                    />
                  </label>
                </div>
                <label>
                  Sobre mí <small>{bio.length}/240</small>
                  <textarea
                    name="bio"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={240}
                    rows={3}
                    placeholder="Qué estudias, qué te interesa o qué te gustaría conseguir…"
                  />
                </label>
                <button className="primary" disabled={!dirty || pending}>
                  {pending ? "Guardando…" : "Guardar cambios"}
                </button>
              </fieldset>
              <p role="status">{notice}</p>
            </form>
          </section>
          <section>
            <div className="subjects-head">
              <h2>
                <BookOpen />
                Mis asignaturas
              </h2>
              <button onClick={() => edit()}>
                <Plus />
                Añadir
              </button>
            </div>
            {!subjects.length && (
              <p>
                Añade tu primera asignatura con su nombre corto y el idioma en
                que la estudias.
              </p>
            )}
            {subjects.map((s, i) => (
              <div className="subject-line" key={s.id}>
                <span className={"c" + (i % 6)}>{s.short}</span>
                <div>
                  {s.name}
                  <small>{s.language}</small>
                </div>
                <button title={"Editar " + s.name} onClick={() => edit(s)}>
                  <Pencil />
                </button>
                <button
                  title={"Eliminar " + s.name}
                  onClick={() => {
                    if (
                      confirm(
                        "¿Eliminar " + s.name + "? Sus eventos se conservarán.",
                      )
                    )
                      change(subjects.filter((x) => x.id !== s.id));
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </section>
        </div>
        <dialog ref={dialog}>
          <button
            aria-label="Cerrar"
            style={{ float: "right" }}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
          <h2>{editing ? "Editar asignatura" : "Nueva asignatura"}</h2>
          <form
            key={editing?.id || "new"}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const subject = {
                id: editing?.id || crypto.randomUUID(),
                name: String(f.get("name")).trim(),
                short: String(f.get("short")).trim(),
                language: String(f.get("language")).trim(),
              };
              if (!subject.name || !subject.short || !subject.language) return;
              change(
                editing
                  ? subjects.map((s) => (s.id === editing.id ? subject : s))
                  : [...subjects, subject],
              );
              e.currentTarget.reset();
              dialog.current?.close();
            }}
          >
            <label>
              Asignatura
              <input
                required
                name="name"
                maxLength={90}
                defaultValue={editing?.name}
              />
            </label>
            <label>
              Abreviatura
              <input
                required
                name="short"
                maxLength={16}
                defaultValue={editing?.short}
              />
            </label>
            <label>
              Idioma
              <input
                required
                name="language"
                maxLength={40}
                defaultValue={editing?.language || "Castellano"}
              />
            </label>
            <button className="primary">
              {editing ? "Guardar" : "Añadir"}
            </button>
          </form>
        </dialog>
        <details className="account-delete">
          <summary>Eliminar mi cuenta</summary>
          <p>
            Se borrarán tus eventos, asignaturas, conversaciones y materiales.
          </p>
          <button
            onClick={async () => {
              if (
                !confirm(
                  "¿Borrar definitivamente el perfil de " +
                    user.username +
                    "? Se eliminarán las asignaturas, los eventos, el historial de Studia y todos los archivos y notas de Contexto. No se puede deshacer.",
                )
              )
                return;
              try {
                const response = await fetch("/api/account", {
                  method: "DELETE",
                  headers: { "x-account": user.id },
                });
                if (!response.ok) throw Error();
                try {
                  for (const key of [
                    "focus-minutes",
                    "compact-menu",
                    "studia-phrase",
                  ])
                    localStorage.removeItem(user.id + "-" + key);
                } catch {}
                refreshAccounts();
              } catch {
                alert(
                  "No se pudo confirmar el borrado del perfil. Recarga la página.",
                );
              }
            }}
          >
            Borrar perfil
          </button>
        </details>
      </div>
    </main>
  );
}
