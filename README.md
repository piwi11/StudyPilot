# StudyPilot

**Study smarter, stress less.**

StudyPilot is a Spanish-language web app for planning study time and tracking grades. See deadlines and study sessions on one calendar, reserve free time and compare results in **Analytics**. **Studia**, the built-in assistant, can turn a typed or dictated request into several calendar changes at once.

The responsive layout adapts the menu, calendar and chat to phones, tablets and desktops.

**Status** · Working local prototype. The planner, Analytics and daily recommendations run without an OpenAI API key. Studia chat and dictation require one.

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
| `SMTP_PASS` | SMTP password or provider-issued app password. Escape any literal dollar sign as `\$`. |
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

Keep the production server on loopback. StudyPilot stores data on the server.

### Test on a phone or ESP-Mosaico

For phone access, run `npm run dev` and open `http://<computer-wifi-ip>:3000/home` on the same Wi-Fi network. Next.js may display a VPN address instead. Development mode accepts the computer's private IPv4 addresses and checks that browser writes come from the same host and port.

For [StudyPilot-Mosaico](https://github.com/piwi11/StudyPilot-Mosaico), run `npm run dev:mosaico` instead. This enables `/api/mosaico` with `MOSAICO_ENABLED=1`. Enter the printed server URL on the device without `/home`. To select an interface, use `npm run dev:mosaico -- 192.168.1.20` with your computer's address. The server listens on all interfaces. Use a trusted network and a test account because HTTP carries credentials and audio without encryption.

Sign in with a verified account email and the six-digit code sent via SMTP. Device sessions last 30 days. Swipe between the calendar and Studia, hold the microphone to record and release to send. Confirm proposed calendar changes within five minutes. Analytics remains read-only and follows the account sharing preference. Run `node tests/mosaico.cjs` to test with mock email and model responses.

## Plan your first week

1. **Mi cuenta** — Add your course and subjects. Each subject has a full name, a short label and a teaching language. For example, you can study *Biologia eta Geologia* in Basque, display it as *Bio*, and keep the interface in Spanish.
2. **Inicio** — Select a date and choose **Nuevo evento**. Color-coded underlines distinguish exams, assignments, homework, study sessions, extracurricular activities and free time. Switch between week and month views to review your schedule.
3. **Studia** — Tell the assistant when you prefer to work or how long you like to focus. Review saved planning preferences in **Ajustes → Ver recuerdos**.
4. **Ajustes** — Choose which widgets appear on Home, select chat and dictation models, and optionally enable proactive reminders.

New accounts start empty. Data from the earlier browser-only prototype is not automatically imported.

### Daily planning and time off

The daily plan shows activities in time order. Completing a revision session leaves the exam on your calendar. Extracurricular activities and free time appear in the plan without counting toward task progress. The Pomodoro timer supports sessions from 1 to 180 minutes.

Choose **Tiempo reservado** to protect a day, a date range or a weekly time slot. StudyPilot asks for confirmation when an event starts inside protected time or a study session overlaps it. A block from 16:00 to 18:00 permits an event starting at 18:00.

Open **¿Qué estudio ahora?** for a proposed study plan. Choose a time budget or a lighter session and review the plan before adding it. The Home widget column scrolls even when its scrollbar is hidden.

Under **Ajustes → Studia**, **Personalizar mi plan según mis hábitos de estudio** uses completed study sessions from the last 28 days. With at least three recorded durations, StudyPilot uses their median, limited to 10–90 minutes. It also gives slightly less priority to subjects studied in the last three days. Turning this off restores a 25-minute baseline and removes that adjustment.

## Track grades in Analytics

1. Choose a subject from your profile or type a new name. Select an assessment type or choose **Otro** for a custom label. Enter the date and score from 0 to 10. The description and percentage weight toward the final grade are optional.
2. Save the grade. The history lists the newest assessments first and lets you edit or delete individual results.
3. Filter by subject to see the simple average and highest score. Compare averages by subject, assessment type or school term in the bar chart. Terms run September–December, January–March and April–August. The scatter plot shows individual scores over time.

For a selected subject, the weighted average uses only positive weights and divides by their sum. For example, an 8 worth 25% and a 6 worth 50% give **6.67 across 75%** of the final grade. If the total exceeds 100%, Analytics asks you to review the weights.

### Import grades from a file

Open **Analytics → Importar notas** and select a file for one student. StudyPilot reads structured CSV, TSV and TXT tables up to 1 MB in the browser. Use columns such as `Subject,Type,Date,Score,Weight,Description` or their Spanish equivalents. Dates can use YYYY-MM-DD or day/month/year. A score of 18/20 or 90% becomes 9 out of 10.

For Excel, Word, OpenDocument Text (ODT), PDF, PNG, JPEG, WebP or unrecognized tables, **Leer con Studia** sends the selected file to OpenAI using the configured chat model. For OpenDocument spreadsheets (ODS), the local server extracts sheet names and cell values and sends only that text. Large or encrypted spreadsheets may need to be exported to CSV. This separate, on-demand action works even when ongoing Analytics sharing is off. Remove unnecessary personal information first. StudyPilot does not retain the original file or add it to chat history. File support depends on the selected model. Use files up to 25 MB and 100 grades per import.

Compare the preview with the original, edit individual fields or fill missing dates and assessment types in bulk. Possible duplicates start unchecked. Only selected rows are added when you confirm. Existing grades are preserved.

### Record a result from the calendar

Use **+ Nota** in the daily plan or choose a pending exam or assignment in Analytics. StudyPilot fills in the date, assessment type, title as the description and linked subject when available. Selecting an existing score opens it for editing.

The **Notas pendientes** Home widget lists exams and assignments once their scheduled time passes or you mark them complete. Use **×** to dismiss a reminder while keeping the event available for grading. Restore dismissed reminders or hide the entire widget under **Ajustes → Widgets de Inicio**.

StudyPilot checks grades entered directly in Analytics before showing reminders. Explicit calendar links take precedence. For manual entries it compares date, type and subject, using an exact title and description match to resolve ties or identify events without a subject. Ambiguous results stay pending.

### Use grades in Studia and daily planning

Enable **Usar Analytics en Studia y en mi plan diario** under **Ajustes → Studia**. This option is off by default and independent of session-based personalization. **Consultar a Studia** then opens the chat from Analytics. Ask about averages, progress across terms or which subjects to review before upcoming deadlines. Studia has read-only access to the grade summary.

The daily planner gives a modest priority boost to a profile subject when its latest two or three grades this school year average below 6 out of 10. A single result never triggers the boost. The plan explains the recommendation, respects reserved time and skips this adjustment in light mode.

## Working with Studia

The **Studia** tab and Home widget share one conversation. The widget shows the latest reply and lets you send messages without leaving the calendar. Try this request in the Spanish interface.

> Apunta para mañana un examen de Inglés a las 9, un repaso de Bio a las 16 y piano como extraescolar a las 18.

Studia can create, edit and delete several events in one request. **Deshacer último cambio** restores the whole batch until the next calendar change, chat reset or page reload. Clearing the conversation removes its history from your account and keeps your calendar intact.

**Dictation** shows a live waveform and elapsed time. Cancel to discard the recording or confirm to send it for transcription. Review the editable draft before sending it to Studia. Recording has no one-minute cutoff. Requests are limited to 25 MB and messages to 8,000 characters.

### Replies and memory

When the chat input is empty, three suggested questions combine recent conversation follow-ups with local suggestions based on the time, calendar and optional Analytics data. Select one to edit it before sending. Use the refresh button to see other ideas. Studia generates follow-ups alongside its reply, so cycling through suggestions needs no additional API request.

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
| Accounts, academic profiles, events, grades, dismissed grade reminders, chat history and settings | SQLite on the local server under `.studypilot/data/` |
| Pomodoro duration, menu state and greeting rotation | Browser storage, keyed by account |
| Sent chat messages | OpenAI receives the message, local date and time, calendar, subjects, age and course if supplied, up to three recent exchanges and saved planning preferences |
| Optional Analytics context | When enabled, each chat request also sends OpenAI grade counts, averages by subject, term and type, weight totals, review priorities and up to five recent results per subject with dates, types, scores and weights. Grade descriptions are excluded from this summary. |
| Confirmed recordings | OpenAI receives the audio for transcription. The transcript stays in the draft until you send it. |

Turning off the Analytics integration stops sending the grade summary and excludes exchanges marked as using Analytics from recent chat context. Those replies remain visible until you clear the conversation. Studia is instructed to keep grades out of saved planning memories.

Each account has a separate file at `.studypilot/data/<account-id>/recuerdos.md`. The server migrates existing planning notes from SQLite on first access. The Contexto tab and event attachments have been removed. Previously uploaded materials remain in the local database until account deletion. Studia can no longer access them.

**Mi cuenta** lets you edit your username, email, age, course and a private bio of up to 240 characters. The bio stays out of Studia requests. Changing either sign-in identifier preserves your account data. Confirming **Borrar perfil** deletes the account, its calendar, conversation, planning notes and legacy materials, and revokes all its sessions.

Use the forgot-password link on the sign-in screen to request a single-use code at the verified address. The same expiry and attempt limits apply as for registration. A successful reset signs out all sessions and requires a fresh login.

Passwords are hashed with salted scrypt. Sessions use HTTP-only cookies and expire after seven days. Use one editing tab per account. The server rejects conflicting planner saves.

## Development

StudyPilot uses Next.js, React, TypeScript, CSS and Node's built-in SQLite module.

Run `node --test tests/*.cjs` for the automated tests, `npx tsc --noEmit` for type checking and `npm run build` for a production build. The scheduled email worker loads only in the Node.js runtime.

| Area | Source |
| --- | --- |
| Dashboard, calendar and settings | [Dashboard.tsx](app/Dashboard.tsx), [planner.ts](app/planner.ts), [style.css](app/style.css) |
| Grades, charts and calendar matching | [Analytics.tsx](app/Analytics.tsx), [analytics.module.css](app/analytics.module.css), [gradeMatches.ts](app/gradeMatches.ts) |
| Grade summaries and daily planning | [gradeInsights.ts](app/gradeInsights.ts), [copilot.ts](app/copilot.ts), [DailyPlan.tsx](app/DailyPlan.tsx) |
| Suggested questions | [studiaSuggestions.ts](app/studiaSuggestions.ts) |
| Accounts and sessions | [Account.tsx](app/Account.tsx), [server.ts](app/server.ts), [account route](app/api/account/route.ts) |
| Chat, dictation and model requests | [Studia.tsx](app/Studia.tsx), [Studia route](app/api/studia/route.ts) |
| Calendar actions and proactive rules | [actions.ts](app/actions.ts), [signals.ts](app/signals.ts) |
| Markdown replies | [Markdown.tsx](app/Markdown.tsx) |
| Planning preferences | [Memory editor](app/memory.tsx), [storage](app/memory-store.ts), [memory route](app/api/memory/route.ts) |

Write code, comments, documentation and commit messages in English. Keep interface copy in Spanish. Use fictional examples and fixtures. Never commit credentials, local databases, private recordings or student records.

## Roadmap

The following features are planned or under consideration.

- **Academic results** — Set subject goals, compare school years and explore study time alongside grades.
- **Studia summaries** — Highlight progress and suggest next steps directly in Analytics.
- **Planning** — Add recurring activities, travel time, weekly availability and a persistent history of calendar changes.
- **Personalization** — Explore more interface languages, dashboard layouts and additional SP tools.
