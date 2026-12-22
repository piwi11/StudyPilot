import {
  ArrowRight,
  CalendarDays,
  Coffee,
  House,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { session } from "./server";
import s from "./landing.module.css";

export default async function Landing() {
  const { owner } = await session();
  const Icon = owner ? House : UserRound;
  return (
    <div className={s.page}>
      <div className={s.bar}>
        <a className={s.brand} href="/">
          <Send /> StudyPilot
        </a>
        <div className={s.links} role="navigation">
          <a href="#guia">Cómo funciona</a>
          <a href="#privacidad">Privacidad</a>
          <a href="#planes">Planes</a>
        </div>
        <a href="/home" className={s.action}>
          <Icon />
          {owner ? "Home" : "Iniciar sesión"}
        </a>
      </div>
      <div className={s.hero}>
        <div>
          <div className={s.motto}>Study smarter, stress less.</div>
          <h1>
            Organiza tu
            <br />
            <em>tiempo de estudio.</em>
          </h1>
          <p>
            Reúne exámenes y entregas en un calendario, reparte los repasos a lo
            largo de la semana y deja espacio para tu tiempo libre.
          </p>
          <a className={s.action} href="/home">
            {owner ? "Ver mi calendario" : "Empezar gratis"}
            <ArrowRight />
          </a>
        </div>
        <div className={s.photo}>
          <img
            src="/estudio.webp"
            alt="Estudiante tomando apuntes junto a su portátil"
          />
          <div className={s.note}>
            Esta tarde
            <div>
              16:00 <span>Repasar biología</span>
            </div>
            <div>
              17:00 <span>Tiempo libre</span>
            </div>
          </div>
        </div>
      </div>
      <div id="guia" className={s.guide}>
        <h2>Cómo funciona StudyPilot</h2>
        <div className={s.steps}>
          <div>
            <CalendarDays />
            <h3>1. Anota las fechas clave</h3>
            <p>
              ¿Tienes examen de Biología el viernes? Añádelo al calendario junto
              a los deberes, las entregas y las extraescolares.
            </p>
          </div>
          <div>
            <Coffee />
            <h3>2. Reserva tu tiempo libre</h3>
            <p>
              Si el martes quieres desconectar a partir de las cinco, marca esa
              franja como tiempo libre. StudyPilot te avisará si algo coincide.
            </p>
          </div>
          <div>
            <Sparkles />
            <h3>3. Reparte los repasos</h3>
            <p>
              Añade sesiones de estudio o pídeselo a Studia por voz o por
              escrito. Prueba con «Organízame tres repasos de Biología antes del
              viernes».
            </p>
          </div>
        </div>
      </div>
      <div className={s.info} id="privacidad">
        <div>
          <h2>
            <ShieldCheck /> Privacidad
          </h2>
          <p>
            Tu perfil, calendario, conversaciones y recuerdos de Studia se
            guardan en el servidor de StudyPilot. Puedes borrar tu perfil y esos
            datos desde «Mi cuenta».
          </p>
          <details>
            <summary>¿Qué información recibe OpenAI?</summary>
            <p>
              Cuando envías un mensaje a Studia, OpenAI recibe el texto, la
              fecha y hora, tu calendario, asignaturas, preferencias de
              planificación, conversaciones recientes y, si los indicaste, edad
              y curso. Tu biografía queda fuera.
            </p>
            <p>
              Si confirmas una grabación, se envía a OpenAI para transcribirla.
              Puedes revisar el texto antes de enviarlo al chat.
            </p>
          </details>
        </div>
        <div id="planes" className={s.plan}>
          <h2>Planes</h2>
          <h3>Gratis</h3>
          <p>
            Hoy puedes organizar tu calendario, reservar tiempo libre y usar el
            temporizador de estudio sin suscripción.
          </p>
          <a href="/home">
            {owner ? "Ir a Home" : "Empezar gratis"} <ArrowRight />
          </a>
        </div>
      </div>
    </div>
  );
}
