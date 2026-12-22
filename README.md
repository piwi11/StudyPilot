# StudyPilot

**Study smarter, stress less.**

StudyPilot is a Spanish-language web app for planning study time. See deadlines and study sessions on one calendar, check off today's tasks, and reserve free time. **Studia**, the built-in assistant, can turn a typed or dictated request into several calendar changes at once.

The responsive layout adapts the menu, calendar and chat to phones, tablets and desktops.

**Status** · Working local prototype. The planner runs without an OpenAI API key. Studia chat and dictation require one.

## Run locally

Use Node.js 24 and npm. Run `npm ci` at the repository root.

### Configure email and Studia

Create a single file named `.env.local` beside `package.json`. Copy the example below and replace the placeholders. Git ignores both `.env.local` and `.env`. Keep credentials in `.env.local` only.

```dotenv
OPENAI_API_KEY=your_openai_api_key
SMTP_HOST=smtp.example.com
SMTP_PORT=465
SMTP_USER=studia@example.com
SMTP_PASS="your_smtp_password"
SMTP_FROM="StudyPilot <studia@example.com>"
```

| Variable | What to enter |
| --- | --- |
| `OPENAI_API_KEY` | Server-side OpenAI project key for chat, dictation and personalized email requests. All local accounts share this key and usage is billed to its project. |
| `SMTP_HOST` | Your provider's outgoing mail hostname, without a URL scheme or port. |
| `SMTP_PORT` | Use `465` for implicit TLS or `587` for STARTTLS, according to your provider. The default is `587`. |
| `SMTP_USER` | SMTP login, usually the full mailbox address. |
| `SMTP_PASS` | SMTP password or provider-issued app password. Escape any literal dollar sign as `\# StudyPilot

**Study smarter, stress less.**

StudyPilot is a Spanish-language web app for planning study time. See deadlines and study sessions on one calendar, check off today's tasks, and reserve free time. **Studia**, the built-in assistant, can turn a typed or dictated request into several calendar changes at once.

The responsive layout adapts the menu, calendar and chat to phones, tablets and desktops.

**Status** · Working local prototype. The planner runs without an OpenAI API key. Studia chat and dictation require one.

## Run locally

. |
| `SMTP_FROM` | Optional display name and authorized sender address. Defaults to `SMTP_USER`. |

SMTP is required for registration, email verification, password recovery and email reminders. Existing users can sign in without SMTP. Verification codes expire after ten minutes or five incorrect guesses. Wait one minute before requesting a replacement. Existing users can verify their address in **Mi cuenta**.

### Start the server

Run the following command and restart the server whenever you edit `.env.local`.

```sh
npm run dev -- --hostname 127.0.0.1
```

Open [StudyPilot](http://127.0.0.1:3000), select **Crear una cuenta**, and register with a username, email and password of at least 10 characters. You can sign in with either your username or your email.

To run the production build locally, stop the development server and run these commands.

```sh
npm run build
npm start -- --hostname 127.0.0.1
```

Keep the server on loopback. This version uses local storage on the server and checks for local origins on write requests.

## Plan your first week

1. **Mi cuenta** — Add your course and subjects. Each subject has a full name, a short label and a teaching language. For example, you can study *Biologia eta Geologia* in Basque, display it as *Bio*, and keep the interface in Spanish.
2. **Inicio** — Select a date and choose **Nuevo evento**. Color-coded underlines distinguish exams, assignments, homework, study sessions, extracurricular activities and free time. Switch between week and month views to review your schedule.
3. **Studia** — Tell the assistant when you prefer to work or how long you like to focus. Review saved planning preferences in **Ajustes → Ver recuerdos**.
4. **Ajustes** — Choose which widgets appear on Home, select chat and dictation models, and optionally enable proactive reminders.

New accounts start empty. Data from the earlier browser-only prototype is not automatically imported.

### Daily planning and time off

The daily plan shows activities in time order. Completing a revision session leaves the exam on your calendar. Extracurricular activities and free time appear in the plan without counting toward task progress. The Pomodoro timer supports sessions from 1 to 180 minutes.

Choose **Tiempo libre** to reserve a day, an inclusive date range, or the same hours on several days. No reason is required. StudyPilot asks for confirmation if a new or rescheduled event starts inside protected time. A block from 16:00 to 18:00 permits an event starting at 18:00. The check uses start times and does not detect an earlier activity running into a block.

## Working with Studia

The **Studia** tab and Home widget share one conversation. The widget shows the latest reply and lets you send messages without leaving the calendar. Try this request in the Spanish interface.

> Apunta para mañana un examen de Inglés a las 9, un repaso de Bio a las 16 y piano como extraescolar a las 18.

Studia can create, edit and delete several events in one request. **Deshacer último cambio** restores the whole batch until the next calendar change, chat reset or page reload. Clearing the conversation removes its history from your account and keeps your calendar intact.

**Dictation** shows a live waveform and elapsed time. Cancel to discard the recording or confirm to send it for transcription. Review the editable draft before sending it to Studia. Recording has no one-minute cutoff. Requests are limited to 25 MB and messages to 8,000 characters.

### Replies and memory

The chat and Home widget render Markdown as Studia types, including headings, bold text, lists and tables. Both areas remain scrollable by keyboard, mouse or touch with the scrollbars hidden.

Studia focuses on time management. Try asking it to remember a routine such as “Prefiero estudiar en bloques de 30 minutos por la tarde”. It reads your planning preferences on each turn and can update them in the same response. Ask Studia to correct or forget a preference, or open **Ajustes → Ver recuerdos** to review, edit or download your Markdown file. The editor allows up to 3,000 characters.

The full conversation remains visible in the app. Each request includes up to three prior exchanges, limited to the last 600 characters of each message and 900 of each reply. Clearing the chat preserves your preferences. Deleting a preference leaves the original messages in the chat.

### Model choices

| Feature | Default | Other options |
| --- | --- | --- |
| Chat and calendar actions | GPT-6 Luna | GPT-6.1 Terra, GPT-6.2 Sol, GPT-6.3 Astra |
| Dictation | GPT-Transcribe | — |

Model preferences are saved per account. The server falls back to the default when a saved option leaves the [model list](app/models.ts).

### When Studia suggests something

Home greetings rotate when you enter Home and every 15 minutes. Proactive messages are **off by default**. When enabled, local rules look for conflicting events, approaching deadlines, exams without planned revision and exams shortly after a break.

These checks run while the page is visible between 08:00 and 21:00 local time. They respect protected time, suppress repeated suggestions and run locally. When proactive messages are enabled, Studia also emails each new reminder to the verified account address. Studia uses the Responses API send_email tool for personalized requests and reminders. Only the authenticated account's verified address can receive them. The local server checks scheduled messages every 15 seconds using its own time zone and retries failed scheduled sends twice at five-minute intervals. Keep the server running for timely delivery. All messages include HTML and plain text. Run `node tests/mail.cjs` to test with a mock mailbox. Immediate delivery failures appear in chat. Proactive checks require the page to be visible. Scheduled emails can run with the browser closed.

## Data and privacy

| Data | Where it goes |
| --- | --- |
| Accounts, academic profiles, events, chat history and widget settings | SQLite on the local server under `.studypilot/data/` |
| Pomodoro duration, menu state and greeting rotation | Browser storage, keyed by account |
| Sent chat messages | OpenAI receives the message, local date and time, calendar, subjects, age and course if supplied, up to three recent exchanges and saved planning preferences |
| Confirmed recordings | OpenAI receives the audio for transcription. The transcript stays in the draft until you send it. |

Each account has a separate file at `.studypilot/data/<account-id>/recuerdos.md`. The server migrates existing planning notes from SQLite on first access. The Contexto tab and event attachments have been removed. Previously uploaded materials remain in the local database until account deletion. Studia can no longer access them.

**Mi cuenta** lets you edit your username, email, age, course and a private bio of up to 240 characters. The bio stays out of Studia requests. Changing either sign-in identifier preserves your account data. Confirming **Borrar perfil** deletes the account, its calendar, conversation, planning notes and legacy materials, and revokes all its sessions.

Use the forgot-password link on the sign-in screen to request a single-use code at the verified address. The same expiry and attempt limits apply as for registration. A successful reset signs out all sessions and requires a fresh login.

Passwords are hashed with salted scrypt. Sessions use HTTP-only cookies and expire after seven days. Use one editing tab per account. The server rejects conflicting planner saves.

## Development

StudyPilot uses Next.js, React, TypeScript, CSS and Node's built-in SQLite module.

| Area | Source |
| --- | --- |
| Dashboard, calendar and settings | [page.tsx](app/page.tsx), [planner.ts](app/planner.ts), [style.css](app/style.css) |
| Accounts and sessions | [Account.tsx](app/Account.tsx), [server.ts](app/server.ts), [account route](app/api/account/route.ts) |
| Chat, dictation and model requests | [Studia.tsx](app/Studia.tsx), [Studia route](app/api/studia/route.ts) |
| Calendar actions and proactive rules | [actions.ts](app/actions.ts), [signals.ts](app/signals.ts) |
| Markdown replies | [Markdown.tsx](app/Markdown.tsx) |
| Planning preferences | [Memory editor](app/memory.tsx), [storage](app/memory-store.ts), [memory route](app/api/memory/route.ts) |

Write code, comments, documentation and commit messages in English. Keep interface copy in Spanish. Use fictional examples and fixtures. Never commit credentials, local databases, private recordings or student records.

## Roadmap

The following features are planned or under consideration.

- **Academic results** — Record grades and grading scales by subject, review extracted report card data before saving it, and adapt revision suggestions to results and student feedback.
- **Planning** — Add recurring activities, travel time, weekly availability and a persistent history of calendar changes.
- **Personalization** — Explore more interface languages, dashboard layouts and additional SP tools.
