# Response & Escalation Assistant (REA) 🚀

[![Vite](https://img.shields.io/badge/Vite-8.2-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://reactjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-SQLModel-4169E1?logo=postgresql&logoColor=white)](https://sqlmodel.tiangolo.com/)

**Response & Escalation Assistant (REA)** is a modern, high-performance, multi-tenant web application crafted for customer support agents and technical escalation managers. REA streamlines customer communications, standardizes technical escalation templates, enforces operational quality, and supports multiple isolated organization spaces concurrently.

---

## 🌟 Key Features

### 🏢 Multi-Tenant Architecture & Dedicated Organization URLs
- **Dedicated Organization Endpoints**: Each company operates in its own dedicated space accessed via a custom URL ending (`/{company_name}`, e.g., `/corp-a`, `/corp-x`).
- **Complete Tenant Isolation**: Templates, agent rosters, suggestions, usage history, and favorites are strictly isolated per company via database foreign keys (`company_id`).
- **Fixed Company Workspace**: Once inside an organization's space, agents work indefinitely within that company environment without inline organization switching.
- **Default Organization**: Initial system startup automatically seeds `Default` (`/default`) with starter escalation templates and agent profiles (`SA` System Administrator and `CW` Chris Whyt).

### 🏢 Super Admin Dashboard (`/monitor`)
- **Protected Access**: Guarded by 4-digit PIN authentication with email recovery (`gfc.dev@proton.me`).
- **Automatic PIN Re-authentication**: Re-verifies PIN security whenever navigating to `/monitor`.
- **Organization Management**:
  - **Create Organizations**: Provision new company spaces with custom names and URL slugs.
  - **Edit Organization Details**: Update company names and URL slugs dynamically.
  - **Active / Inactive Protection**: Toggle company space status. Deactivated companies render a full-page inactive notice preventing access.
  - **Company Admin PIN Reset**: Super Admin can reset admin PINs for any company's administrator profiles.
  - **Super Admin Credentials**: Update Super Admin registered email and 4-digit PIN anytime.
- **Root Portal Navigation**: Includes a **🏠 Root Portal (/)** button to return directly to the main landing portal.

### 🌐 Public Developer & Support Landing Portal (`/`)
- **System Portal on Root**: Accessing `/` or unrecognized URLs displays the clean Developer & System Support Portal.
- **Privacy Enforcement**: Registered organization lists are kept private from public display.
- **Support Contact**: Quick email link (`gfc.dev@proton.me`) and copy utility to contact the lead developer for custom company URL endpoints.
- **Day & Night Mode Support**: Integrated theme switcher for Day Mode ☀️ and Night Mode 🌙.

### 👤 Multi-Agent Profile System
- **Agent Profiles**: Select active support profile to automatically bind credentials, full name, and agent initials across templates.
- **Auto Signatures**: Automatically formats agent initials (`^initials`) for customer replies and agent handles (`#agent_name`) for tech escalations.

### 🔐 Agent Profile Authentication
- **PIN Required for Every Profile**: Each agent profile requires a 4-digit PIN; new or reset profiles start with `0000` and must choose a new PIN before entering the workspace.
- **Server-Verified Sessions**: PINs are salted and hashed in the backend. Successful sign-in creates a short-lived, company-bound session; protected APIs reject requests that do not carry it.
- **Shift sessions**: One PIN per nine-hour session, with no idle timer. Set AGENT_SESSION_EXPIRE_HOURS=9 on the server. The same-origin website and extension each resume their own verified session until expiry, sign-out or browser shutdown. Always sign out before handing over a shared computer.

### ⚡ Tech Escalation Center
- **Telegram Escalations**: Purpose-built builder for technical incident reports and channel escalations.
- **Dual Copy Workflows**:
  - **Copy Telegram Formatted Escalation**: Copies escalation text with attached agent handle (`#agent_name`).
  - **Copy Plain Text Escalation**: Copies clean text without trailing agent handle signature.
- **Dynamic Parameter Inputs**:
  - **Auto-Fill Date Placeholders**: Pre-fills `{day}`, `{month_number}`, `{year}`, and `{date}` from system date.
  - **Preset Comboboxes**: Combobox dropdowns for `{time_units}` (`"hour(s)"` / `"minutes"`).

### 💬 Customer Reply Center
- **Category Browser**: Hierarchical filter navigation by primary category and subcategory with live keyword search.
- **Response Formats**:
  - **Signed Format**: Appends agent initials signature (`^initials`).
  - **Unsigned Format**: Clean, customer-facing response text.

### 🛠️ Company Admin Dashboard
- **Template Management**: Categorized accordion manager for creating, editing, and deleting company-specific templates.
- **Batch Import / Export**: Standardized JSON import and export for team sharing.
- **Template Deduplication ("Clean Duplicates 🧹")**: One-click purge tool to detect and remove duplicate templates.
- **Agent Roster Management**: Create, update, or remove agent profiles and credentials for the company.

### 🎨 Premium Glassmorphic Design & UX
- **Theme Modes**: Seamless switch between **Night Mode 🌙** and **Day Mode ☀️** across all pages and dashboards.
- **Toast Notifications**: Floating glassmorphic toast confirmations for copy actions (*"Telegram escalation copied! 📋"*, etc.).
- **Branded Assets**: Branded icons (`/admin.png`, `/chat.png`, `/Lightning.png`, `/search.png`, `/signed.png`, `/unsigned.png`, `/telegram.png`, `/lock.png`, `/REA.png`).
- **Collapsible Hover Sidebar**: Minimalist navigation bar with smooth micro-animations.

---

## 🏗️ Architecture & Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Vanilla CSS tokens system, Lucide glassmorphic UI principles.
- **Backend Architecture**: Modular FastAPI application structured into dedicated APIRouters, domain services, and security modules.
  - **Database Persistence**: PostgreSQL for production persistence (`DATABASE_URL` / `POSTGRES_URL`) and SQLite for local development (`backend/backend_data.db`).
  - **ORM & Models**: SQLModel / SQLAlchemy with dialect-agnostic column migrations.
- **Testing**: Automated Pytest test suite (`python -m pytest`) with 30 tests covering multi-tenant isolation, security rate limits, and endpoint CRUD operations.
- **Deployment**: Vercel Serverless ready (`vercel.json`) with PostgreSQL backend persistence.

### Backend Directory Layout

```
backend/
├── main.py                     # App entrypoint, CORS middleware & APIRouter registration
├── database.py                 # Database engine, connection pooling, dialect migrations & session factory
├── models.py                   # SQLModel table models & Pydantic schemas
├── security.py                 # PIN hashing, rate-limiting, token auth, require_admin & get_current_company
├── services/                   # Business logic & starter data
│   ├── seed_service.py         # Default organization, starter templates & agent profile seeding
│   ├── ai_service.py           # Ask REA: Gemini/OpenAI/Anthropic adapters, fallback & per-agent rate limit
│   ├── redaction.py            # Ask REA: masks customer details before text reaches an AI provider
│   └── translator_service.py   # Shona & Ndebele dictionaries & sentence translation engine
├── routers/                    # Modular FastAPI APIRouters
│   ├── health.py               # GET /health
│   ├── superadmin.py           # /superadmin/* & /companies/*
│   ├── templates.py            # /templates/*, /export, /import, /templates/deduplicate
│   ├── agents.py               # /agents/* & /agents/verify-pin
│   ├── private_notes.py        # /private-notes/*
│   ├── suggestions.py          # /suggestions/*
│   ├── support_requests.py     # /support-requests/*
│   ├── favorites_history.py    # /favorites/* & /history/*
│   ├── translator.py           # POST /translate
│   ├── ask_rea.py              # GET /ask-rea/status & POST /ask-rea
│   ├── sir.py                  # /sir/shifts, /sir/targets, /sir/issues
│   └── agent_data.py           # /api/agent-data
└── tests/                      # Pytest automated test package
    ├── test_database.py
    ├── test_main.py
    ├── test_multitenancy.py
    ├── test_private_notes.py
    ├── test_superadmin.py
    └── test_tenant_isolation_aggressive.py
```

---

## 🛠️ Getting Started

### Prerequisites
- **Node.js** (v18 or higher)
- **Python** (v3.9 or higher)

### 1. Clone Repository & Setup Frontend

```bash
# Clone repository
git clone https://github.com/God-FearingCoder01/response-escalation-assistant.git
cd response-escalation-assistant

# Install Node dependencies
npm install

# Start Vite frontend development server
npm run dev
```

### 2. Setup & Run FastAPI Backend

In a second terminal window:

```bash
# Create and activate Python virtual environment
python -m venv .venv

# On Windows:
.venv\Scripts\activate
# On macOS/Linux:
source .venv/bin/activate

# Install Python backend dependencies
pip install -r backend/requirements.txt

# Create/update the local database schema and seed defaults (once per migration)
npm run db:migrate

# Run full automated test suite (30 tests)
python -m pytest

# Start FastAPI server
npm run backend
# Or directly: uvicorn backend.main:app --reload --port 8000
```

The frontend will be available at `http://localhost:5173` and the backend API at `http://localhost:8000`. Set `SUPERADMIN_BOOTSTRAP_PIN`, `AGENT_BOOTSTRAP_PIN`, and `PIN_PEPPER` in the root `.env` before migrating or starting the backend.

---

## 📍 Key URL Routes

| Path | Screen / Description | Access / Protection |
| :--- | :--- | :--- |
| `/` | **Developer & System Support Portal** | Public root portal with contact info & theme toggle. |
| `/{company_slug}` | **Organization Space** (e.g. `/default`, `/corp-x`) | Dedicated tenant workspace for agents and company admins. |
| `/monitor` | **Super Admin Dashboard** | Multi-tenant management, PIN reset, & org creation (Guarded by 4-digit PIN). |

---

## 📦 Production Build & Deployment

### Build & Typecheck Frontend
```bash
npm run check
```

### Vercel Deployment
REA is configured out-of-the-box for seamless Vercel deployment with serverless Python API routes:

1. Push your repository to GitHub.
2. Import project into Vercel dashboard.
3. Configure `DATABASE_URL` or `POSTGRES_URL` in Vercel environment variables pointing to your production PostgreSQL database (Neon, Supabase, Vercel Postgres, AWS RDS).
4. Set `SECRET_KEY` to a unique cryptographically random value of at least 32 characters and optionally set `AGENT_SESSION_EXPIRE_HOURS`. Production startup rejects the example/default secret.
5. Deploy! Vercel will automatically build the React Vite frontend and serve the FastAPI Python backend endpoints.

---

## ✨ Ask REA (AI assistant)

Ask REA lets agents get help wording a customer reply, deciding what to do next, or drafting a
technical escalation without leaving REA. It supports Gemini, OpenAI and Anthropic (Claude).

**How it protects customers and keys**
- Provider API keys live only in backend environment variables. The browser and the Chrome
  extension never receive them; they call `POST /ask-rea` with the agent's normal session token.
- Before anything is sent to a provider, `backend/services/redaction.py` replaces emails, phone
  numbers, national IDs, card numbers and any token with six or more digits in a row (account,
  ticket and transaction references) with placeholders such as `[EMAIL_1]`. Agents can also list
  names to hide. The placeholders are swapped back in the reply the agent sees. Redaction is a
  safety net, not a guarantee, so the screen says so and asks agents to review every answer.
- Conversations are kept in memory only: nothing the customer said is stored in the database or
  browser storage, and the chat clears when the agent signs out or switches profile.
- Each agent has an hourly limit (`ASK_REA_HOURLY_LIMIT`, default 30), shared across serverless
  instances. Provider errors are never passed through to the browser.

**Turning it on**
1. Set at least one of `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` (see
   `.env.example`) in the untracked `.env` locally, or in the Vercel project settings.
2. Optionally set `ASK_REA_PROVIDERS` (order and fallback) and the `*_MODEL` overrides.
3. Redeploy. With no keys set, the Ask REA screen shows that it is not switched on.

---

## 📄 License
Distributed under the MIT License. See `LICENSE` for details.


### Website shift sessions

Serve the website and API on the same HTTPS origin. Deploy the frontend and backend together and set `AGENT_SESSION_EXPIRE_HOURS=9` in the deployment environment. The website uses a SameSite Strict, HttpOnly session cookie scoped to `/agents/shift`. A non-secret tab identifier synchronizes sign-out. Closing and reopening a tab keeps the original expiry, subject to the browser retaining the cookie. Separate-origin development builds retain tab-only sessions. The Chrome extension uses Chrome session storage independently. Sign out on both surfaces before handing over a shared workstation.
