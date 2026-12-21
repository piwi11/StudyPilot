# StudyPilot

**Study smarter, stress less.**

StudyPilot is a planned visual study dashboard that brings schoolwork, calendars, daily plans, and an AI assistant into one workspace. It is designed to stay open on a desk while you study, helping you see what matters today and prepare for what comes next.

## Run the local prototype

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev` and open [StudyPilot](http://localhost:3000). Run `npm run build` to check the production build.

The Spanish dashboard includes monthly and weekly calendars, event editing, daily checklists, upcoming deadlines, a configurable Pomodoro timer (1–180 minutes) and widget visibility controls. Create an account with a username, email and password, then sign in with either identifier. Use Mi cuenta for your school year, age, subjects, short names and teaching languages. Email verification, recovery and outbound mail are not implemented.

The local Node.js server stores accounts, events, preferences, chat history and materials in SQLite under the ignored .studypilot/data directory. Passwords use salted scrypt. Sessions expire after seven days. Use one editing tab per account. Conflicting writes are rejected. Accounts start empty. Legacy browser data is left untouched and is not automatically assigned to any account.

Choose Tiempo libre in the event form to protect an inclusive date range or a daily time window with an exclusive end. The app checks event start times and asks before saving conflicts. No reason is collected.

### Profile management

Mi cuenta lets you change both sign-in identifiers and write a private bio of up to 240 characters. The bio stays out of Studia requests. Changing your username or email preserves your account ID, events, materials and chat history. Confirmed profile deletion removes the account and its materials and revokes all sessions.

### Context library

Use Contexto to save notes and files with a title and short description. Storage is scoped to the signed-in account. There is no aggregate application quota. Available disk space, memory and SQLite limits apply. Uploads are buffered in memory. Event forms can link multiple materials. Deleting a material removes its calendar links.

Supported uploads include PDF, JPEG, PNG, WebP and plain text. Each Studia message includes the library index (IDs, titles, descriptions and filenames). When Studia needs a material, the browser sends its contents to OpenAI in a follow-up request. Studia can analyze up to approximately 10 MB of combined materials per request. Plain text file analysis is limited to 150 KB. Removing a material does not erase previous chat replies.

### Settings

Open Ajustes at the end of the navigation menu to choose home widgets, proactive reminders and Studia models. Changes save automatically per account. Chat defaults to GPT-6 Luna, with GPT-6.1 Terra, GPT-6.2 Sol and GPT-6.3 Astra as alternatives. Astra is the highest-cost option and is intended for occasional use. Dictation defaults to GPT-Transcribe. GPT-4o mini Transcribe remains available until its scheduled retirement on February 26, 2027. The server falls back to the default when a saved model is unavailable in the app's list.

### Studia on localhost

Set `OPENAI_API_KEY` in the ignored root `.env` file and restart the server. Keep this prototype on loopback. Studia requires an authenticated session and shares the server API key across local accounts. Requests include academic profile data and subjects.

The home widget and Studia tab share a single conversation. Both support text, voice, and undo. The widget shows the latest reply. Home suggestions rotate locally every 15 minutes and on entering Home. Optional proactive messages are off by default. Enable them in Ajustes for occasional in-app reminders while the page is visible between 08:00 and 21:00 local time. Local rules evaluate conflicts, deadlines, exams without revision, upcoming activities and exams following breaks. They schedule the next relevant check, suppress repeats and respect protected time. No background worker runs when the app is closed.

Dictation runs until you cancel or confirm. Confirming sends audio to OpenAI for transcription and adds editable text to the draft. The upload limit is 25 MB per request. Sending the draft shares the text, local date and time, calendar and up to six recent exchanges with OpenAI. A request can create, edit or delete multiple events together. Undo restores the whole batch until another calendar change, chat reset or page reload. The trash button clears account chat history after confirmation and preserves calendar events.

The following sections describe the broader product vision.

## The idea

Students juggle homework, assignments, exams, extracurricular activities, and personal time. StudyPilot will connect these commitments to a realistic study plan, with help from **Studia**, an assistant powered by the OpenAI API.

The first release will be a responsive web application designed primarily for desktop and tablet, with mobile access. Its interface will initially be in Spanish.

## A visual home for studying

The home screen will combine a calendar with useful widgets:

- **Today's plan:** Study sessions and tasks you can check off as you finish them.
- **Upcoming deadlines:** Homework, assignments, and exams that need attention.
- **A message from Studia:** A personalized greeting, encouragement, or timely suggestion based on your schedule.
- **Pomodoro timer:** A simple way to start a focused study session.

Example messages, translated here into English, include “Good morning, Martín,” “Good luck with your math exam!” and “Your biology exam is in two weeks. Let's spread out your revision.”

The visual direction is inspired by attractive, well-organized study notes. The color palette, typography, and detailed layouts are still to be defined.

### Calendar and event details

Calendar entries will use a different colored underline for each event type, supported by labels and icons so meaning does not depend on color alone.

Planned event types include:

- Homework and assignments.
- Exams and tests.
- Study and revision sessions.
- Extracurricular activities, including activities that do not require studying.

Selecting an entry will open its details, such as its subject, description, date, topics, and completion status. Academic commitments and preparation sessions will be separate: completing a revision session will not mark the associated exam as completed.

Extracurricular activities will help Studia account for occupied time when planning. Activities that require practice or preparation can also have related sessions. Recurring schedules and optional travel time are planned; protected, fixed time blocks are a proposed addition.

## Getting started

Account setup will collect the information needed to personalize the experience:

| Information | Purpose |
| --- | --- |
| Age | Age-appropriate personalization; the exact data needed remains to be defined. |
| Education stage and year | Support primary school, secondary school, vocational training, university, and custom paths. |
| Interface language | Spanish for the initial release, with additional languages considered later. |
| Subjects | Store a full name, a short display name, and a language for each subject. |
| Availability | Describe study hours, existing commitments, and preferred rest periods. |

A subject might be named “Biologia eta Geologia,” displayed as “Bio,” and taught in Basque while the application interface remains in Spanish. Subject language and preferred conversation language are distinct settings.

Profile information and subjects should remain editable after setup. Availability can be collected after the core profile to keep onboarding manageable.

Students joining partway through a course will be able to add previous results instead of starting with an empty academic history.

## Meet Studia

Studia will support both text chat and voice input. Students will be able to ask it to create or update commitments, organize study time, change dashboard widgets, and help with schoolwork.

For example:

> “Add a comprehensive biology exam in two weeks covering chapters 3, 4, and 5.”

Studia should extract the relevant details, ask about missing or ambiguous information, and display concrete dates when interpreting relative expressions such as “in two weeks.”

### Proactive planning

Studia is intended to do more than respond to requests. It will use deadlines, availability, recorded progress, and academic history to recommend when to study and how to distribute preparation over time.

The agreed direction is broad autonomy over supported planning and dashboard actions inside StudyPilot: Studia can make changes, then notify the user and provide an easy way to undo them. A change history should make both individual edits and larger schedule reorganizations reviewable and reversible.

This autonomy applies to defined application capabilities. It does not imply unrestricted access to accounts, external services, or arbitrary actions. The supported actions and their boundaries will be specified during technical design.

Proactive suggestions will appear inside the app. Optional notifications should include frequency controls and quiet hours.

Studia's detailed instructions, tools, and initial prompt will be designed later. Its role is to offer practical, supportive help without blame or comparisons with other students.

### Learning from results

Students will be able to record results for exams and assignments, including:

- The associated subject and assessment.
- The grade and its scale, such as 0–10 or 0–100.
- Optional notes about difficult topics, preparation, or how the assessment went.

Studia can use this history alongside recorded study sessions to suggest changes. For example, it might recommend starting earlier for a comprehensive exam or spending more time practicing a topic that was difficult in a previous test.

A grade alone does not explain an outcome. Recommendations should account for the student's context and feedback instead of assuming that every lower result requires more study hours.

### Report card imports

A later phase will explore importing previous evaluations from a PDF or photograph:

1. Upload a report card during setup or afterward.
2. Review the subjects, grades, and evaluation period extracted by Studia.
3. Correct the information and resolve uncertain subject matches.
4. Confirm the results before adding them to the academic history.

Manual result entry will remain available. Users should be able to delete the original upload after reviewing it, and the application should retain only the academic information needed for its features.

## The SP family

A navigation menu will provide access to additional StudyPilot tools. Future tool names will likely use the **SP** prefix. Their purpose and scope have not been decided yet.

The first dashboard will focus on a small set of useful widgets, with visibility controls. More advanced customization and additional SP applications can follow later.

## Proposed roadmap

This roadmap is a planning baseline, not a release commitment.

### Phase 1 — Core study experience

- Account setup, academic profile, subjects, and availability.
- Manual creation, editing, and completion of academic commitments.
- A visual calendar and daily checklist with study sessions and extracurricular commitments.
- Home widgets for the daily plan, upcoming deadlines, Studia's message, and a simple Pomodoro timer.
- Studia text chat and voice input for supported planning actions.
- Initial proactive recommendations, change notifications, undo, and change history.
- Manual grade entry and basic recommendations informed by academic history.
- A Spanish interface with per-subject language settings.

### Phase 2 — Deeper personalization

- Report card extraction from PDFs and photographs, with user review.
- More adaptive planning based on progress, results, and student feedback.
- More advanced dashboard and widget customization.
- Expanded notification preferences.

### Future exploration

- Additional SP tools.
- More interface languages.
- Further features based on real student feedback.

## Privacy and responsible design

StudyPilot is intended for students across different education stages, including minors. Profiles, schedules, grades, voice recordings, and report cards can contain personal information.

Before implementation, the project needs to define data minimization, account access, retention and deletion, age-appropriate account requirements, and which information is sent to AI services. AI-generated interpretations and recommendations can be inaccurate; extracted results must be reviewable, and planning changes must be understandable and reversible.

## Development conventions

- **English is the repository language:** source identifiers, code comments, documentation, commit messages, and other developer-facing material should be written in English.
- **Spanish is the initial product language:** user-facing interface text will be in Spanish, with subject-specific language support where relevant.
- This is a **public repository**. Never commit API keys, credentials, real student records, report cards, private audio, or other personal data. Examples and fixtures must use fictional data.
- OpenAI API credentials must remain server-side and must not be exposed in browser code.
- Document implemented behavior separately from planned features.

## Technical decisions still open

The prototype uses Next.js, TypeScript and CSS, with per-account model preferences for chat and dictation. The local prototype uses SQLite and cookie sessions. Production hosting remains open.

Other open decisions include the final visual system, grading models across education stages, exact calendar views, Studia's supported actions, and data handling policies.
