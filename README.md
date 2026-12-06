<div align="center">

<img src="docs/banner.svg" alt="EduNiti: discover your path, shape your future" width="100%">

<p>
  <img alt="Python 3.14" src="https://img.shields.io/badge/Python-3.14-3776AB?style=for-the-badge&logo=python&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white">
  <img alt="PostgreSQL + pgvector" src="https://img.shields.io/badge/Postgres-pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white">
</p>
<p>
  <img alt="Tests" src="https://img.shields.io/badge/tests-181_passing-2DD4BF?style=flat-square">
  <img alt="Evaluation" src="https://img.shields.io/badge/advice_evaluation-197%2F198_checks-FF8A3D?style=flat-square">
  <img alt="Accessibility" src="https://img.shields.io/badge/axe--core-0_violations-2DD4BF?style=flat-square">
  <img alt="Languages" src="https://img.shields.io/badge/languages-English_%7C_हिन्दी-FFB347?style=flat-square">
</p>

**Career, college and scholarship guidance for Indian students who have just finished Class 10 or 12.**<br>
Take an interest quiz, get careers ranked for you, the best colleges across India for them, the entrance exams<br>
and the scholarships you qualify for, explained by AI that is only allowed to talk about real, checked data.

<a href="https://edu-niti-lovat.vercel.app"><img alt="Open the live site" src="https://img.shields.io/badge/%E2%96%B6%20Live%20demo-edu--niti--lovat.vercel.app-FF8A3D?style=for-the-badge"></a>

[✨ Features](#-features) · [📸 Screenshots](#-screenshots) · [🧠 How it works](#-how-it-works) · [🏗️ Architecture](#️-architecture) · [🚀 Run it](#-run-it-locally) · [☁️ Deploy](#️-deploy)

</div>

---

## 🌱 Why EduNiti

Every year millions of Indian students choose a stream or a college with little more than advice from relatives. EduNiti gives every student the same well-informed starting point, in **every state**: the region is data, not code.

> [!NOTE]
> **The AI never invents facts.** Careers, colleges, exams and scholarships come only from the database and are ranked by plain, explainable rules. The AI writes the explanation and must refer to every option by its id; anything it makes up is removed.

## ✨ Features

<table>
<tr>
<td width="33%" valign="top">

### 🎯 Interest Profile
A 30-statement **RIASEC** quiz (one question at a time, review, results with a hexagon chart), a 7-question **Stream Finder** that shows every point, and a 24-question practice **aptitude test**.

</td>
<td width="33%" valign="top">

### 🧭 Personal advice
A recommended stream or course, **2–3 careers** with step-by-step roadmaps, the **best colleges across India** scored out of 100 with reasons, exams, scholarships and a 2-week / 3-month plan.

</td>
<td width="33%" valign="top">

### 💬 Ask EduNiti
Chat over EduNiti's own data (**RAG** with pgvector). Every answer lists its sources. Ask in Hindi and it still finds the right colleges.

</td>
</tr>
<tr>
<td valign="top">

### 🏛️ All of India
**73,134 institutions** in 36 states and UTs from the Ministry of Education's AISHE directory, **real course lists** for 85% of them, and **NIRF 2025** ranks in 11 categories.

</td>
<td valign="top">

### 🎓 Scholarships & exams
Central scholarships and entrance exams **checked against official sources**, each with its source and "last checked" date. Matching uses category, gender and income, which never reach the AI.

</td>
<td valign="top">

### 🇮🇳 English + हिन्दी
One switch translates every page, quiz, career and chat suggestion. Works on a 375 px phone, respects reduced motion, and **axe-core finds no accessibility violations**.

</td>
</tr>
</table>

<details>
<summary><b>👤 Accounts (optional)</b>: everything works without signing up</summary>
<br>

Signing up (email and password, or **Continue with Google**) keeps the quiz and Stream Finder results, favourite colleges and saved advice on any device. Passwords are **scrypt** hashes, sign-ins are HttpOnly cookies whose tokens are stored only as SHA-256 hashes, wrong passwords are rate-limited, and **Forgot password** emails a one-time link. Students can delete their account at any time.

</details>

## 📸 Screenshots

<table>
<tr>
<td colspan="2"><img src="docs/screenshots/home.jpg" alt="Home page: Discover your path. Shape your future."></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/advice-top.jpg" alt="Advice for a Class 12 science student in Lucknow: MBBS, with reasons"><br><sub><b>Personal advice</b>: every recommendation says why</sub></td>
<td width="50%"><img src="docs/screenshots/advice-colleges.jpg" alt="College cards with scores out of 100, NIRF ranks and courses"><br><sub><b>Colleges scored out of 100</b> with NIRF ranks and real courses</sub></td>
</tr>
</table>

<details>
<summary><b>📱 More screens: chat, careers, Hindi and phone</b> (click to open)</summary>
<br>
<table>
<tr>
<td width="34%"><img src="docs/screenshots/chat.jpg" alt="Ask EduNiti chat answering with sources"><br><sub><b>Ask EduNiti</b>: answers cite their sources</sub></td>
<td width="33%"><img src="docs/screenshots/phone-hindi.jpg" alt="Home page in Hindi on a phone"><br><sub><b>हिन्दी</b> on a phone</sub></td>
<td width="33%"><img src="docs/screenshots/phone-stream.jpg" alt="Stream Finder on a phone"><br><sub><b>Stream Finder</b>, one question at a time</sub></td>
</tr>
<tr>
<td colspan="3"><img src="docs/screenshots/advisor.jpg" alt="Career Advisor: 85 career paths, explained"><br><sub><b>Career Advisor</b>: 85 careers with fields, streams, exams and paths</sub></td>
</tr>
</table>
</details>

## 🧠 How it works

<img src="docs/how-it-works.svg" alt="Student, then rules rank, then AI explains, then checked, then advice" width="100%">

```mermaid
sequenceDiagram
    autonumber
    actor S as Student
    participant W as Website (React)
    participant A as API (FastAPI)
    participant D as Neon Postgres
    participant L as AI (Groq → Gemini → OpenRouter)
    S->>W: Profile, quiz result, interests, marks
    W->>A: POST /recommend
    A->>D: Careers open to the student's stream, ~400 best candidate colleges
    A->>A: Score careers (RIASEC fit + interests)<br/>Score colleges (course fit 45%, NIRF 40%, cost 10%, ownership 5%)
    A->>L: Ranked options by id (no category, income or gender)
    L-->>A: JSON answer: chosen ids, roadmaps, reasons
    A->>A: Validate with Pydantic, drop unknown ids, retry or fall back if invalid
    A-->>W: Careers, colleges with scores + reasons, exams, scholarships
    W-->>S: Advice in English or हिन्दी
```

<details>
<summary><b>📐 The ranking rules</b></summary>
<br>

- **Colleges must teach something useful.** A course that *is* the subject (B.E. Computer Engineering for a Software Engineer) counts fully, a general degree (any B.Sc) counts half, and a college with nothing leading to the student's careers is not suggested. Matching is by whole words, so "Law" never matches "Lawn".
- **Colleges are chosen from all of India.** Score = course fit (45%) + NIRF rank in a category that fits the course (40%) + cost after fee waivers (10%) + ownership (5%). Location is described ("In your district") rather than scored, but the best option near home is always kept on the list.
- **Colleges know who they admit.** Women-only or men-only colleges a student cannot join are left out, and the rest are labelled.
- **Careers** are matched on the RIASEC interest code (from **O*NET 30.2**), the student's own interests, and their stream.

</details>

<details>
<summary><b>💬 How the chat finds answers (RAG)</b></summary>
<br>

```mermaid
flowchart LR
    Q([Question]) --> P{Names a district?}
    P -- yes --> K1[Colleges in that place first]
    P -- no --> V
    K1 --> V[Vector search<br/>Gemini embeddings in pgvector]
    V -- quota or error --> K2[Keyword search]
    K2 -- nothing, question in Hindi --> T[AI rewrites it as English search words] --> K2
    V --> G[AI answers only from the sources<br/>and lists the ids it used]
    K2 --> G
    G --> R([Answer + clickable sources])
```

A question never waits on an embedding rate limit: on a quota error, vector search pauses for 10 minutes and keyword search answers instead.

</details>

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Browser
      UI["React 19 + TypeScript<br/>Vite · Tailwind<br/>English / हिन्दी"]
    end
    subgraph Vercel
      CDN["Static site<br/>/api/* rewrite"]
    end
    subgraph Render
      API["FastAPI<br/>rules · RAG · auth"]
    end
    DB[("Neon Postgres<br/>+ pgvector")]
    LLM["Groq · Gemini · OpenRouter<br/>(fallback chain)"]
    EMB["Gemini embeddings<br/>768-dim"]
    UI --> CDN -->|same origin, so the sign-in cookie works| API
    API --> DB
    API --> LLM
    API --> EMB
```

| Layer | Tech |
|---|---|
| Website | React 19, TypeScript, Vite, Tailwind, vitest + axe-core |
| API | FastAPI, Pydantic v2, SQLAlchemy 2, Alembic migrations, pytest |
| Data | Neon PostgreSQL + **pgvector** (SQLite for local tests) |
| AI | OpenAI-compatible client with provider fallback, schema-validated JSON, retries with the problem explained |
| Hosting | Vercel (website) + Render (API) |

## 📊 By the numbers

| | |
|---|---|
| 🏫 Institutions | **73,134** across 36 states/UTs and 766 districts (AISHE) |
| 📚 Course rows | **223,051** real courses for 62,454 institutions |
| 🏆 NIRF 2025 | **1,385** ranked entries linked, 11 categories |
| 🧑‍💼 Careers | **85**, with O*NET interest codes |
| ✅ Tests | **125** backend + **56** website |
| 🧪 End-to-end evaluation | **197 / 198** checks over 20 test students in 16 states |
| ⚡ Advice speed | median **6.2 s** with the real AI |

<details>
<summary><b>🧪 The evaluation suite</b></summary>
<br>

`backend/evaluation/` checks the advice end to end, the way a careers counsellor would. 20 test students (science, commerce, arts, vocational and Class 10; boys, girls and one who gives no gender; SC, ST and OBC; low and high income; 16 states; one asking in Hindi) are sent to the running backend with the real AI, and every answer is checked automatically:

- careers are open to the student's stream, and an expected career is suggested
- every college teaches a course leading to those careers, admits the student, and is the right level
- every scholarship's rules fit the student; expected ones appear and ineligible ones do not
- the advice is in the language asked for

Latest run: **197 of 198 checks**. The one miss was a moment when every AI provider was unavailable, not a wrong answer. Building the suite found and fixed real bugs, such as IIMs offered as undergraduate colleges and Class 12 diplomas offered after Class 10. See [`backend/evaluation/report.md`](backend/evaluation/report.md).

```powershell
cd backend
python -m evaluation.run          # backend running on port 8000; writes evaluation/report.md
```

</details>

## 🚀 Run it locally

**Backend** (Windows PowerShell):

```powershell
cd backend
py -3.14 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env      # then fill in keys and DATABASE_URL
python -m app.seed          # create tables, load the data, build the search index
uvicorn app.main:app --reload
```

Open http://127.0.0.1:8000/docs to try every endpoint. Without `DATABASE_URL`, a local SQLite file is used.

**Website** (Node 22+), in a second terminal:

```powershell
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

**Tests** use a fake AI and fake embeddings, so they need no keys or internet:

```powershell
cd backend;  pytest
cd frontend; npm test
```

<details>
<summary><b>🔑 AI providers</b></summary>
<br>

Set `LLM_PROVIDERS` in `backend/.env` to a comma-separated list; they are tried in order.

| Provider | Use | Setup |
|---|---|---|
| `groq` | Main online model (free plan) | Key from https://console.groq.com/keys, model `openai/gpt-oss-120b` |
| `gemini` | Backup; also used for embeddings | Key from Google AI Studio |
| `openrouter` | Second backup; several `:free` models | Key from https://openrouter.ai |
| `ollama` | Local development, free and private | Install [Ollama](https://ollama.com), then `ollama pull llama3.1:8b` |

All four speak the same OpenAI-style API, so one client handles them (`backend/app/llm/client.py`).

</details>

<details>
<summary><b>🪟 Windows note</b></summary>
<br>

If startup fails with "DLL load failed … Application Control policy" (Smart App Control blocking SQLAlchemy's optional compiled files), reinstall SQLAlchemy as pure Python:

```powershell
$env:DISABLE_SQLALCHEMY_CEXT=1; pip install --force-reinstall --no-deps --no-binary sqlalchemy SQLAlchemy==2.1.9
```

</details>

## ☁️ Deploy

The website runs on **Vercel** and the API on **Render**; Vercel forwards `/api/*` to Render, so the browser sees one address and the sign-in cookie works.

1. **Render** → *New → Blueprint* → this repo. [`render.yaml`](render.yaml) creates the `eduniti-api` service and asks for each secret (`DATABASE_URL`, AI keys, SMTP, `GOOGLE_CLIENT_ID`).
2. **Vercel** → *Import* this repo with **Root Directory** `frontend`. [`frontend/vercel.json`](frontend/vercel.json) builds the site and sets up the `/api` rewrite.
3. On Render, set `SITE_URL` and `CORS_ORIGINS` to the Vercel address. For Google sign-in, add that address under *Authorised JavaScript origins*.

> [!TIP]
> On Render's free plan the API sleeps after 15 minutes without traffic, so the first answer after a break takes about 50 s. The website itself always loads instantly from Vercel.

<details>
<summary><b>🔌 API endpoints</b></summary>
<br>

| Endpoint | What it does |
|---|---|
| `GET /health` | Database, AI providers and search-index status |
| `GET /quiz`, `POST /quiz/score` | The 30-statement RIASEC quiz; score it (no AI) |
| `POST /recommend` | Stream or course, ranked careers with roadmaps, scored colleges, scholarships, exams |
| `POST /chat` | A question answered only from EduNiti's data, with sources |
| `GET /states`, `/colleges`, `/scholarships`, `/exams`, `/careers` | Browse and filter the catalogue |
| `POST /scholarships/match` | Scholarships a student qualifies for (private details in the body, never the URL) |
| `POST /auth/signup`, `/auth/login`, `/auth/logout`, `GET /auth/me` | Accounts |
| `POST /auth/forgot`, `/auth/reset`, `PUT /me/password` | Password reset and change |
| `GET /auth/config`, `POST /auth/google` | Google sign-in |
| `PUT /me/quiz`, `GET /me/saved`, `PUT /me/saved/stream`, `POST /me/saved/advice`, `PUT`/`DELETE /me/saved/colleges/{id}`, `DELETE /me` | Saved results, favourites, delete account |

</details>

<details>
<summary><b>🗂️ Data sources and licences</b></summary>
<br>

- **Institutions:** the Ministry of Education's [AISHE directory](https://dashboard.aishe.gov.in/hedirectory/) (Open Government Licence – India), converted by `python -m app.aishe` into `backend/data/india/*.csv.gz`. Real course lists come from AISHE's "Know Your Course Availability" export. For the other 15% of institutions, courses are *estimated* from the institution's type and are labelled as estimated.
- **Rankings:** [NIRF 2025](https://www.nirfindia.org/Rankings/2025/Ranking.html), linked to AISHE institutions by `python -m app.nirf` (by AISHE code where NIRF gives one, otherwise by name within the state).
- **Fees:** official tuition for 24 institutes (IITs and NIT Tiruchirappalli) from their own 2025-26 fee documents, with the stated waivers applied. Other colleges show "Fee not listed" rather than a guess.
- **Careers:** RIASEC codes from **O*NET 30.2** (U.S. Department of Labor, CC BY 4.0); O*NET® is a trademark of USDOL/ETA. The Indian side (streams, courses, exams) is EduNiti's own mapping.
- **Scholarships and exams:** 6 central scholarships and 8 entrance exams were checked against official sources (myScheme, AICTE, the National Scholarship Portal and each exam's website). Every row records its source and the date it was checked.

</details>

<details>
<summary><b>📁 Project layout</b></summary>
<br>

```
backend/
  app/
    main.py, api.py      app setup and endpoints
    config.py            settings from environment variables
    models.py, schemas.py  database tables; request, response and AI answer formats
    llm/                 AI providers with fallback, embeddings, prompts
    services/            catalogue, quiz, ranking, recommendation, search, chat, auth
    aishe.py, nirf.py, onet.py, fees.py   data importers
  migrations/            Alembic migrations
  data/                  all-India institutions, rankings, careers, scholarships, exams
  evaluation/            end-to-end advice checks with 20 test students
  tests/
frontend/
  src/pages/             Home, Advisor, Assessments, Stream Finder, Advice, Colleges, Scholarships, Q&A, Account…
  src/components/        UI kit, question-flow engine, chat widget
  src/i18n.tsx           English / Hindi
render.yaml              Render Blueprint (API)
frontend/vercel.json     Vercel config (website + /api rewrite)
```

</details>

## 🗺️ Roadmap

- [x] Backend core: AI provider fallback, validated answers, database, API, tests, CI
- [x] RIASEC quiz, explainable career and college ranking, RAG chat with pgvector
- [x] All-India institutions (AISHE), real course lists, NIRF 2025 ranks, O*NET careers
- [x] React website, accounts, Google sign-in, password reset, saved results
- [x] Whole website in English and Hindi
- [x] End-to-end evaluation suite
- [x] Live on Vercel + Render: https://edu-niti-lovat.vercel.app
- [ ] Official fees for more colleges, district coordinates, state scholarship schemes

<div align="center">
<br>
<sub>This is guidance, not a guarantee of admission or funding: always confirm dates and eligibility on official websites.</sub>
</div>
