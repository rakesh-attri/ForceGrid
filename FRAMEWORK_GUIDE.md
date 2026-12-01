# ForceGrid — Universal Salesforce Playwright Multi-Agent Framework Guide (v2.0)

> **Audience**: QA Leads, Automation Architects & Junior QA Engineers  
> **Architecture**: ONE Persistent Universal Repository · 7 Strictly Bounded AI Agents · Strong Page Object Model (POM) · Multi-Environment (`Dev` / `QA` / `UAT`) · Playwright Native Tags & Object Folders · Headless Salesforce ECA JWT Auth · 3-Stage Hybrid RAG · ReportingLabs & Langfuse-Compatible Trace Spans

---

## Table of Contents
1. [Core Philosophy: ONE Universal Repository (Never Regenerated Per Story)](#1-core-philosophy-one-universal-repository)
2. [Complete Repository Directory & File Map](#2-complete-repository-directory--file-map)
3. [The 7 Bounded Specialized Agents & State Graph](#3-the-7-bounded-specialized-agents--state-graph)
4. [One-Time Setup Guide (Studio + Universal Repo + Salesforce ECA JWT)](#4-one-time-setup-guide)
5. [End-to-End Junior QA Playbook (Jira Story → Merged PR)](#5-end-to-end-junior-qa-playbook)
6. [Batch Sprint Automation (Sprint Queue Mode)](#6-batch-sprint-automation-sprint-queue-mode)
7. [Multi-Environment (Dev / QA / UAT), Tag & CLI Command Cheat Sheet](#7-command-cheat-sheet)
8. [Strong POM & Locator Quality Gate Rules (Linter Reference)](#8-strong-pom--locator-quality-gate-rules)
9. [ReportingLabs, Traceability & Observability (Trace Spans / Langfuse)](#9-reportinglabs-traceability--observability)
10. [CI/CD Pipeline (GitHub Actions)](#10-cicd-pipeline-github-actions)
11. [Troubleshooting & Common Salesforce Pitfalls](#11-troubleshooting--common-salesforce-pitfalls)

---

## 1. Core Philosophy: ONE Universal Repository

ForceGrid is **not** a throwaway per-story generator. You initialize and push the **Universal Repository** to Git **ONCE**.

From that point onward, every Jira story in every sprint — whether run one-by-one or in a multi-story **Sprint Queue** — **appends and merges into the exact same living repository**:
- **Test Plans** are added under `specs/<story-key>-plan.md`.
- **Shared SObject Page Objects** (`src/pages/LeadPage.ts`, `src/pages/OpportunityPage.ts`, `src/pages/CasePage.ts`, etc.) are **safely auto-merged** — new getters and methods are added while preserving every method written for earlier stories.
- **Custom Playwright Fixtures** (`src/fixtures/salesforce.fixture.ts`) automatically inject all shared Page Objects and an auto-cleaning `SObjectDataFactory`.
- **Feature Specs** are appended into object folders (`tests/lead/sfqa-101.spec.ts`, `tests/opportunity/sfqa-102.spec.ts`) with native Playwright tags (`@smoke`, `@regression`, `@rbac`, `@preventive`, `@validation`, `@SFQA-101`).
- **Self-Learning Memory** (`skills/salesforce-locator-skill.md` + Hybrid RAG + Locator Cache) continuously grows smarter across Salesforce seasonal releases (`Spring`, `Summer`, `Winter`).

### ForceGrid Studio vs. Your Git Repository
- **ForceGrid Studio (Web Workbench)**: Visual control plane for QA Leads & Juniors to browse Jira stories via MCP, inspect `@playwright/mcp` ARIA trees, review/edit test plans interactively, run the 7-agent pipeline (single story or Sprint Queue), audit Reviewer verdicts & Trace Spans, manage Hybrid RAG / Learner Prevention Rules, and export the complete **Universal Repository ZIP** (or copy individual merged files).
- **Universal Repository (Git + Local CLI)**: The production Playwright repository cloned on engineers' laptops and executed in GitHub Actions CI. It includes the full `agents/orchestrator-cli.ts` so engineers can also plan, generate, and heal directly from the terminal.

---

## 2. Complete Repository Directory & File Map

Every file inside the Universal Repository has a clear, permanent home:

```text
forcegrid-universal-salesforce-playwright/
├── package.json                        # All npm scripts (auth, smoke/regression/rbac, dev/qa/uat, agent CLI)
├── playwright.config.ts                # Multi-env SF_ENV loader, isolated retries, ReportingLabs, persona projects
├── reporting-labs.config.ts            # ReportingLabs single-file HTML report config (reporting-labs/index.html)
├── mcp.json                            # Atlassian Jira MCP + @playwright/mcp server configuration
├── .gitignore                          # Protects .env.*, certs/*.pem, .auth/, and report artifacts
│
├── .env.dev.example                    # Dev sandbox template  -> copy to .env.dev
├── .env.qa.example                     # QA sandbox template   -> copy to .env.qa
├── .env.uat.example                    # UAT sandbox template  -> copy to .env.uat
│
├── specs/                              # EDITABLE TEST PLANS (Human-in-the-Loop QA Review)
│   ├── sfqa-101-plan.md                # Junior QA adds/edits/removes scenarios & tags here
│   └── sfqa-102-plan.md
│
├── src/
│   ├── pages/                          # STRONG POM FOUNDATION (ALL locators live ONLY here)
│   │   ├── BaseSalesforcePage.ts       # Shared base class: Shadow DOM, Combobox Portal, Lookups, Modals, Toasts
│   │   ├── LeadPage.ts                 # Shared Lead Page Object (safely auto-merged across all Lead stories)
│   │   └── OpportunityPage.ts          # Shared Opportunity Page Object (auto-merged across Opportunity stories)
│   │
│   ├── fixtures/
│   │   └── salesforce.fixture.ts       # Custom Playwright test.extend injecting dataFactory + all shared POMs
│   │
│   ├── auth/
│   │   ├── sf-jwt-auth.ts              # Headless External Client App (ECA) OAuth 2.0 RS256 JWT Bearer client
│   │   └── auth.setup.ts               # Playwright setup project minting .auth/<env>/<persona>.json
│   │
│   ├── api/
│   │   └── sobject-data-factory.ts     # Salesforce REST API record seeding & automatic afterEach cleanup
│   │
│   └── utils/
│       └── salesforce-locators.ts      # Standalone LWC Shadow DOM & ARIA snapshot helpers
│
├── tests/                              # OBJECT-FOLDERED SPECS (ZERO raw page.locator calls allowed!)
│   ├── seed.spec.ts                    # Official Playwright Test Agents bootstrap seed test
│   ├── lead/
│   │   └── sfqa-101.spec.ts            # Thin declarative spec calling leadPage.* via custom fixture
│   └── opportunity/
│       └── sfqa-102.spec.ts
│
├── agents/                             # DETERMINISTIC 7-AGENT STATE GRAPH & CLI
│   ├── state-graph.ts                  # Typed LangGraph-patterned conditional state machine
│   ├── telemetry.ts                    # Langfuse-compatible span recorder + optional Langfuse Cloud export
│   └── orchestrator-cli.ts             # Local CLI: --mode=plan|generate|heal|automate --story=... --env=...
│
├── skills/
│   └── salesforce-locator-skill.md     # Auto-updated Learner Prevention Rules + Verified Locator Cache table
│
├── docs/
│   ├── EXTERNAL_CLIENT_APP_SETUP.md    # Step-by-step Salesforce ECA X.509 & Permission Set setup
│   └── FRAMEWORK_GUIDE.md              # This complete End-to-End Playbook
│
└── .github/
    ├── agents/
    │   └── forcegrid-playwright-agents.md  # Official Playwright Test Agents (init-agents) definitions
    └── workflows/
        └── playwright-salesforce.yml   # GitHub Actions CI: env (dev/qa/uat) + @tag filter + 4x sharding
```

---

## 3. The 7 Bounded Specialized Agents & State Graph

ForceGrid coordinates **7 strictly bounded agents** via a deterministic LangGraph-patterned state machine (`DeterministicStateGraph` in TypeScript — zero heavy runtime bloat, full conditional edge routing, and native trace spans):

```text
[1. Orchestrator & Memory]
        │  (Jira MCP + Playwright MCP ARIA + 3-Stage Hybrid RAG + Locator Cache)
        ▼
[2. Planner Agent] ──(Optional Pause-After-Planner Gate)──▶ QA Reviews/Edits Test Cases
        │                                                            │
        └────────────────────── Approved Plan ◀──────────────────────┘
                                     │
                                     ▼
                       [3. Generator Agent]
              (Strong POM First: extends BaseSalesforcePage,
               safely auto-merges shared Page Object, thin tagged .spec)
                                     │
                                     ▼
                  [4. Triage / Failure Classifier Agent]
                    ╱                                 ╲
      PRODUCT_DEFECT                               LOCATOR_DRIFT / TIMING_FLAKE
   (allowHealing = false)                            (allowHealing = true)
            │                                                  │
            ▼                                                  ▼
   HEALER BYPASSED!                              [5. Locator & DOM/Visual Healer]
   Assertion preserved intact                    (Patches ONLY src/pages/<Object>Page.ts
   + Jira Bug Ticket drafted                      using ARIA + Bounding Boxes + Cache)
            │                                                  │
            └────────────────────────┬─────────────────────────┘
                                     ▼
                    [6. Reviewer / Guardrail Agent]
               (Audits Non-Destructive, POM Encapsulation,
                Scope Safety, Syntax -> 1-Pass Auto-Revision if REJECTED)
                                     │
                                     ▼
                       [7. Learner Agent]
          (Synthesizes Next-Release Prevention Rule -> Embeds into
           Hybrid RAG + Updates skills/salesforce-locator-skill.md)
```

### Strict Agent Boundaries
1. **Orchestrator & Memory Layer**: Coordinates all handoffs, invokes Jira MCP & Playwright MCP, queries the **3-Stage Hybrid RAG Engine** (`gemini-embedding-2` dense cosine + pure-TS BM25 lexical + Reciprocal Rank Fusion + optional Gemini semantic cross-reranker), recalls active Learner Prevention Rules, and reads/writes the **Verified Locator Cache**.
2. **Planner Agent**: Produces structured scenarios in `specs/<story>-plan.md` covering positive journeys (`@smoke`), validation rules (`@validation`), multi-persona RBAC (`@rbac`), and proactive past-release regression guards (`@preventive`).
3. **Generator Agent (Strong POM Foundations First)**:
   - Always extends `BaseSalesforcePage`.
   - If `src/pages/<Object>Page.ts` already exists, **merges new methods safely** without deleting or breaking any prior story's methods.
   - Keeps `tests/<object>/<story>.spec.ts` thin and declarative — imports `{ test, expect }` from `../../src/fixtures/salesforce.fixture` and uses **zero raw locators**.
4. **Triage / Failure Classifier Agent**: Strictly distinguishes real Salesforce regressions (`PRODUCT_DEFECT` — broken Validation Rule, Apex error, wrong business state) from test fragility (`LOCATOR_DRIFT`, `TIMING_FLAKE`).
   - **Hard Do-Not-Mask-Bugs Policy**: When `PRODUCT_DEFECT` is detected, `allowHealing` is forced to `false`. The Healer is completely bypassed, assertions are never loosened, and a structured **Jira Bug Draft** is produced.
5. **Locator & DOM/Visual Healer Agent**: Runs **only** when authorized by Triage. Inspects the Playwright MCP ARIA tree, bounding-box layout context (`ariaSnapshot({ boxes: true })`), Hybrid RAG failure memory, and Locator Cache to propose minimal, resilient locator fixes **strictly inside the affected Page Object** (`src/pages/<Object>Page.ts`). Also caches the healed locator in the Locator Cache for future stories.
6. **Reviewer / Guardrail Agent**: Mandatory PR gate before any code commits to the Universal Repository. Audits:
   - **Non-Destructive Assertions**: Blocks deleted/weakened `expect()`, `test.skip()`, `test.fixme()`, or `waitForTimeout()`.
   - **Strict POM Encapsulation**: Blocks any raw `page.locator()`, `page.getByRole()`, `page.getByLabel()`, etc. inside feature `.spec` files (`SF-POM-001`).
   - **Scope Safety**: Verifies Healer only edited the affected Page Object.
   - **Auto-Revision**: If any blocker is flagged (`REJECTED`), triggers a 1-pass auto-revision and re-audits automatically.
7. **Learner Agent**: Turns every resolved heal, triaged defect, or manually submitted production incident into a permanent **Prevention Rule** stored in Hybrid RAG (`failure_memory`) and written into `skills/salesforce-locator-skill.md` so future sprints automatically test for that class of bug before it ships.

---

## 4. One-Time Setup Guide

### Part A — Running ForceGrid Studio Locally (For QA Leads & Team)
```bash
# 1. Install dependencies
npm install

# 2. Configure local environment variables
cp .env.example .env
# Edit .env and set:
#   GEMINI_API_KEY=your_gemini_api_key
#   GEMINI_MODEL=gemini-4-hydrogen   # optional: override with gemini-4-neon on a paid key
#   SF_ENV=qa
# Optional live Jira Cloud MCP:
#   JIRA_URL=https://your-org.atlassian.net
#   JIRA_EMAIL=qa@company.com
#   JIRA_API_TOKEN=your_jira_api_token
# Optional Langfuse Cloud observability:
#   LANGFUSE_BASEURL=https://cloud.langfuse.com
#   LANGFUSE_PUBLIC_KEY=pk-lf-...
#   LANGFUSE_SECRET_KEY=sk-lf-...

# 3. Start ForceGrid Studio (Express API + React Workbench on port 3000)
npm run dev
```
Open `http://localhost:3000`.

### Part B — Downloading & Initializing the Universal Playwright Repo (Do ONCE)
1. Open the **Universal Repository** tab in ForceGrid Studio.
2. Select your team's language (**TS** or **JS**) and default environment (**DEV**, **QA**, or **UAT**).
3. Click **Download Universal Repo ZIP**, unzip it into your Git repository folder, and install dependencies:
```bash
cd forcegrid-universal-salesforce-playwright
npm install
npx playwright install chromium

# Optional: initialize official Playwright Test Agents & ReportingLabs
npm run agents:init
npm run report:init
```

### Part C — Headless Salesforce External Client App (ECA) JWT Auth Setup
Zero UI login screens, zero MFA prompts, zero SMS codes — works identically on laptops and CI runners:

1. **Generate X.509 Certificate & RSA Private Key** (per environment or shared sandbox cert):
```bash
mkdir -p certs
openssl req -x509 -sha256 -nodes -days 365 -newkey rsa:2048 \
  -keyout certs/sf_qa_private_key.pem \
  -out certs/sf_qa_public_cert.crt \
  -subj "/CN=ForceGridPlaywrightECA"
```
2. **Create External Client App in Salesforce Setup**:
   - Navigate to **Setup → External Client App Manager → New External Client App**.
   - Enable **OAuth Settings** and check **Use digital signatures**.
   - Upload `certs/sf_qa_public_cert.crt`.
   - Select OAuth Scopes: `api`, `web` *(required for `frontdoor.jsp`)*, and `refresh_token`.
   - Save and copy the **Consumer Key** (`SF_ECA_CLIENT_ID`).
   - Under **Policies**, set Permitted Users to **Admin approved users are pre-authorized** and assign a **Custom Permission Set** containing your test persona users (`System Admin`, `Sales Rep`, `Support Agent`, `Read-Only User`).
3. **Configure Multi-Environment Files**:
```bash
cp .env.dev.example .env.dev
cp .env.qa.example .env.qa
cp .env.uat.example .env.uat
```
Populate `SF_INSTANCE_URL`, `SF_ECA_CLIENT_ID`, `SF_JWT_PRIVATE_KEY_PATH` (or `SF_JWT_PRIVATE_KEY_BASE64` in CI), and your persona usernames (`SF_USERNAME_SYSTEM_ADMIN`, `SF_USERNAME_SALES_REP`, `SF_USERNAME_READ_ONLY_USER`) in each `.env.<env>` file.
4. **Mint Headless Browser Sessions per Environment**:
```bash
npm run auth:setup:qa
# Creates isolated session files:
#   .auth/qa/system-admin.json
#   .auth/qa/sales-rep.json
#   .auth/qa/read-only-user.json
```

---

## 5. End-to-End Junior QA Playbook (Jira Story → Merged PR)

Follow these 6 steps whenever a new Jira story is assigned to you:

### Step 1: Fetch or Add Your Jira Story
- Go to **Jira & MCP Explorer** in ForceGrid Studio.
- If Live Jira Cloud is configured, run a JQL query (e.g. `project = SFQA AND status = "Ready for QA"`) to pull stories live via Jira MCP.
- Or click **New Story** to enter a story key (e.g. `SFQA-108`), Salesforce Object (e.g. `Opportunity`), target release, description, and acceptance criteria.
- *(Optional)* If the story touches a brand-new custom LWC screen, capture its ARIA tree via `@playwright/mcp` (`browser_snapshot`) and paste it under **Paste ARIA YAML** so Planner & Generator ground locators directly against your real DOM.

### Step 2: Plan & Review Test Cases (Add / Edit / Remove Scenarios)
**Option A — Interactive Review in ForceGrid Studio (Recommended for Juniors):**
1. Open **7-Agent Pipeline** and select **Single Story**.
2. Choose your **Jira Story**, **Target Release**, **Environment Profile (`DEV` / `QA` / `UAT`)**, and **ECA JWT Personas**.
3. Toggle **Pause After Planner: On**.
4. Click **Automate Into Repo**.
5. The pipeline stops cleanly at the **Human-in-the-Loop QA Review Gate** and opens the **Inline Test Plan Editor**:
   - **Edit** any scenario's title, persona, native tags (`@smoke`, `@regression`, `@rbac`, `@validation`, `@preventive`), steps, or expected result.
   - **Add** extra edge-case scenarios using **+ Add Test Case**.
   - **Delete** redundant scenarios using the trash icon.
6. Click **Approve Plan & Generate Code** to resume directly into Generator → Triage → Healer → Reviewer → Learner.

**Option B — Local CLI Two-Step Plan & Edit:**
```bash
# 1. Generate editable Markdown plan at specs/sfqa-108-plan.md
npm run agent:plan -- --story=SFQA-108 --env=qa --object=Opportunity

# 2. Open specs/sfqa-108-plan.md in VS Code and add/edit/remove test cases

# 3. Generate merged POM & spec from your edited plan
npm run agent:generate -- --story=SFQA-108 --env=qa --object=Opportunity
```

### Step 3: Inspect Merged Page Object & Object-Foldered Spec
Open **Universal Repository**:
- Under **Sprint Suite & POMs**, verify:
  - `specs/<story>-plan.md` — your approved Markdown test plan.
  - `src/pages/<Object>Page.ts` — shared Page Object extending `BaseSalesforcePage` (note the contributing story keys listed in the header, confirming prior stories' methods were preserved).
  - `tests/<object>/<story>.spec.ts` — thin, declarative test spec importing `{ test, expect }` from `../../src/fixtures/salesforce.fixture` with zero raw locators and native `{ tag: [...] }`.
- Check the **POM & Locator Gate** bar at the top: it should read **Strict POM Verified** with score `100/100`.

### Step 4: Inspect Triage, Healer & Reviewer Gate Results
- **Triage & POM Healer Tab**:
  - If a locator/timing drift occurred (`LOCATOR_DRIFT` / `TIMING_FLAKE`), verify the Before/After diff patched **only** `src/pages/<Object>Page.ts` and left `.spec` assertions untouched.
  - If a genuine Salesforce bug occurred (`PRODUCT_DEFECT`), verify Healer was **Blocked**, go to **Reports & Traces**, and click **Copy Jira Bug Payload** to file the bug ticket directly with MCP evidence.
- **Reviewer Gate Tab**: Confirm all 5 checks passed (`Non-Destructive`, `POM Encapsulation`, `Scope Safety`, `Syntax Valid`, `Assertions Preserved`).

### Step 5: Sync Files to Your Git Branch & Run Locally
Copy the updated files (or download the Universal Repo ZIP when bootstrapping) into your feature branch (`git checkout -b qa/SFQA-108`), then run locally against your target sandbox:
```bash
# Refresh headless ECA JWT session for QA if expired
npm run auth:setup:qa

# Run just your story's spec
SF_ENV=qa npx playwright test --grep @SFQA-108

# Run the full object regression to confirm shared POM merge broke nothing
SF_ENV=qa npx playwright test tests/opportunity/
```

### Step 6: Open PR & Verify ReportingLabs Report
- Open `reporting-labs/index.html` to verify clean `test.step()` execution, screenshots, and ARIA snapshots.
- Push your branch (`git push origin qa/SFQA-108`) and open a Pull Request. GitHub Actions automatically runs the sharded suite and uploads ReportingLabs artifacts.

---

## 6. Batch Sprint Automation (Sprint Queue Mode)

When your team has 5–10 stories ready at the start of a sprint:
1. Go to **7-Agent Pipeline** and switch mode from **Single Story** to **Sprint Queue**.
2. Click to select all Jira stories you want to automate in the batch.
3. Choose your target **Environment Profile (`DEV` / `QA` / `UAT`)** and **Personas**.
4. Click **Run Sprint Queue (N Stories)**.
5. ForceGrid processes each story sequentially into the **same Universal Repository**, safely accumulating shared Page Object methods, updating `salesforce.fixture.ts`, appending object-foldered specs, and enriching the Locator Cache and Prevention Rules across the whole batch.

---

## 7. Command Cheat Sheet

### Multi-Environment Execution
| Task | Command |
| :--- | :--- |
| Authenticate Dev sandbox personas | `npm run auth:setup:dev` |
| Authenticate QA sandbox personas | `npm run auth:setup:qa` |
| Authenticate UAT sandbox personas | `npm run auth:setup:uat` |
| Run full suite on Dev | `npm run test:env:dev` |
| Run full suite on QA | `npm run test:env:qa` |
| Run full suite on UAT | `npm run test:env:uat` |

### Playwright Native Tag & Object Folder Filtering
| Task | Command |
| :--- | :--- |
| Run `@smoke` suite on QA | `SF_ENV=qa npm run test:smoke` |
| Run `@regression` suite on UAT | `SF_ENV=uat npm run test:regression` |
| Run `@rbac` persona checks on QA | `SF_ENV=qa npm run test:rbac` |
| Run `@preventive` release guardrails | `SF_ENV=qa npx playwright test --grep @preventive` |
| Run a single Jira story | `SF_ENV=qa npx playwright test --grep @SFQA-101` |
| Run all specs for one Salesforce Object | `SF_ENV=qa npx playwright test tests/lead/` |
| Run a single persona project | `SF_ENV=qa npx playwright test --project=chromium-sales-rep` |
| Run headed for debugging | `SF_ENV=qa npm run test:headed -- tests/lead/sfqa-101.spec.ts` |
| Run via Bun runtime | `SF_ENV=qa npm run test:bun` |

### Local 7-Agent CLI
| Task | Command |
| :--- | :--- |
| Full end-to-end story automation | `npm run agent:automate -- --story=SFQA-105 --env=qa --object=Lead` |
| Plan only (edit `specs/` before generating) | `npm run agent:plan -- --story=SFQA-105 --env=qa --object=Lead` |
| Generate from edited `specs/<story>-plan.md` | `npm run agent:generate -- --story=SFQA-105 --env=qa --object=Lead` |
| Trigger POM-scoped heal run | `npm run agent:heal -- --story=SFQA-105 --env=qa --object=Lead` |

---

## 8. Strong POM & Locator Quality Gate Rules

The **Reviewer / Guardrail Agent** and `auditPlaywrightCode()` enforce these rules automatically on every PR:

| Rule ID | Severity | Violation | Lead-QA Standard Fix |
| :--- | :--- | :--- | :--- |
| `SF-POM-001` | **Blocker** | Raw `page.locator()`, `page.getByRole()`, `page.getByLabel()`, etc. inside `tests/<object>/*.spec.ts` | Move the locator into `src/pages/<Object>Page.ts` and call a semantic POM method via `salesforce.fixture.ts` |
| `SF-POM-002` | **Blocker** | `test.skip()` or `test.fixme()` inside a feature spec | Never silence failing tests to turn CI green; triage real regressions as `PRODUCT_DEFECT` |
| `SF-PW-001` | **Blocker** | Hardcoded `page.waitForTimeout(...)` | Use web-first `await expect(locator).toBeVisible()` or `this.waitForLightningReady()` |
| `SF-PW-002` | **Blocker** | Dynamic Aura/LWC generated DOM IDs (`#123:0;a`) | Use `getByRole()`, `getByLabel()`, or `getByPlaceholder()` inside the Page Object |
| `SF-PW-003` | **Blocker** | Brittle XPath selectors (`//div[...]`, `xpath=...`) | Playwright pierces LWC Shadow DOM automatically via semantic ARIA roles |
| `SF-PW-004` | Warning | Unexact `getByRole('button', { name: 'Save' })` | Add `exact: true` to prevent strict-mode collision with `"Save & New"` |
| `SF-PW-005` | Warning | Positional `:nth-child(...)` CSS selectors | Scope inside an accessible landmark or `getByRole('dialog')` |
| `SF-PW-006` | **Blocker** | Spec file contains zero assertions or POM verification calls | Assert every Jira Acceptance Criterion via `expect(...)` or POM `expect*`/`assert*` methods |

---

## 9. ReportingLabs, Traceability & Observability

### ReportingLabs Single-File HTML Report
- Configured in `reporting-labs.config.ts` and registered in `playwright.config.ts`.
- Every run outputs a self-contained single-file interactive dashboard at `reporting-labs/index.html` (plus standard `playwright-report/`, `test-results/junit-report.xml`, and `test-results/report.json`).
- In ForceGrid Studio (**Reports & Traces**), export any run as **ReportingLabs HTML**, **JUnit XML**, or **JSON + Spans**, and inspect the **Jira AC → Spec → Prevention Guard Traceability Matrix**.

### 7-Agent Trace Waterfall & Optional Langfuse Cloud
- Every pipeline run automatically records a Langfuse-compatible `traceId` and per-agent `AgentTraceSpan` entries (`orchestrator`, `planner`, `generator`, `triage`, `healer`, `reviewer`, `learner`) showing status (`ok` / `blocked` / `rejected` / `skipped`), latency, and structured metadata — visible directly in **Reports & Traces** and **7-Agent Pipeline → Learner & Spans** with zero external setup.
- To stream traces to **Langfuse Cloud** (or self-hosted HTTPS Langfuse), simply set `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` (and optional `LANGFUSE_BASEURL`) in `.env` / `.env.<env>`. ForceGrid automatically exports trace batches non-blockingly.

### Self-Learning & 3-Stage Hybrid RAG
- Visit **Self-Learning & RAG** to:
  - Toggle active **Prevention Rules** (automatically mirrored in `skills/salesforce-locator-skill.md`).
  - Click **Teach From Past Bug** to turn any production incident into a permanent next-release test guardrail.
  - Upload custom Salesforce docs, LWC schemas, Flows, Apex validation rules, or existing Page Objects into the **3-Stage Hybrid RAG Store** (`gemini-embedding-2` + BM25 + RRF + toggleable Gemini Re-Ranker).

---

## 10. CI/CD Pipeline (GitHub Actions)

`.github/workflows/playwright-salesforce.yml` supports both automatic PR/branch runs and manual **`workflow_dispatch`** runs where QA leads pick:
- **`env`**: `dev`, `qa`, or `uat`
- **`tag`**: `all`, `@smoke`, `@regression`, `@rbac`, or `@preventive`

### Required GitHub Actions Repository Secrets
- `SF_INSTANCE_URL`
- `SF_ECA_CLIENT_ID`
- `SF_JWT_PRIVATE_KEY_BASE64` *(Base64-encoded contents of your `.pem` key: `base64 -w 0 certs/sf_qa_private_key.pem`)*
- `SF_USERNAME_SYSTEM_ADMIN`, `SF_USERNAME_SALES_REP`, `SF_USERNAME_READ_ONLY_USER`

Execution runs across **4 parallel shards** with `retryStrategy: 'isolated'` so a dirty Salesforce Lightning session never contaminates retries, and uploads `reporting-labs/`, `playwright-report/`, and `test-results/` on every run (`if: always()`).

---

## 11. Troubleshooting & Common Salesforce Pitfalls

| Symptom | Root Cause | Fix |
| :--- | :--- | :--- |
| `ECA JWT token exchange failed (400): user hasn't approved this consumer` | Persona user is not pre-authorized on the External Client App | Add the persona user to the ECA's Custom Permission Set under **ECA Manager → Policies** |
| `frontdoor.jsp` redirects to Salesforce login screen | Missing `web` OAuth scope on the External Client App | Edit ECA OAuth Settings and ensure `api`, `web`, and `refresh_token` are all enabled |
| `strict mode violation: getByRole('button', { name: 'Save' }) resolved to 2 elements` | Lightning modal contains both `"Save & New"` and `"Save"` | Always scope inside `getByRole('dialog')` and pass `{ name: 'Save', exact: true }` (or use `BaseSalesforcePage.clickModalButton`) |
| `Timeout waiting for dialog.getByRole('option', ...)` | LWC `lightning-combobox` teleports its dropdown listbox to `document.body` outside the `<section role="dialog">` | Always use `this.selectLightningCombobox(dialog, 'Label', 'Option')` from `BaseSalesforcePage` |
| Reviewer Gate rejects spec with `SF-POM-001` | A raw `page.getByRole(...)` or `page.locator(...)` was written inside `tests/<object>/*.spec.ts` | Move the locator into `src/pages/<Object>Page.ts` and call a semantic POM method from the fixture |
| Auth session expired during local testing | Salesforce sandbox session timed out | Re-run `npm run auth:setup:qa` (takes ~3 seconds via headless ECA JWT) |
