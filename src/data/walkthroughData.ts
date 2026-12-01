import { SfEnvProfile } from '../types/forcegrid';
import { WorkspaceTab } from '../components/Sidebar';

export type WalkthroughPlane = 'Web Studio' | 'VS Code & CI' | 'Both Planes';

export interface WalkthroughChapter {
  id: string;
  index: number;
  title: string;
  shortTitle: string;
  plane: WalkthroughPlane;
  durationSec: number;
  targetTab: WorkspaceTab;
  dockTip: string;
  summary: string;
  whyItMatters: string;
  keyPoints: string[];
  actionLabel: string;
  actionType: 'navigate' | 'export_zip';
  cliSnippet?: {
    label: string;
    command: string;
  };
  visualStage: {
    leftLabel: string;
    leftItems: string[];
    arrowLabel: string;
    rightLabel: string;
    rightItems: string[];
    highlightNote: string;
  };
}

export interface EnvProfileGuide {
  profile: SfEnvProfile;
  filename: string;
  runCommand: string;
  smokeCommand: string;
  description: string;
  template: string;
}

export interface SetupChecklistStep {
  id: string;
  stage: 'VS Code Local' | 'CI / GitHub Actions';
  title: string;
  detail: string;
  command?: string;
}

export const WALKTHROUGH_CHAPTERS: WalkthroughChapter[] = [
  {
    id: 'two-planes',
    index: 1,
    title: 'Web Studio vs. Downloaded ZIP: Why Both Exist',
    shortTitle: 'Two-Plane Model',
    plane: 'Both Planes',
    durationSec: 12,
    targetTab: 'walkthrough',
    dockTip:
      'Use ForceGrid Web Studio to author, merge, and heal code with AI; use the downloaded ZIP in VS Code & CI to run real Chromium tests against Salesforce.',
    summary:
      'ForceGrid separates AI test authoring from live Salesforce execution. You design, generate, and self-heal inside this Web Studio, then run real Playwright browsers against your firewalled Dev, QA, and UAT orgs from the downloaded Universal Repository in VS Code or CI.',
    whyItMatters:
      'Hosted web previews do not have access to your corporate VPN, Salesforce IP allowlists, or private ECA JWT .pem certificates. Keeping execution in VS Code and private CI runners protects your credentials while giving you full local debugging.',
    keyPoints: [
      'Web Studio = AI Control Plane (Jira intake, 7-agent pipeline, POM auto-merge, simulated healing diffs).',
      'Universal Repo ZIP = Real Playwright Execution Plane (VS Code + Git + GitHub Actions CI).',
      'You only initialize the Universal Repo once—future Jira stories safely merge into the same codebase.',
    ],
    actionLabel: 'Inspect Universal Repo',
    actionType: 'navigate',
    visualStage: {
      leftLabel: 'ForceGrid Web Studio (Browser)',
      leftItems: [
        'Pull Jira stories & LWC snapshots',
        'Run 7 bounded AI agents',
        'Auto-merge shared Page Objects',
        'Preview DOM/Visual healing diffs',
      ],
      arrowLabel: 'Export ZIP / Sync Git',
      rightLabel: 'VS Code & CI (Real Execution)',
      rightItems: [
        'Hold .env.dev / .env.qa / .env.uat locally',
        'Authenticate via Salesforce ECA JWT',
        'Launch real Chromium against Sandboxes',
        'Gate Pull Requests in GitHub Actions',
      ],
      highlightNote:
        'Recommended path: Author in Web Studio -> Validate in Local VS Code -> Automate nightly & PR runs in CI.',
    },
  },
  {
    id: 'jira-mcp',
    index: 2,
    title: 'Pull a Jira Story & Capture LWC DOM Context',
    shortTitle: 'Jira & MCP Intake',
    plane: 'Web Studio',
    durationSec: 11,
    targetTab: 'mcp',
    dockTip:
      'In Jira & MCP Explorer, pick any Salesforce story or add a new story—ForceGrid pairs its acceptance criteria with real Lightning Web Component ARIA snapshots.',
    summary:
      'Start by selecting a Jira story from the Salesforce backlog (either via the built-in Sandbox or your live Jira Cloud MCP bridge). ForceGrid binds each story to target Salesforce objects, personas, and LWC accessibility trees.',
    whyItMatters:
      'AI agents avoid brittle CSS selectors only when grounded in real Lightning Web Component ARIA roles, Shadow DOM boundaries, and your team’s acceptance criteria.',
    keyPoints: [
      'Use Jira & MCP Explorer to inspect stories, acceptance criteria, and RBAC personas.',
      'Add custom sprint stories or paste captured Playwright ARIA snapshots from your org.',
      'No separate framework is generated per story—every story targets the same Universal Repo.',
    ],
    actionLabel: 'Open Jira & MCP Explorer',
    actionType: 'navigate',
    visualStage: {
      leftLabel: 'Jira Story & Acceptance Criteria',
      leftItems: [
        'Story key & target release (e.g. SFQA-101)',
        'Salesforce object scope (Lead, Opportunity)',
        'Personas: Admin, Sales Rep, Read-Only',
      ],
      arrowLabel: 'MCP Grounding',
      rightLabel: 'Playwright LWC ARIA Context',
      rightItems: [
        'Lightning combobox & modal roles',
        'Verified Shadow DOM boundaries',
        'Ready for Planner & Generator agents',
      ],
      highlightNote:
        'Live Jira Cloud is optional—configure JIRA_URL, JIRA_EMAIL, and JIRA_API_TOKEN in the ForceGrid server environment when ready.',
    },
  },
  {
    id: 'seven-agent-pipeline',
    index: 3,
    title: 'Run the 7-Agent Pipeline & DOM/Visual Healer',
    shortTitle: '7-Agent Pipeline',
    plane: 'Web Studio',
    durationSec: 13,
    targetTab: 'orchestrator',
    dockTip:
      'Here in 7-Agent Pipeline, watch Orchestrator, Planner, Generator, Triage, DOM/Visual Healer, Reviewer Guardrail, and Learner collaborate in real time.',
    summary:
      'Click Automate Into Repo to execute the bounded 7-agent state graph. Triage separates real Salesforce defects from locator drift, the DOM/Visual Healer patches only the affected Page Object, and the Reviewer enforces strict POM guardrails.',
    whyItMatters:
      'Do-Not-Mask-Bugs protection guarantees the Healer never weakens business assertions to turn a red build green—real application defects are surfaced cleanly instead of hidden.',
    keyPoints: [
      'Inspect the Triage tab to verify whether a failure is test fragility or a real product defect.',
      'Open the DOM/Visual Healer tab to review before/after element snapshots and locator fix reasoning.',
      'Queue multiple sprint stories at once to merge new methods into shared Page Objects safely.',
    ],
    actionLabel: 'Open 7-Agent Pipeline',
    actionType: 'navigate',
    visualStage: {
      leftLabel: 'Authoring & Verification Agents',
      leftItems: [
        '1. Orchestrator + RAG Memory Recall',
        '2. Planner (tagged @smoke / @regression / @rbac)',
        '3. Generator (safe POM method auto-merge)',
      ],
      arrowLabel: 'Guarded Self-Healing',
      rightLabel: 'Triage, Healer & Guardrail',
      rightItems: [
        '4. Triage (Product Defect vs. Fragility)',
        '5. DOM/Visual Healer (POM-scoped patch only)',
        '6. Reviewer Guardrail + 7. Learner',
      ],
      highlightNote:
        'All generated specs import custom fixtures and extend BaseSalesforcePage—zero hardcoded waits or raw test locators.',
    },
  },
  {
    id: 'download-zip',
    index: 4,
    title: 'Inspect & Download the Universal Repository ZIP',
    shortTitle: 'Download Repo ZIP',
    plane: 'Web Studio',
    durationSec: 11,
    targetTab: 'framework',
    dockTip:
      'Universal Repository holds your complete Playwright TypeScript/JavaScript project—download the ZIP once to initialize Git, then sync updated files as new stories are added.',
    summary:
      'Switch to Universal Repository to browse the live file tree, inspect merged Page Objects and Playwright specs, review the POM Lint Audit score, and click Download Universal Repo ZIP.',
    whyItMatters:
      'The ZIP contains a complete, self-contained Playwright repository—including playwright.config.ts, multi-env loader, BaseSalesforcePage, shared Page Objects, tagged specs, .env.example, and GitHub Actions CI workflows.',
    keyPoints: [
      'Download once to bootstrap your Git repository in VS Code.',
      'After automating new sprint stories in ForceGrid, re-export and merge only the updated page objects and specs.',
      'Toggle TypeScript or JavaScript and switch default Dev / QA / UAT profiles before downloading.',
    ],
    actionLabel: 'Download Universal Repo ZIP',
    actionType: 'export_zip',
    visualStage: {
      leftLabel: 'Inside the Downloaded ZIP',
      leftItems: [
        'src/pages/BaseSalesforcePage.ts + Object POMs',
        'src/fixtures/salesforce.fixture.ts',
        'tests/<object>/<story>.spec.ts',
      ],
      arrowLabel: 'Unzip & Commit',
      rightLabel: 'Config, Env & CI Ready',
      rightItems: [
        'playwright.config.ts (Dev / QA / UAT loader)',
        '.env.example & .gitignore (secrets excluded)',
        '.github/workflows/playwright-ci.yml',
      ],
      highlightNote:
        'Never commit real .env files—the included .gitignore already blocks .env.dev, .env.qa, .env.uat, and certs/.',
    },
  },
  {
    id: 'vscode-env-setup',
    index: 5,
    title: 'Open in VS Code & Add .env.dev / .env.qa / .env.uat',
    shortTitle: 'VS Code & .env Setup',
    plane: 'VS Code & CI',
    durationSec: 13,
    targetTab: 'walkthrough',
    dockTip:
      'Unzip the repo locally, open the folder in VS Code, copy .env.example into .env.qa (or .env.dev / .env.uat), and point SF_JWT_PRIVATE_KEY_PATH to your local PEM key.',
    summary:
      'Unzip the downloaded repository on your laptop and open it in VS Code. Create .env.dev, .env.qa, and .env.uat in the project root next to playwright.config.ts using the template below—never paste private Salesforce credentials into any web UI.',
    whyItMatters:
      'Separating Dev, QA, and UAT into dedicated env files lets every QA engineer run the exact same Playwright suite against any sandbox simply by changing the npm script.',
    keyPoints: [
      'Place .env.dev, .env.qa, and .env.uat in the unzipped repo root (next to package.json).',
      'Store your Salesforce External Client App private key at ./certs/sf_private_key.pem.',
      'Keep Web Studio server variables (optional Jira Cloud / Langfuse) separate on the ForceGrid host.',
    ],
    actionLabel: 'Jump to .env Templates Below',
    actionType: 'navigate',
    cliSnippet: {
      label: 'VS Code Terminal — Initialize Repo & QA Env',
      command:
        'unzip forcegrid-universal-salesforce-playwright-qa.zip -d forcegrid-sf-tests && cd forcegrid-sf-tests && cp .env.example .env.qa',
    },
    visualStage: {
      leftLabel: 'Unzipped Project Root in VS Code',
      leftItems: [
        'playwright.config.ts',
        '.env.dev  /  .env.qa  /  .env.uat  (local only)',
        'certs/sf_private_key.pem  (gitignored)',
      ],
      arrowLabel: 'Loaded at Runtime',
      rightLabel: 'Multi-Env Profile Resolution',
      rightItems: [
        'SF_ENV=qa loads .env.qa automatically',
        'Persona usernames map to RBAC fixtures',
        'Zero secrets stored in browser or Git',
      ],
      highlightNote:
        'Scroll down to the .env Profile Guide section to copy ready-made templates for Dev, QA, and UAT in one click.',
    },
  },
  {
    id: 'run-local-and-ci',
    index: 6,
    title: 'Run Real Playwright Tests in VS Code, Then Promote to CI',
    shortTitle: 'Run Local & CI',
    plane: 'VS Code & CI',
    durationSec: 12,
    targetTab: 'reports',
    dockTip:
      'Run npm run test:qa locally in VS Code to watch real Chromium execute against Salesforce, then add the same env variables to GitHub Actions Secrets for automated CI.',
    summary:
      'Install dependencies and Chromium once in VS Code, execute tagged suites (@smoke, @regression, @rbac) against your live QA sandbox, inspect Playwright HTML reports, and then wire the same environment variables into GitHub Actions Secrets.',
    whyItMatters:
      'Validating locally in VS Code first gives you instant headed-browser debugging and Playwright Trace Viewer; promoting to CI turns your suite into an automated release gate.',
    keyPoints: [
      'Run npm install && npx playwright install chromium once per workstation.',
      'Use npm run test:qa or npx playwright test --grep @smoke to filter tests in seconds.',
      'Add SF_ECA_CLIENT_ID, persona usernames, and SF_JWT_PRIVATE_KEY to GitHub Actions Secrets for CI.',
    ],
    actionLabel: 'View Reports & Trace Spans',
    actionType: 'navigate',
    cliSnippet: {
      label: 'VS Code Terminal — Install & Run QA Smoke Suite',
      command:
        'npm install && npx playwright install chromium && SF_ENV=qa npx playwright test --grep @smoke --headed',
    },
    visualStage: {
      leftLabel: 'Step A — Local VS Code Execution',
      leftItems: [
        'npm run test:dev  |  test:qa  |  test:uat',
        'Headed Chromium + Playwright Trace Viewer',
        'Verify POM locators against live org',
      ],
      arrowLabel: 'git push',
      rightLabel: 'Step B — GitHub Actions CI',
      rightItems: [
        'Triggers on Pull Request & nightly cron',
        'Injects secrets from GitHub Repo Secrets',
        'Uploads HTML report & trace artifacts',
      ],
      highlightNote:
        'When a Salesforce seasonal release breaks a locator in CI, feed the snapshot back into ForceGrid’s 7-Agent Pipeline to heal the Page Object cleanly.',
    },
  },
];

export const ENV_PROFILE_GUIDES: Record<SfEnvProfile, EnvProfileGuide> = {
  dev: {
    profile: 'dev',
    filename: '.env.dev',
    runCommand: 'npm run test:dev',
    smokeCommand: 'SF_ENV=dev npx playwright test --grep @smoke',
    description:
      'Points Playwright to your Developer Sandbox for rapid feature validation during active sprint builds.',
    template: `# Place this file at the root of your unzipped ForceGrid repo in VS Code (never commit to Git)
SF_ENV=dev
SF_LOGIN_URL=https://test.salesforce.com
SF_INSTANCE_URL=https://your-org--dev.sandbox.my.salesforce.com
SF_ECA_CLIENT_ID=<your_dev_external_client_app_consumer_key>
SF_JWT_PRIVATE_KEY_PATH=./certs/sf_private_key.pem

# Salesforce RBAC Persona Usernames (Dev Sandbox)
SF_USERNAME_SYSTEM_ADMIN=qa.admin@company.com.dev
SF_USERNAME_SALES_REP=qa.salesrep@company.com.dev
SF_USERNAME_SUPPORT_AGENT=qa.support@company.com.dev
SF_USERNAME_READ_ONLY_USER=qa.readonly@company.com.dev`,
  },
  qa: {
    profile: 'qa',
    filename: '.env.qa',
    runCommand: 'npm run test:qa',
    smokeCommand: 'SF_ENV=qa npx playwright test --grep @smoke',
    description:
      'Primary QA integration sandbox used for full @regression, @rbac, and PR verification runs.',
    template: `# Place this file at the root of your unzipped ForceGrid repo in VS Code (never commit to Git)
SF_ENV=qa
SF_LOGIN_URL=https://test.salesforce.com
SF_INSTANCE_URL=https://your-org--qa.sandbox.my.salesforce.com
SF_ECA_CLIENT_ID=<your_qa_external_client_app_consumer_key>
SF_JWT_PRIVATE_KEY_PATH=./certs/sf_private_key.pem

# Salesforce RBAC Persona Usernames (QA Sandbox)
SF_USERNAME_SYSTEM_ADMIN=qa.admin@company.com.qa
SF_USERNAME_SALES_REP=qa.salesrep@company.com.qa
SF_USERNAME_SUPPORT_AGENT=qa.support@company.com.qa
SF_USERNAME_READ_ONLY_USER=qa.readonly@company.com.qa`,
  },
  uat: {
    profile: 'uat',
    filename: '.env.uat',
    runCommand: 'npm run test:uat',
    smokeCommand: 'SF_ENV=uat npx playwright test --grep @smoke',
    description:
      'Pre-production Full Copy UAT sandbox for release sign-off and Salesforce seasonal upgrade checks.',
    template: `# Place this file at the root of your unzipped ForceGrid repo in VS Code (never commit to Git)
SF_ENV=uat
SF_LOGIN_URL=https://test.salesforce.com
SF_INSTANCE_URL=https://your-org--uat.sandbox.my.salesforce.com
SF_ECA_CLIENT_ID=<your_uat_external_client_app_consumer_key>
SF_JWT_PRIVATE_KEY_PATH=./certs/sf_private_key.pem

# Salesforce RBAC Persona Usernames (UAT Sandbox)
SF_USERNAME_SYSTEM_ADMIN=qa.admin@company.com.uat
SF_USERNAME_SALES_REP=qa.salesrep@company.com.uat
SF_USERNAME_SUPPORT_AGENT=qa.support@company.com.uat
SF_USERNAME_READ_ONLY_USER=qa.readonly@company.com.uat`,
  },
};

export const SETUP_CHECKLIST_STEPS: SetupChecklistStep[] = [
  {
    id: 'export-zip',
    stage: 'VS Code Local',
    title: 'Download the Universal Repo ZIP from ForceGrid',
    detail:
      'Export once after automating your first story (or anytime you want the latest merged Page Objects and specs).',
  },
  {
    id: 'unzip-open-vscode',
    stage: 'VS Code Local',
    title: 'Unzip the repository and open it in VS Code',
    detail:
      'Extract to a clean local workspace folder and open it in VS Code (or Cursor / IntelliJ).',
    command:
      'unzip forcegrid-universal-salesforce-playwright-qa.zip -d forcegrid-sf-tests && code forcegrid-sf-tests',
  },
  {
    id: 'install-playwright',
    stage: 'VS Code Local',
    title: 'Install Node dependencies and Chromium browser',
    detail:
      'Runs once per laptop to install Playwright, TypeScript, and the headless/headed Chromium binary.',
    command: 'npm install && npx playwright install chromium',
  },
  {
    id: 'create-env-files',
    stage: 'VS Code Local',
    title: 'Create .env.dev, .env.qa, or .env.uat and place your JWT key',
    detail:
      'Copy .env.example to .env.qa in the project root, fill in your Salesforce Sandbox ECA Client ID & persona usernames, and drop your PEM certificate in ./certs/sf_private_key.pem.',
    command: 'cp .env.example .env.qa && mkdir -p certs',
  },
  {
    id: 'run-smoke-local',
    stage: 'VS Code Local',
    title: 'Run your first real @smoke test locally in headed mode',
    detail:
      'Watch real Chromium authenticate to your Salesforce sandbox and execute the POM-scoped spec end to end.',
    command: 'SF_ENV=qa npx playwright test --grep @smoke --headed',
  },
  {
    id: 'push-git',
    stage: 'CI / GitHub Actions',
    title: 'Commit and push the Universal Repo to GitHub / GitLab',
    detail:
      'Verify git status shows zero .env.* or certs/*.pem files before pushing your repository.',
    command: 'git init && git add . && git status && git commit -m "chore: bootstrap ForceGrid universal Playwright suite"',
  },
  {
    id: 'configure-ci-secrets',
    stage: 'CI / GitHub Actions',
    title: 'Add Salesforce secrets in GitHub Actions and run CI',
    detail:
      'In GitHub Repository Settings -> Secrets and variables -> Actions, add SF_ECA_CLIENT_ID, SF_JWT_PRIVATE_KEY, and persona usernames. The bundled .github/workflows/playwright-ci.yml handles the rest.',
    command: 'npx playwright test --grep @regression --reporter=html',
  },
];
