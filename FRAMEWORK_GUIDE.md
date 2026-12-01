# ForceGrid — Salesforce Playwright Multi-Agent Framework & Junior QA Playbook

This guide is the complete onboarding and operating manual for **ForceGrid**, a self-learning multi-agent Playwright (TypeScript / JavaScript) automation framework for Salesforce Lightning using **Official Playwright Test Agents**, **External Client App (ECA) OAuth 2.0 JWT Bearer headless login**, **Jira MCP**, **Playwright MCP**, a **3-Stage Hybrid RAG Engine**, and **ReportingLabs** reporting.

---

## 1. Quick File Map — Where Everything Lives

> **Note for Juniors:** Playwright uses **`playwright.config.ts`** (or `playwright.config.js`), not `playwrightconfig.json`. All test runner settings, browser projects, personas, isolated retries, and ReportingLabs reporter bindings live there.

| What You Are Looking For | Exact Path (Exported Framework ZIP) | Purpose |
| :--- | :--- | :--- |
| **Executable Test Specs** | `tests/<story-key>.spec.ts` (or `.js`) | Actual Playwright tests run by `npx playwright test` (e.g. `tests/sfqa-101.spec.ts`) |
| **Official Agent Seed Test** | `tests/seed.spec.ts` (or `.js`) | Bootstraps an authenticated Lightning home session before Playwright Agents explore |
| **Editable Test Plan (Markdown)** | `specs/<story-key>-plan.md` | Human-readable test plan & test cases created by Planner — **edit here to add/remove cases** |
| **Playwright Configuration** | `playwright.config.ts` (or `.js`) | Browser projects, persona `storageState`, `retryStrategy: 'isolated'`, reporters |
| **ReportingLabs Config** | `reporting-labs.config.ts` (or `.js`) | Single-file HTML report branding, dark theme, metadata (`reporting-labs/index.html`) |
| **MCP Servers Config** | `mcp.json` | Connects `@playwright/mcp` and Atlassian Jira MCP |
| **Page Object Models (POMs)** | `src/pages/<Object>Page.ts` (or `.js`) | Object-specific Salesforce Lightning actions (`LeadPage.ts`, `AccountPage.ts`, etc.) |
| **Role-Based LWC Helpers** | `src/utils/salesforce-locators.ts` | Shadow DOM helpers (`selectLightningCombobox`, `clickModalButton`, `expectLightningToast`) |
| **Headless ECA JWT Auth** | `src/auth/sf-jwt-auth.ts` & `src/auth/auth.setup.ts` | RS256 JWT token exchange + `frontdoor.jsp` login saving `.auth/<persona>.json` |
| **SObject REST Data Factory** | `src/api/sobject-data-factory.ts` | Fast API seeding & teardown (`createRecord` / `cleanupAll`) using the JWT token |
| **Salesforce Locator Skills** | `skills/salesforce-locator-skill.md` | Role-based locator rules + all active Learner Agent prevention guardrails |
| **Playwright Agent Prompts** | `.github/agents/forcegrid-playwright-agents.md` | Official `init-agents` role definitions (Planner, Generator, Healer, Learner) |
| **ECA & ReportingLabs Setup** | `docs/EXTERNAL_CLIENT_APP_SETUP.md` | X.509 cert generation & Salesforce Setup checklist |
| **GitHub Actions CI** | `.github/workflows/playwright-salesforce.yml` | 4-way sharded CI run + ReportingLabs artifact upload |
| **Multi-Agent CLI Runner** | `agents/orchestrator-cli.ts` | Standalone Gemini orchestrator CLI entrypoint |
| **Workbench Persistent Data** | `.forcegrid-data/store.json` *(Studio repo)* | Local disk store for RAG embeddings, Prevention Rules, Jira backlog, and run history |

---

## 2. End-to-End Junior QA Workflow (From Jira Story to Passing Report)

Follow these **7 steps** whenever you are assigned a new Salesforce Jira story (for example, `SFQA-205`).

### Step 1 — Fetch or Register Your Jira Story
1. Open **ForceGrid Studio** (`http://localhost:3000`) and click **Jira & MCP Explorer** in the left sidebar.
2. **If connected to live Jira Cloud** (`JIRA_URL`, `JIRA_EMAIL`, and `JIRA_API_TOKEN` configured in `.env`):
   - Enter your JQL in the query bar (e.g. `key = SFQA-205` or `project = SFQA AND status = "Ready for QA"`) and click **Query JQL**.
3. **If using the local sandbox backlog**:
   - Click **New Story**, enter the Jira Key (`SFQA-205`), Salesforce Object (e.g. `Opportunity`), Target Release (e.g. `Winter '27`), Description, and one Acceptance Criterion per line, then save.
4. *(Optional — Best Accuracy for Custom LWC Pages)* Capture your sandbox page's real accessibility tree using `@playwright/mcp` (`browser_snapshot`), click **Paste ARIA YAML** on the right side of **Jira & MCP Explorer**, and link it to your story.

### Step 2 — Run the 5-Agent Orchestrator Pipeline
1. Open **Orchestrator Pipeline** (or click **Automate SFQA-205** directly from Jira Explorer).
2. Confirm your run settings:
   - **Jira Story**: Select `SFQA-205`.
   - **Target Release**: Pick the release you are validating (e.g. `Summer '26` or `Winter '27`).
   - **Output**: Pick **TS** (recommended) or **JS**.
   - **ECA Auth Target**: Pick **Sandbox** (`test.salesforce.com`) or **Prod** (`login.salesforce.com`).
   - **ECA JWT Personas**: Toggle the Salesforce profiles required by the story (e.g. `System Admin`, `Sales Rep`, `Read-Only User`).
   - **Gemini Re-Ranker**: Keep **On** for maximum Hybrid RAG precision.
3. Click **Run Agent Pipeline**. Watch all 5 agents execute automatically:
   1. **Orchestrator**: Fetches Jira ACs, runs Playwright MCP `browser_snapshot`, queries the 3-Stage Hybrid RAG (`gemini-embedding-2` + BM25 RRF + Gemini Re-Ranker), and recalls active **Learner Prevention Rules**.
   2. **Planner**: Generates the test plan (`specs/sfqa-205-plan.md`), automatically injecting preventive regression tests from previous releases.
   3. **Generator**: Writes the Page Object (`src/pages/<Object>Page.ts`) and spec (`tests/sfqa-205.spec.ts`), then runs the **Salesforce Locator Quality Gate Linter**.
   4. **Healer**: Verifies the spec, patches locator/timing drift with a side-by-side diff, or flags a genuine Salesforce product bug without weakening assertions.
   5. **Learner**: Distills any resolved failure into a new permanent **Prevention Rule** in Hybrid RAG so future sprints never hit the same issue.

### Step 3 — Review, Add, or Remove Test Cases in the Plan
Where do you edit test cases?
- **In ForceGrid Studio**: Review the generated scenarios in **Orchestrator Pipeline → Test Plan & Guards**. If an acceptance criterion was missing or changed, update the Jira story ACs in **Jira & MCP Explorer** and re-run.
- **In Your Local Repository (Official Playwright Test Agents Workflow)**:
  1. Open **`specs/<story-key>-plan.md`** in VS Code / Cursor.
  2. To **add a test case**: Add a new numbered `### N. [TC-0N] ...` block with Persona, Steps, Expected Result, and Role-Based Locators.
  3. To **remove a test case**: Delete that section from `specs/<story-key>-plan.md` and remove the corresponding `test(...)` block in `tests/<story-key>.spec.ts`.
  4. To **regenerate code from your edited Markdown plan** locally using Playwright's official Generator Agent:
     ```bash
     npx playwright init-agents --loop=vscode   # one-time setup in your repo
     ```
     Then ask the Playwright `generator` agent in your IDE to sync `tests/<story-key>.spec.ts` with `specs/<story-key>-plan.md`.

### Step 4 — Download & Set Up the Framework Locally
1. In ForceGrid Studio, open **Generated Framework**, verify the **Salesforce Locator Quality Gate** passed (zero `waitForTimeout`, zero dynamic Aura IDs, zero XPath), and click **Download Framework ZIP**.
2. Unzip the repo into your local folder and install dependencies:
   ```bash
   npm install
   npx playwright install chromium
   ```
3. Configure Salesforce External Client App (ECA) headless login:
   - Follow `docs/EXTERNAL_CLIENT_APP_SETUP.md` to create/attach your X.509 certificate (`certs/sf_private_key.pem`) to your Salesforce External Client App with `api` + `web` OAuth scopes and a pre-authorized Custom Permission Set.
   - Copy `.env.example` to `.env` and set:
     ```env
     SF_LOGIN_URL=https://test.salesforce.com
     SF_ECA_CLIENT_ID=<your-eca-consumer-key>
     SF_JWT_PRIVATE_KEY_PATH=./certs/sf_private_key.pem
     SF_USERNAME_SYSTEM_ADMIN=qa.admin@company.com.sandbox
     SF_USERNAME_SALES_REP=qa.salesrep@company.com.sandbox
     SF_USERNAME_READ_ONLY_USER=qa.readonly@company.com.sandbox
     GEMINI_API_KEY=<your-gemini-key>
     ```

### Step 5 — Authenticate Headlessly & Execute Tests
Run these commands from the root of the unzipped framework:

```bash
# 1. Mint headless per-persona storageState (.auth/*.json) via ECA JWT + frontdoor.jsp
npm run auth:setup

# 2. Run the entire test suite (generates ReportingLabs HTML + JUnit + JSON reports)
npm test

# 3. Run ONLY your story's spec file
npx playwright test tests/sfqa-101.spec.ts

# 4. Run for a single Salesforce Persona project (from playwright.config.ts)
npx playwright test --project=chromium-sales-rep

# 5. Debug visually in headed mode with Playwright Inspector
npx playwright test tests/sfqa-101.spec.ts --headed --debug

# 6. Run using Bun (latest Playwright native Bun support)
npm run test:bun
```

### Step 6 — View Reports (ReportingLabs + Traceability)
- **Local Single-File ReportingLabs Report**: After `npm test`, open **`reporting-labs/index.html`** directly in your browser (shareable in Slack or CI artifacts with zero server required).
- **Standard Playwright Trace Viewer**: Run `npm run report:open` to inspect traces, screenshots, and videos captured on first retry.
- **In ForceGrid Studio**: Open **Execution Reports** to inspect the **Jira AC → Test Case → Prevention Rule Traceability Matrix**, inspect Healer diffs, copy **Jira Bug Payloads** for genuine Salesforce defects, or export **ReportingLabs HTML**, **JUnit XML**, and **JSON**.

### Step 7 — Feed Production Bugs Back Into the Self-Learning Model
Whenever QA or Support discovers an escaped bug in any Salesforce release:
1. Open **Self-Learning & RAG → Self-Learning Prevention Rules**.
2. Click **Teach From Past Bug** and enter the Bug ID, Salesforce Object, Release, Summary, and optional stack trace/fix.
3. The **Learner Agent** immediately distills a new Prevention Rule, embeds it with `gemini-embedding-2`, and injects it into every future Planner & Generator run automatically.

---

## 3. Golden Rules for Juniors Writing or Editing Salesforce Specs

1. **Role-Based Locators First**: Always use `page.getByRole(...)`, `page.getByLabel(...)`, and `page.getByPlaceholder(...)`. Playwright pierces open LWC Shadow DOM automatically — never write XPath or Aura IDs (`#123:0;a`).
2. **Exact Modal Scoping**: Salesforce modals often have both `"Save"` and `"Save & New"`. Always write:
   ```ts
   await page.getByRole('dialog', { name: 'Convert Lead' })
     .getByRole('button', { name: 'Save', exact: true })
     .click();
   ```
3. **Teleported Lightning Comboboxes**: Click the combobox inside the modal, then select the option at page level (`selectLightningCombobox` in `src/utils/salesforce-locators.ts`).
4. **No `waitForTimeout`**: Always use web-first assertions (`await expect(locator).toBeVisible()`, `await expect(page.getByRole(...)).toMatchAriaSnapshot(...)`) or `waitForLightningReady(page)`.
5. **Seed Data via API, Never UI**: Use `SObjectDataFactory.createRecord(...)` in `beforeEach` and `cleanupAll()` in `afterEach` so tests stay fast and isolated.
6. **Never Mask Real Product Bugs**: If a Validation Rule or Apex Trigger stops firing, do not relax the `expect(...)` assertion — file the drafted Jira Bug ticket instead.
