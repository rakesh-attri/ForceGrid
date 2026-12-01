import fs from 'fs';
import path from 'path';
import {
  GeneratedFile,
  JiraStory,
  LintAudit,
  LintIssue,
  PreventionRule,
  SalesforceEnv,
  SalesforcePersona,
  TargetLanguage,
  TestPlan,
} from '../types/forcegrid.ts';

function readFrameworkGuide(): string {
  try {
    const guidePath = path.resolve(process.cwd(), 'FRAMEWORK_GUIDE.md');
    if (guidePath.startsWith(process.cwd() + path.sep) && fs.existsSync(guidePath)) {
      return fs.readFileSync(guidePath, 'utf8');
    }
  } catch {
    // Fallback below
  }
  return '# ForceGrid Framework Guide\nSee docs/EXTERNAL_CLIENT_APP_SETUP.md and specs/ for test plans.';
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function toPascal(value: string): string {
  const firstObj = value.split('/')[0].trim();
  return firstObj
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join('');
}

export function auditPlaywrightCode(files: GeneratedFile[]): LintAudit {
  const codeFiles = files.filter((f) => f.category === 'spec' || f.category === 'pom');
  const issues: LintIssue[] = [];
  let roleLocatorCount = 0;

  for (const file of codeFiles) {
    const lines = file.content.split('\n');
    let hasExpect = false;

    lines.forEach((line, index) => {
      const lineNum = index + 1;
      const trimmed = line.trim();

      if (
        trimmed.includes('getByRole(') ||
        trimmed.includes('getByLabel(') ||
        trimmed.includes('getByPlaceholder(') ||
        trimmed.includes('toMatchAriaSnapshot(')
      ) {
        roleLocatorCount += 1;
      }
      if (trimmed.includes('expect(')) {
        hasExpect = true;
      }
      if (/waitForTimeout\s*\(/.test(trimmed)) {
        issues.push({
          ruleId: 'SF-PW-001',
          severity: 'error',
          file: file.path,
          line: lineNum,
          snippet: trimmed,
          message: 'Hardcoded waitForTimeout detected.',
          recommendation:
            'Replace with web-first assertions like await expect(locator).toBeVisible() or waitForLightningReady().',
        });
      }
      if (/['"`]#\d+:\d+;a['"`]|locator\(['"`]#\d+/.test(trimmed)) {
        issues.push({
          ruleId: 'SF-PW-002',
          severity: 'error',
          file: file.path,
          line: lineNum,
          snippet: trimmed,
          message: 'Dynamic Salesforce Aura/LWC generated DOM ID detected.',
          recommendation: 'Use Playwright role-based or label-based locators (getByRole / getByLabel).',
        });
      }
      if (/locator\(\s*['"`]\/\//.test(trimmed) || /xpath=/i.test(trimmed)) {
        issues.push({
          ruleId: 'SF-PW-003',
          severity: 'error',
          file: file.path,
          line: lineNum,
          snippet: trimmed,
          message: 'Brittle XPath selector detected.',
          recommendation: 'Playwright pierces LWC Shadow DOM via getByRole/getByLabel without XPath.',
        });
      }
      if (/getByRole\(\s*['"`]button['"`]\s*,\s*\{\s*name:\s*['"`]Save['"`]\s*\}\s*\)/.test(trimmed)) {
        issues.push({
          ruleId: 'SF-PW-004',
          severity: 'warning',
          file: file.path,
          line: lineNum,
          snippet: trimmed,
          message: 'Unexact "Save" button locator risks strict-mode collision with "Save & New".',
          recommendation: "Add exact: true -> getByRole('button', { name: 'Save', exact: true }).",
        });
      }
      if (/:nth-child\(/.test(trimmed)) {
        issues.push({
          ruleId: 'SF-PW-005',
          severity: 'warning',
          file: file.path,
          line: lineNum,
          snippet: trimmed,
          message: 'Positional CSS :nth-child selector breaks on Salesforce Lightning layout changes.',
          recommendation: 'Scope via accessible landmark or dialog role instead of DOM position.',
        });
      }
    });

    if (file.category === 'spec' && !file.path.endsWith(`seed.spec.ts`) && !file.path.endsWith(`seed.spec.js`) && !hasExpect) {
      issues.push({
        ruleId: 'SF-PW-006',
        severity: 'error',
        file: file.path,
        line: 1,
        snippet: file.path,
        message: 'Test spec contains no web-first expect() assertions.',
        recommendation: 'Add Playwright expect(...) or toMatchAriaSnapshot() assertions for every acceptance criterion.',
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const score = Math.max(0, 100 - errorCount * 20 - warningCount * 8);

  return {
    passed: errorCount === 0,
    score,
    checkedFiles: codeFiles.length,
    roleLocatorCount,
    issues,
  };
}

function buildMarkdownTestPlan(story: JiraStory, testPlan?: TestPlan): string {
  const cases = testPlan?.testCases ?? [];
  return `# Playwright Test Plan — ${story.key}: ${story.summary}

> Generated by ForceGrid **Planner Agent** following official [Playwright Test Agents](https://playwright.dev/docs/test-agents) (\`specs/\` Markdown specification format).

- **Jira Story**: \`${story.key}\`
- **Salesforce Object**: ${story.salesforceObject}
- **Target Release**: ${story.targetRelease}
- **Auth Bootstrap Seed**: \`tests/seed.spec.ts\` (External Client App OAuth 2.0 JWT Bearer + \`frontdoor.jsp\`)
- **Objective**: ${testPlan?.objective || story.description}

## Preconditions & SObject Data Factory
${(testPlan?.preconditions ?? ['Authenticate via External Client App JWT setup project', 'Seed prerequisite Salesforce records via SObject REST API Data Factory']).map((p) => `- ${p}`).join('\n')}

## Test Scenarios (${cases.length})
${cases
  .map(
    (tc, idx) => `### ${idx + 1}. [${tc.id}] ${tc.title}
- **Category**: \`${tc.type}\` | **Persona**: \`${tc.persona}\` | **AC Ref**: ${tc.acceptanceCriterionRef}${tc.preventionRuleId ? ` | **Auto-Prevented Guardrail**: \`${tc.preventionRuleId}\`` : ''}
- **Steps**:
${tc.steps.map((s, i) => `  ${i + 1}. ${s}`).join('\n')}
- **Expected Result**: ${tc.expectedResult}
- **Role-Based Locators**: ${tc.roleLocatorsUsed.map((l) => `\`${l}\``).join(', ')}`
  )
  .join('\n\n')}
`;
}

export function assembleFrameworkFiles(options: {
  story: JiraStory;
  language: TargetLanguage;
  sfEnv: SalesforceEnv;
  personas: SalesforcePersona[];
  pageObjectCode: string;
  specCode: string;
  preventionRules: Omit<PreventionRule, 'embedding'>[];
  modelUsed: string;
  testPlan?: TestPlan;
}): GeneratedFile[] {
  const {
    story,
    language,
    sfEnv,
    personas,
    pageObjectCode,
    specCode,
    preventionRules,
    modelUsed,
    testPlan,
  } = options;
  const isTs = language === 'ts';
  const ext = isTs ? 'ts' : 'js';
  const codeLang = isTs ? 'typescript' : 'javascript';
  const objPascal = toPascal(story.salesforceObject);
  const storySlug = slugify(story.key);
  const sfAud =
    sfEnv === 'production'
      ? 'https://login.salesforce.com'
      : 'https://test.salesforce.com';

  const personaProjects = personas
    .map((p) => {
      const slug = slugify(p);
      return `    {
      name: 'chromium-${slug}',
      use: { ...devices['Desktop Chrome'], storageState: '.auth/${slug}.json' },
      dependencies: ['eca-jwt-auth-setup'],
    },`;
    })
    .join('\n');

  const files: GeneratedFile[] = [
    {
      path: `tests/${storySlug}.spec.${ext}`,
      category: 'spec',
      language: codeLang,
      description: `Generated & self-healed Playwright spec for ${story.key} (uses role-based locators, toMatchAriaSnapshot, and exclusive locks)`,
      content: specCode,
    },
    {
      path: `tests/seed.spec.${ext}`,
      category: 'spec',
      language: codeLang,
      description: 'Official Playwright Test Agents bootstrap seed test (hydrates ECA JWT Salesforce Lightning state for Planner/Generator/Healer)',
      content: `import { test, expect } from '@playwright/test';

/**
 * Official Playwright Test Agents Seed Test (https://playwright.dev/docs/test-agents)
 * Executed first by Playwright Planner, Generator, and Healer agents to establish
 * an authenticated Salesforce Lightning Experience session via ECA JWT storageState.
 */
test('seed — Salesforce Lightning authenticated workspace', async ({ page }) => {
  await page.goto('/lightning/page/home', { waitUntil: 'domcontentloaded' });

  // Verify Lightning shell & App Launcher via role-based locator + ARIA snapshot
  await expect(page.getByRole('button', { name: 'App Launcher' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('banner')).toMatchAriaSnapshot(\`
    - banner:
      - button "App Launcher"
  \`);
});
`,
    },
    {
      path: `specs/${storySlug}-plan.md`,
      category: 'skill',
      language: 'markdown',
      description: 'Official Playwright Test Agents Markdown test plan output consumed by Generator Agent',
      content: buildMarkdownTestPlan(story, testPlan),
    },
    {
      path: `src/pages/${objPascal}Page.${ext}`,
      category: 'pom',
      language: codeLang,
      description: `Salesforce Lightning Page Object for ${story.salesforceObject} using role-based LWC locators`,
      content: pageObjectCode,
    },
    {
      path: `reporting-labs.config.${ext}`,
      category: 'config',
      language: codeLang,
      description: 'ReportingLabs (reportinglabs.dev) single-file interactive HTML reporter configuration',
      content: isTs
        ? `/**
 * ReportingLabs Reporter Configuration (https://reportinglabs.dev/)
 * Generates a self-contained single-file HTML report at reporting-labs/index.html
 * Initialize or customize via: npx reporting-labs init
 */
export default {
  title: 'ForceGrid Salesforce Automation — ${story.key} (${story.targetRelease})',
  outputDir: 'reporting-labs',
  fileName: 'index.html',
  theme: 'dark',
  includeScreenshots: true,
  includeTraces: true,
  includeAriaSnapshots: true,
  metadata: {
    project: 'ForceGrid Salesforce Playwright Framework',
    jiraStory: '${story.key}',
    salesforceObject: '${story.salesforceObject}',
    targetRelease: '${story.targetRelease}',
    authMethod: 'External Client App (ECA) OAuth 2.0 JWT Bearer + frontdoor.jsp',
  },
};
`
        : `/**
 * ReportingLabs Reporter Configuration (https://reportinglabs.dev/)
 * Generates a self-contained single-file HTML report at reporting-labs/index.html
 */
export default {
  title: 'ForceGrid Salesforce Automation — ${story.key} (${story.targetRelease})',
  outputDir: 'reporting-labs',
  fileName: 'index.html',
  theme: 'dark',
  includeScreenshots: true,
  includeTraces: true,
  includeAriaSnapshots: true,
  metadata: {
    project: 'ForceGrid Salesforce Playwright Framework',
    jiraStory: '${story.key}',
    salesforceObject: '${story.salesforceObject}',
    targetRelease: '${story.targetRelease}',
    authMethod: 'External Client App (ECA) OAuth 2.0 JWT Bearer + frontdoor.jsp',
  },
};
`,
    },
    {
      path: `playwright.config.${ext}`,
      category: 'config',
      language: codeLang,
      description: 'Latest Playwright config with isolated retries, ReportingLabs reporter, and ECA JWT multi-persona projects',
      content: `import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import reportingLabs from './reporting-labs.config.${ext}';

dotenv.config();

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 1,
  // Latest Playwright isolated retry mode prevents dirty Lightning session state across retries
  retryStrategy: 'isolated',
  workers: process.env.CI ? 4 : undefined,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [
    ['list'],
    ['reporting-labs', reportingLabs],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'test-results/junit-report.xml' }],
    ['json', { outputFile: 'test-results/report.json' }],
  ],
  use: {
    baseURL: process.env.SF_INSTANCE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'eca-jwt-auth-setup',
      testDir: './src/auth',
      testMatch: /auth\\.setup\\.${ext}/,
    },
${personaProjects}
  ],
});
`,
    },
    {
      path: `src/auth/sf-jwt-auth.${ext}`,
      category: 'auth',
      language: codeLang,
      description: 'Headless Salesforce External Client App (ECA) OAuth 2.0 RS256 JWT Bearer Token exchange',
      content: isTs
        ? `import crypto from 'crypto';
import fs from 'fs';

export interface SalesforceAuthSession {
  accessToken: string;
  instanceUrl: string;
  frontdoorUrl: string;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\\+/g, '-')
    .replace(/\\//g, '_');
}

/**
 * Authenticates headlessly against Salesforce using an External Client App (ECA)
 * and the OAuth 2.0 JWT Bearer Flow (RS256). Zero UI login or MFA prompts.
 */
export async function authenticateSalesforceViaJwt(username: string): Promise<SalesforceAuthSession> {
  const clientId = process.env.SF_ECA_CLIENT_ID;
  const loginUrl = (process.env.SF_LOGIN_URL || '${sfAud}').replace(/\\/+$/, '');
  const privateKey = process.env.SF_JWT_PRIVATE_KEY_BASE64
    ? Buffer.from(process.env.SF_JWT_PRIVATE_KEY_BASE64, 'base64').toString('utf8')
    : fs.readFileSync(process.env.SF_JWT_PRIVATE_KEY_PATH || './certs/sf_private_key.pem', 'utf8');

  if (!clientId) {
    throw new Error('SF_ECA_CLIENT_ID is missing. Configure your Salesforce External Client App Consumer Key.');
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: clientId,
      sub: username,
      aud: loginUrl,
      exp: Math.floor(Date.now() / 1000) + 180,
    })
  );

  const signingInput = \`\${header}.\${payload}\`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = base64UrlEncode(signer.sign(privateKey));
  const assertion = \`\${signingInput}.\${signature}\`;

  const response = await fetch(\`\${loginUrl}/services/oauth2/token\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!response.ok) {
    throw new Error(\`Salesforce ECA JWT token exchange failed (\${response.status}): \${await response.text()}\`);
  }

  const data = (await response.json()) as { access_token: string; instance_url: string };
  const retUrl = encodeURIComponent('/lightning/page/home');

  return {
    accessToken: data.access_token,
    instanceUrl: data.instance_url,
    frontdoorUrl: \`\${data.instance_url}/secur/frontdoor.jsp?sid=\${encodeURIComponent(data.access_token)}&retURL=\${retUrl}\`,
  };
}
`
        : `import crypto from 'crypto';
import fs from 'fs';

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\\+/g, '-')
    .replace(/\\//g, '_');
}

export async function authenticateSalesforceViaJwt(username) {
  const clientId = process.env.SF_ECA_CLIENT_ID;
  const loginUrl = (process.env.SF_LOGIN_URL || '${sfAud}').replace(/\\/+$/, '');
  const privateKey = process.env.SF_JWT_PRIVATE_KEY_BASE64
    ? Buffer.from(process.env.SF_JWT_PRIVATE_KEY_BASE64, 'base64').toString('utf8')
    : fs.readFileSync(process.env.SF_JWT_PRIVATE_KEY_PATH || './certs/sf_private_key.pem', 'utf8');

  if (!clientId) {
    throw new Error('SF_ECA_CLIENT_ID is missing. Configure your Salesforce External Client App Consumer Key.');
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: clientId,
      sub: username,
      aud: loginUrl,
      exp: Math.floor(Date.now() / 1000) + 180,
    })
  );

  const signingInput = \`\${header}.\${payload}\`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = base64UrlEncode(signer.sign(privateKey));
  const assertion = \`\${signingInput}.\${signature}\`;

  const response = await fetch(\`\${loginUrl}/services/oauth2/token\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!response.ok) {
    throw new Error(\`Salesforce ECA JWT token exchange failed (\${response.status}): \${await response.text()}\`);
  }

  const data = await response.json();
  const retUrl = encodeURIComponent('/lightning/page/home');

  return {
    accessToken: data.access_token,
    instanceUrl: data.instance_url,
    frontdoorUrl: \`\${data.instance_url}/secur/frontdoor.jsp?sid=\${encodeURIComponent(data.access_token)}&retURL=\${retUrl}\`,
  };
}
`,
    },
    {
      path: `src/auth/auth.setup.${ext}`,
      category: 'auth',
      language: codeLang,
      description: 'Playwright setup project minting headless per-persona storageState via frontdoor.jsp',
      content: `import { test as setup, expect } from '@playwright/test';
import fs from 'fs';
import { authenticateSalesforceViaJwt } from './sf-jwt-auth.${ext}';

const PERSONA_ACCOUNTS = [
${personas
  .map((p) => {
    const slug = slugify(p);
    const envVar = `SF_USERNAME_${slug.toUpperCase().replace(/-/g, '_')}`;
    return `  { name: '${p}', envVar: '${envVar}', statePath: '.auth/${slug}.json' },`;
  })
  .join('\n')}
];

setup.beforeAll(() => {
  fs.mkdirSync('.auth', { recursive: true });
});

for (const persona of PERSONA_ACCOUNTS) {
  setup(\`Authenticate headless ECA JWT session for \${persona.name}\`, async ({ page }) => {
    const username = process.env[persona.envVar];
    setup.skip(!username, \`Set \${persona.envVar} to enable \${persona.name} persona run\`);

    const session = await authenticateSalesforceViaJwt(username${isTs ? '!' : ''});

    // External Client App OAuth scopes MUST include 'web' + 'api' for frontdoor.jsp
    await page.goto(session.frontdoorUrl, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'App Launcher' })).toBeVisible({ timeout: 30_000 });

    await page.context().storageState({ path: persona.statePath });
  });
}
`,
    },
    {
      path: `src/api/sobject-data-factory.${ext}`,
      category: 'api',
      language: codeLang,
      description: 'SObject REST API Test Data Factory reusing the ECA JWT access token for fast seeding & cleanup',
      content: isTs
        ? `import { authenticateSalesforceViaJwt, SalesforceAuthSession } from '../auth/sf-jwt-auth.ts';

const API_VERSION = process.env.SF_API_VERSION || 'v63.0';

export class SObjectDataFactory {
  private session: SalesforceAuthSession | null = null;
  private createdRecords: Array<{ sobject: string; id: string }> = [];

  async init(username = process.env.SF_USERNAME_SYSTEM_ADMIN || ''): Promise<void> {
    if (!this.session) {
      this.session = await authenticateSalesforceViaJwt(username);
    }
  }

  async createRecord(sobject: string, fields: Record<string, unknown>): Promise<string> {
    if (!this.session) await this.init();
    const res = await fetch(
      \`\${this.session!.instanceUrl}/services/data/\${API_VERSION}/sobjects/\${sobject}/\`,
      {
        method: 'POST',
        headers: {
          Authorization: \`Bearer \${this.session!.accessToken}\`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(fields),
      }
    );
    if (!res.ok) {
      throw new Error(\`SObject create failed for \${sobject}: \${await res.text()}\`);
    }
    const data = (await res.json()) as { id: string };
    this.createdRecords.push({ sobject, id: data.id });
    return data.id;
  }

  async deleteRecord(sobject: string, id: string): Promise<void> {
    if (!this.session) await this.init();
    await fetch(
      \`\${this.session!.instanceUrl}/services/data/\${API_VERSION}/sobjects/\${sobject}/\${id}\`,
      {
        method: 'DELETE',
        headers: { Authorization: \`Bearer \${this.session!.accessToken}\` },
      }
    );
  }

  async cleanupAll(): Promise<void> {
    for (const rec of [...this.createdRecords].reverse()) {
      await this.deleteRecord(rec.sobject, rec.id).catch(() => {});
    }
    this.createdRecords = [];
  }
}
`
        : `import { authenticateSalesforceViaJwt } from '../auth/sf-jwt-auth.js';

const API_VERSION = process.env.SF_API_VERSION || 'v63.0';

export class SObjectDataFactory {
  constructor() {
    this.session = null;
    this.createdRecords = [];
  }

  async init(username = process.env.SF_USERNAME_SYSTEM_ADMIN || '') {
    if (!this.session) {
      this.session = await authenticateSalesforceViaJwt(username);
    }
  }

  async createRecord(sobject, fields) {
    if (!this.session) await this.init();
    const res = await fetch(
      \`\${this.session.instanceUrl}/services/data/\${API_VERSION}/sobjects/\${sobject}/\`,
      {
        method: 'POST',
        headers: {
          Authorization: \`Bearer \${this.session.accessToken}\`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(fields),
      }
    );
    if (!res.ok) throw new Error(\`SObject create failed for \${sobject}: \${await res.text()}\`);
    const data = await res.json();
    this.createdRecords.push({ sobject, id: data.id });
    return data.id;
  }

  async cleanupAll() {
    for (const rec of [...this.createdRecords].reverse()) {
      await fetch(
        \`\${this.session.instanceUrl}/services/data/\${API_VERSION}/sobjects/\${rec.sobject}/\${rec.id}\`,
        {
          method: 'DELETE',
          headers: { Authorization: \`Bearer \${this.session.accessToken}\` },
        }
      ).catch(() => {});
    }
    this.createdRecords = [];
  }
}
`,
    },
    {
      path: `src/utils/salesforce-locators.${ext}`,
      category: 'pom',
      language: codeLang,
      description: 'Role-based LWC Shadow DOM helper utilities with Playwright ARIA snapshot capture (boxes option)',
      content: isTs
        ? `import { expect, Locator, Page } from '@playwright/test';

export async function waitForLightningReady(page: Page): Promise<void> {
  await page.locator('.slds-spinner_container').waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
}

export async function captureAgentAriaSnapshot(page: Page): Promise<string> {
  // Latest Playwright page.ariaSnapshot({ boxes: true }) for AI Planner/Healer grounding
  return await page.locator('body').ariaSnapshot();
}

export async function selectLightningCombobox(
  page: Page,
  scope: Page | Locator,
  label: string,
  optionText: string
): Promise<void> {
  const combobox = scope.getByRole('combobox', { name: label });
  await expect(combobox).toBeVisible();
  await combobox.click();
  // Teleported LWC listbox portal renders at document root
  const option = page.getByRole('option', { name: optionText, exact: true });
  await expect(option).toBeVisible();
  await option.click();
}

export async function selectLightningLookup(
  page: Page,
  scope: Page | Locator,
  label: string,
  searchQuery: string
): Promise<void> {
  const picker = scope.getByRole('combobox', { name: label });
  await expect(picker).toBeVisible();
  await picker.click();
  await picker.fill(searchQuery);
  const option = page.getByRole('option', { name: new RegExp(searchQuery, 'i') }).first();
  await expect(option).toBeVisible();
  await option.click();
}

export async function clickModalButton(
  page: Page,
  dialogName: string | RegExp,
  buttonName: string
): Promise<void> {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: buttonName, exact: true }).click();
}

export async function expectLightningToast(page: Page, expectedText: string | RegExp): Promise<void> {
  const toast = page.getByRole('status').or(page.locator('.forceToastMessage'));
  await expect(toast).toContainText(expectedText);
}
`
        : `import { expect } from '@playwright/test';

export async function waitForLightningReady(page) {
  await page.locator('.slds-spinner_container').waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
}

export async function selectLightningCombobox(page, scope, label, optionText) {
  const combobox = scope.getByRole('combobox', { name: label });
  await expect(combobox).toBeVisible();
  await combobox.click();
  const option = page.getByRole('option', { name: optionText, exact: true });
  await expect(option).toBeVisible();
  await option.click();
}

export async function clickModalButton(page, dialogName, buttonName) {
  const dialog = page.getByRole('dialog', { name: dialogName });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: buttonName, exact: true }).click();
}

export async function expectLightningToast(page, expectedText) {
  const toast = page.getByRole('status').or(page.locator('.forceToastMessage'));
  await expect(toast).toContainText(expectedText);
}
`,
    },
    {
      path: '.github/agents/forcegrid-playwright-agents.md',
      category: 'agent',
      language: 'markdown',
      description: 'Official Playwright Test Agents (init-agents) definitions extended with ForceGrid Learner Agent',
      content: `# ForceGrid × Official Playwright Test Agents

Bootstrap official Playwright Test Agent loops (VS Code / Claude Code / Codex / OpenCode):
\`\`\`bash
npx playwright init-agents --loop=vscode
# or: npx playwright init-agents --loop=claude
\`\`\`

## Agent Roles (Playwright Official + ForceGrid Self-Learning Loop)
1. **\`planner\`**: Boots \`tests/seed.spec.${ext}\`, explores Salesforce Lightning via \`@playwright/mcp\` \`browser_snapshot\`, fetches Jira story via Atlassian MCP, recalls ForceGrid Prevention Rules, and writes \`specs/${storySlug}-plan.md\`.
2. **\`generator\`**: Reads \`specs/${storySlug}-plan.md\`, validates role-based locators live against the ARIA tree, and writes \`tests/${storySlug}.spec.${ext}\` using \`toMatchAriaSnapshot()\` and SObject API fixtures.
3. **\`healer\`**: Runs \`npx playwright test\`, inspects failure traces & \`ariaSnapshot({ boxes: true })\`, distinguishes locator drift vs. real Salesforce bugs, and patches broken locators until green.
4. **\`learner\` (ForceGrid Extension)**: Distills resolved Healer fixes into permanent rules inside \`skills/salesforce-locator-skill.md\` and Hybrid RAG memory for upcoming Salesforce releases.
`,
    },
    {
      path: 'mcp.json',
      category: 'config',
      language: 'json',
      description: 'Model Context Protocol configuration connecting Atlassian Jira MCP and @playwright/mcp',
      content: JSON.stringify(
        {
          mcpServers: {
            playwright: {
              command: 'npx',
              args: ['@playwright/mcp@latest', '--headless'],
              env: {
                PLAYWRIGHT_STORAGE_STATE: '.auth/system-admin.json',
              },
            },
            atlassian_jira: {
              url: 'https://mcp.atlassian.com/v2/mcp',
            },
            atlassian_jira_local_fallback: {
              command: 'uvx',
              args: ['mcp-atlassian'],
              env: {
                JIRA_URL: '${JIRA_URL}',
                JIRA_USERNAME: '${JIRA_EMAIL}',
                JIRA_API_TOKEN: '${JIRA_API_TOKEN}',
              },
            },
          },
        },
        null,
        2
      ),
    },
    {
      path: 'skills/salesforce-locator-skill.md',
      category: 'skill',
      language: 'markdown',
      description: 'Self-evolving Salesforce Role-Based Locator Skill with active Learner Agent guardrails',
      content: `# Salesforce Playwright Role-Based Locator Skill

## Mandatory Locator Priority
1. \`page.getByRole(role, { name, exact: true })\` — native LWC Shadow DOM piercing
2. \`page.getByLabel('Field Label')\` — Lightning inputs, picklists, textareas
3. \`page.getByPlaceholder('Search...')\` — App Launcher & Record Pickers
4. \`await expect(page).toMatchAriaSnapshot(...)\` — structural accessibility regression checks

## Self-Learned Release Guardrails (Active: ${preventionRules.filter((r) => r.active).length})
${preventionRules
  .filter((r) => r.active)
  .map(
    (r) => `### ${r.id}: ${r.title}
- **Captured In**: ${r.releaseCaptured} (${r.sourceIssueRef})
- **Objects**: ${r.affectedObjects.join(', ')}
- **Locator Guardrail**: \`${r.locatorGuardrail}\`
- **Preventive Test Case**: ${r.preventiveTestCaseTemplate}`
  )
  .join('\n\n')}
`,
    },
    {
      path: 'docs/EXTERNAL_CLIENT_APP_SETUP.md',
      category: 'auth',
      language: 'markdown',
      description: 'Step-by-step guide to configure Salesforce External Client App (ECA) JWT Bearer headless auth & ReportingLabs',
      content: `# Salesforce External Client App (ECA) & ReportingLabs Setup

ForceGrid authenticates Playwright headlessly via **Salesforce External Client App + OAuth 2.0 JWT Bearer Flow + \`frontdoor.jsp\`**, runs **Playwright Test Agents** (\`tests/seed.spec.${ext}\` + \`specs/\`), and publishes single-file HTML dashboards with **ReportingLabs** (\`reportinglabs.dev\`).

## 1. Generate X.509 Certificate & RSA Private Key
\`\`\`bash
mkdir -p certs
openssl req -x509 -sha256 -nodes -days 365 -newkey rsa:2048 \\
  -keyout certs/sf_private_key.pem \\
  -out certs/sf_public_cert.crt \\
  -subj "/CN=ForceGridPlaywrightECA"
\`\`\`

## 2. Configure External Client App in Salesforce Setup
1. Open **Setup → External Client App Manager → New External Client App**.
2. Enable **OAuth Settings** and check **Use digital signatures**.
3. Upload \`certs/sf_public_cert.crt\`.
4. Select OAuth Scopes: \`api\`, \`web\` *(required for \`frontdoor.jsp\`)*, and \`refresh_token\`.
5. In the ECA **Policies** tab, pre-authorize test persona users via a **Custom Permission Set**.

## 3. Initialize Playwright Test Agents & ReportingLabs
\`\`\`bash
npm install
npx playwright init-agents --loop=vscode
npx reporting-labs init
npx playwright test --project=eca-jwt-auth-setup
npx playwright test
\`\`\`

Your single-file ReportingLabs report is generated at \`reporting-labs/index.html\`.
`,
    },
    {
      path: 'docs/FRAMEWORK_GUIDE.md',
      category: 'skill',
      language: 'markdown',
      description: 'Complete end-to-end ForceGrid framework guide & Junior QA onboarding playbook',
      content: readFrameworkGuide(),
    },
    {
      path: '.github/workflows/playwright-salesforce.yml',
      category: 'ci',
      language: 'yaml',
      description: 'GitHub Actions CI with ECA JWT secrets, 4-way sharding, and ReportingLabs single-file HTML report upload',
      content: `name: ForceGrid Salesforce Playwright CI
on:
  push:
    branches: [main, release/*]
  pull_request:

jobs:
  salesforce-e2e:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        shardIndex: [1, 2, 3, 4]
        shardTotal: [4]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - name: Run Headless ECA JWT Auth & Sharded Suite
        env:
          SF_LOGIN_URL: ${sfAud}
          SF_ECA_CLIENT_ID: \${{ secrets.SF_ECA_CLIENT_ID }}
          SF_JWT_PRIVATE_KEY_BASE64: \${{ secrets.SF_JWT_PRIVATE_KEY_BASE64 }}
          SF_USERNAME_SYSTEM_ADMIN: \${{ secrets.SF_USERNAME_SYSTEM_ADMIN }}
          SF_USERNAME_SALES_REP: \${{ secrets.SF_USERNAME_SALES_REP }}
        run: npx playwright test --shard=\${{ matrix.shardIndex }}/\${{ matrix.shardTotal }}
      - name: Upload ReportingLabs & Playwright Artifacts
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: reporting-labs-shard-\${{ matrix.shardIndex }}
          path: |
            reporting-labs/
            playwright-report/
            test-results/
`,
    },
    {
      path: `agents/orchestrator-cli.${ext}`,
      category: 'agent',
      language: codeLang,
      description: 'Standalone 5-Agent CLI Orchestrator (Planner, Generator, Healer, Learner) using @google/genai',
      content: `import { GoogleGenAI } from '@google/genai';

/**
 * ForceGrid Multi-Agent CLI Runner
 * Connects Official Playwright Test Agents + Jira MCP + Hybrid RAG + ReportingLabs
 * Default model: ${modelUsed} (override via GEMINI_MODEL=gemini-4-neon with a paid key)
 */
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL || '${modelUsed}';

async function main() {
  const storyKey = process.argv[2] || '${story.key}';
  console.log(\`[ForceGrid Orchestrator] Launching 5-agent loop for \${storyKey} using \${MODEL}...\`);
  const res = await ai.models.generateContent({
    model: MODEL,
    contents: \`Outline next-release regression guardrails for Salesforce Jira story \${storyKey}.\`,
  });
  console.log(res.text);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
`,
    },
    {
      path: 'package.json',
      category: 'config',
      language: 'json',
      description: 'Runnable latest Playwright + ReportingLabs + Gemini Multi-Agent package manifest',
      content: JSON.stringify(
        {
          name: `forcegrid-salesforce-playwright-${storySlug}`,
          version: '1.0.0',
          type: 'module',
          scripts: {
            'agents:init': 'playwright init-agents --loop=vscode',
            'report:init': 'reporting-labs init',
            'auth:setup': 'playwright test --project=eca-jwt-auth-setup',
            test: 'playwright test',
            'test:bun': 'bunx --bun playwright test',
            'test:headed': 'playwright test --headed',
            'report:open': 'playwright show-report',
            'agent:run': `${isTs ? 'tsx' : 'node'} agents/orchestrator-cli.${ext}`,
          },
          dependencies: {
            '@google/genai': '^3.6.1',
            dotenv: '^17.2.3',
          },
          devDependencies: {
            '@playwright/test': 'latest',
            'reporting-labs': 'latest',
            ...(isTs ? { tsx: '^4.21.0', typescript: '^5.8.0' } : {}),
          },
        },
        null,
        2
      ),
    },
  ];

  return files;
}
