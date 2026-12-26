"use client";
import { recordId } from "./recordId.js";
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
import { migrateProfile } from "./copilot";
import type { Entry } from "./planner";
export type Subject = {
  id: string;
  name: string;
  short: string;
  language: string;
};
export type Turn = {
  usedAnalytics?: boolean;
  message: string;
  reply: string;
  signal?: string;
  sentAt?: number;
};
export type State = {
  studiaAnalytics?: boolean;
  dismissedGradeEvents?: string[];
  grades?: import("./Analytics").Grade[];
  academic?: import("./copilot").AcademicProfile;
  noticeHours?: number;
  chatModel: string;
  voiceModel: string;
  items: Entry[];
  hidden: string[];
  widgetOrder: string[];
  subjects: Subject[];
  history: Turn[];
  proactive: boolean;
  course?: string;
  age?: string;
  bio?: string;
  preferences?: string;
  adaptive?: boolean;
};
export type User = {
  id: string;
  username: string;
  email: string;
  verified: number;
  state: Partial<State>;
  version: number;
};
function Verification({ email }: { email: string }) {
  return (
    <div>
      <p role="status">Enviamos un código a {email}. Caduca en 10 minutos.</p>
      <label>
        Código de verificación
        <input
          name="code"
          required
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="one-time-code"
        />
      </label>
    </div>
  );
}
function PasswordReset({ back }: { back: (message: string) => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  return (
    <>
      <h2>Recuperar contraseña</h2>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const resend =
            (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
              "name",
            ) === "resend";
          const address = String(form.get("email"));
          if (
            email &&
            !resend &&
            form.get("password") !== form.get("confirm")
          ) {
            setNotice("Las contraseñas no coinciden.");
            return;
          }
          setBusy(true);
          setNotice("");
          try {
            const response = await fetch("/api/account", {
              method: "POST",
              body: JSON.stringify({
                action: "reset",
                email: address,
                ...(email && !resend
                  ? { code: form.get("code"), password: form.get("password") }
                  : {}),
              }),
            });
            const result = await response.json();
            if (!response.ok) {
              setNotice(result.error);
              return;
            }
            if (result.verification) {
              setEmail(address);
              setNotice(
                "Si el correo está verificado, recibirás un código válido durante 10 minutos. Espera un minuto antes de pedir otro.",
              );
            } else
              back(
                "Contraseña actualizada. Inicia sesión con tu nueva contraseña.",
              );
          } catch {
            setNotice("No se pudo conectar al servidor.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Correo electrónico
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            readOnly={busy}
            onChange={() => {
              setEmail("");
              setNotice("");
            }}
          />
        </label>
        {email && (
          <>
            <label>
              Código de verificación
              <input
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
              />
            </label>
            <label>
              Nueva contraseña
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={10}
                maxLength={256}
                placeholder="Mínimo 10 caracteres"
                required
              />
            </label>
            <label>
              Repite la contraseña
              <input
                type="password"
                name="confirm"
                autoComplete="new-password"
                minLength={10}
                maxLength={256}
                required
              />
            </label>
          </>
        )}
        {notice && <p role="status">{notice}</p>}
        <button className="primary" disabled={busy}>
          {busy
            ? "Un momento…"
            : email
              ? "Cambiar contraseña"
              : "Enviar código"}
        </button>
        {email && (
          <button name="resend" formNoValidate disabled={busy}>
            Reenviar código
          </button>
        )}
      </form>
      <button disabled={busy} onClick={() => back("")}>
        Volver al inicio de sesión
      </button>
    </>
  );
}
export function Access({
  children,
}: {
  children: (user: User) => React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>();
  const [challenge, setChallenge] = useState("");
  const [reset, setReset] = useState(false);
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
    if (typeof BroadcastChannel === "undefined") return;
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
        {reset ? (
          <PasswordReset
            back={(message) => {
              setReset(false);
              setError(message);
            }}
          />
        ) : (
          <>
            <h2>{register ? "Crear cuenta" : "Iniciar sesión"}</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                const data = Object.fromEntries(new FormData(e.currentTarget));
                if (
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "name",
                  ) === "resend"
                )
                  delete data.code;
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
                  if ((await r.json()).verification) {
                    setChallenge(String(data.email));
                    setError(challenge ? "Código reenviado." : "");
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
                {register
                  ? "Nombre de usuario"
                  : "Usuario o correo electrónico"}
                <input
                  name="username"
                  onChange={() => setChallenge("")}
                  required
                  autoComplete="username"
                  maxLength={register ? 40 : 254}
                />
              </label>
              {register && (
                <label>
                  Correo electrónico
                  <input
                    onChange={() => setChallenge("")}
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                  />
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
              {challenge && <Verification email={challenge} />}
              {error && <p role="alert">{error}</p>}
              <button disabled={busy} className="primary">
                {challenge
                  ? "Verificar y crear cuenta"
                  : register
                    ? "Crear cuenta"
                    : "Entrar"}
              </button>
              {challenge && (
                <button name="resend" formNoValidate disabled={busy}>
                  Reenviar código
                </button>
              )}
            </form>
            {!register && (
              <button disabled={busy} onClick={() => setReset(true)}>
                ¿Has olvidado tu contraseña?
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => {
                setChallenge("");
                setRegister(!register);
                setError("");
              }}
            >
              {register ? "Ya tengo cuenta" : "Crear una cuenta"}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
function refreshAccounts() {
  if (typeof BroadcastChannel !== "undefined")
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
  const [challenge, setChallenge] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [preferences, setPreferences] = useState(() => {
    const old = migrateProfile(user.state.academic);
    if (user.state.preferences !== undefined) return user.state.preferences;
    const names = subjects
      .filter((s) => old?.priorities?.includes(s.id))
      .map((s) => s.name);
    return [
      names.length ? "Prioridades: " + names.join(", ") : "",
      old?.goal,
      old?.difficulty,
      old?.preference,
    ]
      .filter(Boolean)
      .join("\n");
  });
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
                if (
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "name",
                  ) === "resend"
                )
                  delete fields.code;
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
                  if (data.verification) {
                    setNotice(challenge ? "Código reenviado." : "");
                    setChallenge(String(fields.email));
                    return;
                  }
                  setChallenge("");
                  const { username, email, preferences, course, age } = data;
                  profile({
                    ...user,
                    verified: 1,
                    username,
                    email,
                    state: {
                      ...user.state,
                      age,
                      course,
                      preferences,
                      academic: undefined,
                    },
                  });
                  setPreferences(preferences);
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
                    onChange={() => setChallenge("")}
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
                  Preferencias <small>{preferences.length}/1200</small>
                  <textarea
                    name="preferences"
                    value={preferences}
                    onChange={(e) => setPreferences(e.target.value)}
                    maxLength={1200}
                    rows={5}
                    placeholder="Por ejemplo, quiero mejorar en Física y Matemáticas. Me cuesta organizar los trabajos largos y prefiero estudiar por la tarde con descansos cortos."
                  />
                  <small>
                    Studia usará tus preferencias al conversar contigo y las
                    enviará a OpenAI con tus mensajes.
                  </small>
                </label>
                {user.state.bio && (
                  <details>
                    <summary>Texto anterior de «Sobre mí»</summary>
                    <p>{user.state.bio}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setPreferences(
                          [preferences, user.state.bio]
                            .filter(Boolean)
                            .join("\n"),
                        );
                        setDirty(true);
                      }}
                      disabled={
                        preferences.includes(user.state.bio) ||
                        preferences.length + user.state.bio.length + 1 > 1200
                      }
                    >
                      Añadir a mis preferencias
                    </button>
                  </details>
                )}
                {challenge && <Verification email={challenge} />}
                <button
                  className="primary"
                  disabled={
                    (!dirty && !!user.verified && !challenge) || pending
                  }
                >
                  {pending
                    ? "Guardando…"
                    : challenge
                      ? "Verificar y guardar"
                      : !user.verified
                        ? "Verificar correo"
                        : "Guardar cambios"}
                </button>
                {challenge && (
                  <button name="resend" formNoValidate>
                    Reenviar código
                  </button>
                )}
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
                id: editing?.id || recordId(),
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
          <p>Se borrarán tus eventos, asignaturas, conversaciones y apuntes.</p>
          <button
            onClick={async () => {
              if (
                !confirm(
                  "¿Borrar definitivamente el perfil de " +
                    user.username +
                    "? Se eliminarán las asignaturas, los eventos, el historial de Studia y los apuntes y los archivos anteriores. No se puede deshacer.",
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
