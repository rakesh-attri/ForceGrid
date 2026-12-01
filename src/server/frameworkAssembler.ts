import fs from 'fs';
import path from 'path';
import {
  GeneratedFile,
  JiraStory,
  LintAudit,
  LintIssue,
  PreventionRule,
  SfEnvProfile,
  TargetLanguage,
  TestPlan,
  UniversalRepoState,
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
  return '# ForceGrid Universal Framework Guide\nSee docs/EXTERNAL_CLIENT_APP_SETUP.md and specs/ for test plans.';
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function getObjectFolder(salesforceObject: string): string {
  const first = salesforceObject.split('/')[0].trim();
  const slug = slugify(first);
  return slug || 'general';
}

export function getPageObjectClassName(salesforceObject: string): string {
  const firstObj = salesforceObject.split('/')[0].trim();
  const pascal = firstObj
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join('');
  return `${pascal || 'Salesforce'}Page`;
}

function toCamel(pascal: string): string {
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

/**
 * Static POM + Locator Quality Gate used by Generator and Reviewer / Guardrail Agent.
 */
export function auditPlaywrightCode(files: GeneratedFile[]): LintAudit {
  const codeFiles = files.filter(
    (f) => f.category === 'spec' || f.category === 'pom' || f.category === 'fixture'
  );
  const issues: LintIssue[] = [];
  let roleLocatorCount = 0;

  for (const file of codeFiles) {
    const lines = file.content.split('\n');
    const isSeedSpec =
      file.path.endsWith('seed.spec.ts') || file.path.endsWith('seed.spec.js');
    const isFeatureSpec = file.category === 'spec' && !isSeedSpec;
    let hasExpectOrAssertMethod = false;

    lines.forEach((line, index) => {
      const lineNum = index + 1;
      const trimmed = line.trim();
      const isComment =
        trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
      if (isComment) return;

      if (
        trimmed.includes('getByRole(') ||
        trimmed.includes('getByLabel(') ||
        trimmed.includes('getByPlaceholder(') ||
        trimmed.includes('toMatchAriaSnapshot(')
      ) {
        roleLocatorCount += 1;
      }
      if (
        trimmed.includes('expect(') ||
        /\.(assert|verify|expect)[A-Z]/.test(trimmed)
      ) {
        hasExpectOrAssertMethod = true;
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
            'Replace with web-first assertions (await expect(locator).toBeVisible()) or BaseSalesforcePage.waitForLightningReady().',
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
          recommendation: 'Use Playwright role-based or label-based locators inside the Page Object.',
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
          recommendation: 'Scope via accessible landmark or dialog role inside the Page Object.',
        });
      }

      // Strong POM Enforcement: no raw page.locator/getByRole inside feature specs
      if (
        isFeatureSpec &&
        /\bpage\.(locator|getByRole|getByLabel|getByPlaceholder|getByText|getByTestId)\s*\(/.test(
          trimmed
        )
      ) {
        issues.push({
          ruleId: 'SF-POM-001',
          severity: 'error',
          file: file.path,
          line: lineNum,
          snippet: trimmed,
          message: 'Raw page locator leaked directly inside a test spec (violates strict POM foundation).',
          recommendation:
            'Move this locator into the shared SObject Page Object in src/pages/ and invoke a semantic POM method via the custom Playwright fixture.',
        });
      }

      // Do-Not-Mask-Bugs Enforcement: no test.skip / test.fixme hiding assertions
      if (isFeatureSpec && /\btest\.(skip|fixme)\s*\(/.test(trimmed)) {
        issues.push({
          ruleId: 'SF-POM-002',
          severity: 'error',
          file: file.path,
          line: lineNum,
          snippet: trimmed,
          message: 'Destructive test.skip() / test.fixme() detected inside feature spec.',
          recommendation:
            'Never skip or silence failing tests to turn a build green; triage as PRODUCT_DEFECT if the app is broken.',
        });
      }
    });

    if (isFeatureSpec && !hasExpectOrAssertMethod) {
      issues.push({
        ruleId: 'SF-PW-006',
        severity: 'error',
        file: file.path,
        line: 1,
        snippet: file.path,
        message: 'Test spec contains no assertions or Page Object verification methods.',
        recommendation:
          'Add Playwright expect(...) or Page Object assert/expect methods for every acceptance criterion.',
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const pomErrors = issues.filter(
    (i) => i.ruleId === 'SF-POM-001' || i.ruleId === 'SF-POM-002'
  ).length;
  const score = Math.max(0, 100 - errorCount * 18 - warningCount * 6);

  return {
    passed: errorCount === 0,
    score,
    checkedFiles: codeFiles.length,
    roleLocatorCount,
    pomCompliancePassed: pomErrors === 0,
    issues,
  };
}

export function buildMarkdownTestPlan(
  story: JiraStory,
  testPlan: TestPlan,
  envProfile: SfEnvProfile
): string {
  const cases = testPlan.testCases ?? [];
  return `# Playwright Test Plan — ${story.key}: ${story.summary}

> Generated by ForceGrid **Planner Agent** (Universal Repository · Official [Playwright Test Agents](https://playwright.dev/docs/test-agents) \`specs/\` format).
> Junior QA engineers can add, edit, or delete test cases below and re-run \`npm run agent:generate -- --story=${story.key}\`.

- **Jira Story**: \`${story.key}\`
- **Salesforce Object**: ${story.salesforceObject}
- **Target Release**: ${story.targetRelease}
- **Environment Profile**: \`${envProfile.toUpperCase()}\` (\`.env.${envProfile}\`)
- **Auth Bootstrap Seed**: \`tests/seed.spec.ts\` (External Client App OAuth 2.0 JWT Bearer + \`frontdoor.jsp\`)
- **Objective**: ${testPlan.objective || story.description}

## Preconditions & SObject Data Factory
${(testPlan.preconditions ?? ['Authenticate via External Client App JWT setup project', 'Seed prerequisite Salesforce records via SObject REST API Data Factory']).map((p) => `- ${p}`).join('\n')}

## Test Scenarios (${cases.length})
${cases
  .map(
    (tc, idx) => `### ${idx + 1}. [${tc.id}] ${tc.title}
- **Tags**: ${(tc.tags?.length ? tc.tags : ['@regression']).map((t) => `\`${t}\``).join(' ')}
- **Category**: \`${tc.type}\` | **Persona**: \`${tc.persona}\` | **AC Ref**: ${tc.acceptanceCriterionRef}${tc.preventionRuleId ? ` | **Auto-Prevented Guardrail**: \`${tc.preventionRuleId}\`` : ''}
- **Steps**:
${tc.steps.map((s, i) => `  ${i + 1}. ${s}`).join('\n')}
- **Expected Result**: ${tc.expectedResult}
- **POM / Role-Based Locators**: ${tc.roleLocatorsUsed.map((l) => `\`${l}\``).join(', ')}`
  )
  .join('\n\n')}
`;
}

function buildBaseSalesforcePage(language: TargetLanguage): string {
  const isTs = language === 'ts';
  return isTs
    ? `import { expect, Locator, Page } from '@playwright/test';

/**
 * Strong POM Foundation — Shared Base Class for ALL Salesforce Lightning Page Objects.
 * Centralizes Shadow DOM piercing, teleported combobox portals, Lightning spin-waits,
 * ARIA visual-box snapshots, and modal scoping so feature specs stay clean and declarative.
 */
export abstract class BaseSalesforcePage {
  protected readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async navigateToRecord(sobjectApiName: string, recordId: string): Promise<void> {
    await this.page.goto(\`/lightning/r/\${sobjectApiName}/\${recordId}/view\`, {
      waitUntil: 'domcontentloaded',
    });
    await this.waitForLightningReady();
  }

  async navigateToList(sobjectApiName: string): Promise<void> {
    await this.page.goto(\`/lightning/o/\${sobjectApiName}/list\`, {
      waitUntil: 'domcontentloaded',
    });
    await this.waitForLightningReady();
  }

  async waitForLightningReady(): Promise<void> {
    await this.page
      .locator('.slds-spinner_container')
      .waitFor({ state: 'hidden', timeout: 15_000 })
      .catch(() => {});
  }

  async selectLightningCombobox(
    scope: Page | Locator,
    label: string,
    optionText: string
  ): Promise<void> {
    const combobox = scope.getByRole('combobox', { name: label });
    await expect(combobox).toBeVisible();
    await combobox.click();
    // LWC lightning-combobox teleports listbox options to document.body portal
    const option = this.page.getByRole('option', { name: optionText, exact: true });
    await expect(option).toBeVisible();
    await option.click();
  }

  async selectLightningLookup(
    scope: Page | Locator,
    label: string,
    searchQuery: string
  ): Promise<void> {
    const picker = scope.getByRole('combobox', { name: label });
    await expect(picker).toBeVisible();
    await picker.click();
    await picker.fill(searchQuery);
    const option = this.page.getByRole('option', { name: new RegExp(searchQuery, 'i') }).first();
    await expect(option).toBeVisible();
    await option.click();
  }

  async clickModalButton(dialogName: string | RegExp, buttonName: string): Promise<void> {
    const dialog = this.page.getByRole('dialog', { name: dialogName });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: buttonName, exact: true }).click();
  }

  async expectLightningToast(expectedText: string | RegExp): Promise<void> {
    const toast = this.page.getByRole('status').or(this.page.locator('.forceToastMessage'));
    await expect(toast).toContainText(expectedText);
  }

  async expectValidationAlert(expectedText: string | RegExp): Promise<void> {
    await expect(this.page.getByRole('alert')).toContainText(expectedText);
  }

  async captureVisualAriaSnapshot(): Promise<string> {
    return await this.page.locator('body').ariaSnapshot();
  }
}
`
    : `import { expect } from '@playwright/test';

/**
 * Strong POM Foundation — Shared Base Class for ALL Salesforce Lightning Page Objects.
 */
export class BaseSalesforcePage {
  constructor(page) {
    this.page = page;
  }

  async navigateToRecord(sobjectApiName, recordId) {
    await this.page.goto(\`/lightning/r/\${sobjectApiName}/\${recordId}/view\`, {
      waitUntil: 'domcontentloaded',
    });
    await this.waitForLightningReady();
  }

  async navigateToList(sobjectApiName) {
    await this.page.goto(\`/lightning/o/\${sobjectApiName}/list\`, {
      waitUntil: 'domcontentloaded',
    });
    await this.waitForLightningReady();
  }

  async waitForLightningReady() {
    await this.page
      .locator('.slds-spinner_container')
      .waitFor({ state: 'hidden', timeout: 15_000 })
      .catch(() => {});
  }

  async selectLightningCombobox(scope, label, optionText) {
    const combobox = scope.getByRole('combobox', { name: label });
    await expect(combobox).toBeVisible();
    await combobox.click();
    const option = this.page.getByRole('option', { name: optionText, exact: true });
    await expect(option).toBeVisible();
    await option.click();
  }

  async selectLightningLookup(scope, label, searchQuery) {
    const picker = scope.getByRole('combobox', { name: label });
    await expect(picker).toBeVisible();
    await picker.click();
    await picker.fill(searchQuery);
    const option = this.page.getByRole('option', { name: new RegExp(searchQuery, 'i') }).first();
    await expect(option).toBeVisible();
    await option.click();
  }

  async clickModalButton(dialogName, buttonName) {
    const dialog = this.page.getByRole('dialog', { name: dialogName });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: buttonName, exact: true }).click();
  }

  async expectLightningToast(expectedText) {
    const toast = this.page.getByRole('status').or(this.page.locator('.forceToastMessage'));
    await expect(toast).toContainText(expectedText);
  }

  async expectValidationAlert(expectedText) {
    await expect(this.page.getByRole('alert')).toContainText(expectedText);
  }
}
`;
}

function buildSalesforceFixture(repo: UniversalRepoState): string {
  const isTs = repo.language === 'ts';
  const ext = isTs ? 'ts' : 'js';
  const pageClasses = Object.values(repo.sharedPageObjects).sort((a, b) =>
    a.className.localeCompare(b.className)
  );

  const imports = pageClasses
    .map((p) => `import { ${p.className} } from '../pages/${p.className}';`)
    .join('\n');

  const typeFields = pageClasses
    .map((p) => `  ${toCamel(p.className)}: ${p.className};`)
    .join('\n');

  const fixtureBindings = pageClasses
    .map(
      (p) => `  ${toCamel(p.className)}: async ({ page }, use) => {
    await use(new ${p.className}(page));
  },`
    )
    .join('\n');

  if (isTs) {
    return `import { test as base, expect } from '@playwright/test';
import { SObjectDataFactory } from '../api/sobject-data-factory';
${imports}

export type ForceGridFixtures = {
  dataFactory: SObjectDataFactory;
${typeFields}
};

/**
 * Custom Playwright POM Fixtures — injects shared Salesforce Page Objects &
 * auto-cleaning SObjectDataFactory into every spec without boilerplate.
 */
export const test = base.extend<ForceGridFixtures>({
  dataFactory: async ({}, use) => {
    const factory = new SObjectDataFactory();
    await use(factory);
    await factory.cleanupAll();
  },
${fixtureBindings}
});

export { expect };
`;
  }

  return `import { test as base, expect } from '@playwright/test';
import { SObjectDataFactory } from '../api/sobject-data-factory.${ext}';
${pageClasses.map((p) => `import { ${p.className} } from '../pages/${p.className}.${ext}';`).join('\n')}

export const test = base.extend({
  dataFactory: async ({}, use) => {
    const factory = new SObjectDataFactory();
    await use(factory);
    await factory.cleanupAll();
  },
${fixtureBindings}
});

export { expect };
`;
}

function buildEnvTemplate(envProfile: SfEnvProfile): string {
  const upper = envProfile.toUpperCase();
  const loginUrl =
    envProfile === 'uat' ? 'https://test.salesforce.com' : 'https://test.salesforce.com';
  return `# Salesforce ${upper} Environment Profile — Loaded when SF_ENV=${envProfile}
SF_ENV=${envProfile}
SF_LOGIN_URL=${loginUrl}
SF_INSTANCE_URL=https://your-org--${envProfile}.sandbox.my.salesforce.com
SF_API_VERSION=v63.0

# External Client App (ECA) OAuth 2.0 JWT Bearer Auth (Headless — Zero MFA prompts)
SF_ECA_CLIENT_ID=your_${envProfile}_eca_consumer_key
SF_JWT_PRIVATE_KEY_PATH=./certs/sf_${envProfile}_private_key.pem
# Or Base64-encoded PEM for CI/CD:
# SF_JWT_PRIVATE_KEY_BASE64=

# Pre-Authorized Persona Usernames for ${upper}
SF_USERNAME_SYSTEM_ADMIN=qa.admin@company.com.${envProfile}
SF_USERNAME_SALES_REP=qa.salesrep@company.com.${envProfile}
SF_USERNAME_SUPPORT_AGENT=qa.support@company.com.${envProfile}
SF_USERNAME_READ_ONLY_USER=qa.readonly@company.com.${envProfile}

# AI Multi-Agent CLI (Gemini + Optional Jira Live MCP + Optional Langfuse)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-4-hydrogen
# JIRA_URL=https://your-org.atlassian.net
# JIRA_EMAIL=qa@company.com
# JIRA_API_TOKEN=
# LANGFUSE_BASEURL=https://cloud.langfuse.com
# LANGFUSE_PUBLIC_KEY=
# LANGFUSE_SECRET_KEY=
`;
}

export function assembleUniversalRepoFiles(options: {
  repo: UniversalRepoState;
  preventionRules: Omit<PreventionRule, 'embedding'>[];
  modelUsed: string;
}): GeneratedFile[] {
  const { repo, preventionRules, modelUsed } = options;
  const isTs = repo.language === 'ts';
  const ext = isTs ? 'ts' : 'js';
  const codeLang = isTs ? 'typescript' : 'javascript';
  const activeRules = preventionRules.filter((r) => r.active);
  const automatedStories = Object.values(repo.automatedStories).sort((a, b) =>
    a.storyKey.localeCompare(b.storyKey)
  );
  const sharedPageObjects = Object.values(repo.sharedPageObjects).sort((a, b) =>
    a.className.localeCompare(b.className)
  );

  const personaProjects = repo.personas
    .map((p) => {
      const slug = slugify(p);
      return `    {
      name: 'chromium-${slug}',
      use: { ...devices['Desktop Chrome'], storageState: \`.auth/\${sfEnv}/${slug}.json\` },
      dependencies: ['eca-jwt-auth-setup'],
    },`;
    })
    .join('\n');

  const sprintFiles: GeneratedFile[] = [];

  // 1. Accumulated Sprint Specs & Markdown Plans (object-foldered + native Playwright tags)
  for (const storyRec of automatedStories) {
    const storySlug = slugify(storyRec.storyKey);
    sprintFiles.push({
      path: storyRec.specPath || `tests/${storyRec.objectFolder}/${storySlug}.spec.${ext}`,
      scope: 'sprint_artifact',
      category: 'spec',
      language: codeLang,
      description: `POM-backed Playwright spec for ${storyRec.storyKey} (${storyRec.salesforceObject}) with native tags: ${storyRec.tags.join(', ')}`,
      content: storyRec.specCode,
      storyKeys: [storyRec.storyKey],
      tags: storyRec.tags,
    });
    sprintFiles.push({
      path: `specs/${storySlug}-plan.md`,
      scope: 'sprint_artifact',
      category: 'skill',
      language: 'markdown',
      description: `Editable Playwright Test Agents plan for ${storyRec.storyKey} (${storyRec.envProfile.toUpperCase()})`,
      content: storyRec.planMarkdown,
      storyKeys: [storyRec.storyKey],
      tags: storyRec.tags,
    });
  }

  // 2. Shared Merged Salesforce Page Objects (extending BaseSalesforcePage)
  for (const pom of sharedPageObjects) {
    sprintFiles.push({
      path: `src/pages/${pom.className}.${ext}`,
      scope: 'sprint_artifact',
      category: 'pom',
      language: codeLang,
      description: `Shared ${pom.salesforceObject} Page Object extending BaseSalesforcePage (merged from ${pom.contributingStories.join(', ')})`,
      content: pom.code,
      storyKeys: pom.contributingStories,
    });
  }

  // 3. Permanent Core Universal Framework Files
  const coreFiles: GeneratedFile[] = [
    {
      path: `src/pages/BaseSalesforcePage.${ext}`,
      scope: 'core',
      category: 'pom',
      language: codeLang,
      description: 'Strong POM foundation base class for all Salesforce Lightning Page Objects',
      content: buildBaseSalesforcePage(repo.language),
    },
    {
      path: `src/fixtures/salesforce.fixture.${ext}`,
      scope: 'core',
      category: 'fixture',
      language: codeLang,
      description: `Custom Playwright POM fixture injecting dataFactory + ${sharedPageObjects.length} shared Page Object(s)`,
      content: buildSalesforceFixture(repo),
    },
    {
      path: `tests/seed.spec.${ext}`,
      scope: 'core',
      category: 'spec',
      language: codeLang,
      description: 'Official Playwright Test Agents bootstrap seed test (hydrates ECA JWT Lightning workspace)',
      content: `import { test, expect } from '@playwright/test';

/**
 * Official Playwright Test Agents Seed Test (https://playwright.dev/docs/test-agents)
 * Executed first by Planner, Generator, and Healer agents to hydrate an authenticated
 * Salesforce Lightning session for the active SF_ENV (dev | qa | uat).
 */
test('seed — Salesforce Lightning authenticated workspace', { tag: ['@smoke'] }, async ({ page }) => {
  await page.goto('/lightning/page/home', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'App Launcher' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('banner')).toMatchAriaSnapshot(\`
    - banner:
      - button "App Launcher"
  \`);
});
`,
    },
    {
      path: `playwright.config.${ext}`,
      scope: 'core',
      category: 'config',
      language: codeLang,
      description: 'Multi-environment (Dev/QA/UAT) Playwright config with isolated retries, ReportingLabs & tag filtering',
      content: `import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import reportingLabs from './reporting-labs.config.${ext}';

const sfEnv = (process.env.SF_ENV || '${repo.activeEnvProfile}').toLowerCase();
const envFile = path.resolve(process.cwd(), \`.env.\${sfEnv}\`);
if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile });
} else {
  dotenv.config();
}

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 1,
  // Isolated retry strategy prevents dirty Salesforce Lightning session state across retries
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
      path: `reporting-labs.config.${ext}`,
      scope: 'core',
      category: 'config',
      language: codeLang,
      description: 'ReportingLabs (reportinglabs.dev) single-file interactive HTML reporter configuration',
      content: `/**
 * ReportingLabs Reporter Configuration (https://reportinglabs.dev/)
 * Generates a self-contained single-file HTML report at reporting-labs/index.html
 */
const sfEnv = (process.env.SF_ENV || '${repo.activeEnvProfile}').toUpperCase();

export default {
  title: \`ForceGrid Universal Salesforce Suite (\${sfEnv})\`,
  outputDir: 'reporting-labs',
  fileName: 'index.html',
  theme: 'dark',
  includeScreenshots: true,
  includeTraces: true,
  includeAriaSnapshots: true,
  metadata: {
    framework: 'ForceGrid Universal Multi-Agent Playwright Framework',
    environment: sfEnv,
    authMethod: 'External Client App (ECA) OAuth 2.0 JWT Bearer + frontdoor.jsp',
    automatedStories: ${automatedStories.length},
  },
};
`,
    },
    {
      path: `src/auth/sf-jwt-auth.${ext}`,
      scope: 'core',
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

export async function authenticateSalesforceViaJwt(username: string): Promise<SalesforceAuthSession> {
  const clientId = process.env.SF_ECA_CLIENT_ID;
  const loginUrl = (process.env.SF_LOGIN_URL || 'https://test.salesforce.com').replace(/\\/+$/, '');
  const privateKey = process.env.SF_JWT_PRIVATE_KEY_BASE64
    ? Buffer.from(process.env.SF_JWT_PRIVATE_KEY_BASE64, 'base64').toString('utf8')
    : fs.readFileSync(process.env.SF_JWT_PRIVATE_KEY_PATH || './certs/sf_qa_private_key.pem', 'utf8');

  if (!clientId) {
    throw new Error('SF_ECA_CLIENT_ID is missing. Configure your External Client App Consumer Key in .env.<env>.');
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
  const loginUrl = (process.env.SF_LOGIN_URL || 'https://test.salesforce.com').replace(/\\/+$/, '');
  const privateKey = process.env.SF_JWT_PRIVATE_KEY_BASE64
    ? Buffer.from(process.env.SF_JWT_PRIVATE_KEY_BASE64, 'base64').toString('utf8')
    : fs.readFileSync(process.env.SF_JWT_PRIVATE_KEY_PATH || './certs/sf_qa_private_key.pem', 'utf8');

  if (!clientId) {
    throw new Error('SF_ECA_CLIENT_ID is missing. Configure your External Client App Consumer Key.');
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
      scope: 'core',
      category: 'auth',
      language: codeLang,
      description: 'Multi-env Playwright setup minting isolated .auth/<env>/<persona>.json sessions via frontdoor.jsp',
      content: `import { test as setup, expect } from '@playwright/test';
import fs from 'fs';
import { authenticateSalesforceViaJwt } from './sf-jwt-auth';

const sfEnv = (process.env.SF_ENV || '${repo.activeEnvProfile}').toLowerCase();

const PERSONA_ACCOUNTS = [
${repo.personas
  .map((p) => {
    const slug = slugify(p);
    const envVar = `SF_USERNAME_${slug.toUpperCase().replace(/-/g, '_')}`;
    return `  { name: '${p}', envVar: '${envVar}', statePath: \`.auth/\${sfEnv}/${slug}.json\` },`;
  })
  .join('\n')}
];

setup.beforeAll(() => {
  fs.mkdirSync(\`.auth/\${sfEnv}\`, { recursive: true });
});

for (const persona of PERSONA_ACCOUNTS) {
  setup(\`[\${sfEnv.toUpperCase()}] Authenticate headless ECA JWT session for \${persona.name}\`, async ({ page }) => {
    const username = process.env[persona.envVar];
    setup.skip(!username, \`Set \${persona.envVar} in .env.\${sfEnv} to enable \${persona.name}\`);

    const session = await authenticateSalesforceViaJwt(username${isTs ? '!' : ''});
    await page.goto(session.frontdoorUrl, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'App Launcher' })).toBeVisible({ timeout: 30_000 });
    await page.context().storageState({ path: persona.statePath });
  });
}
`,
    },
    {
      path: `src/api/sobject-data-factory.${ext}`,
      scope: 'core',
      category: 'api',
      language: codeLang,
      description: 'SObject REST API Test Data Factory reusing the ECA JWT access token for fast seeding & cleanup',
      content: isTs
        ? `import { authenticateSalesforceViaJwt, SalesforceAuthSession } from '../auth/sf-jwt-auth';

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
      scope: 'core',
      category: 'pom',
      language: codeLang,
      description: 'Standalone LWC Shadow DOM helper utilities & ARIA bounding-box snapshot capture',
      content: isTs
        ? `import { expect, Locator, Page } from '@playwright/test';

export async function waitForLightningReady(page: Page): Promise<void> {
  await page.locator('.slds-spinner_container').waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
}

export async function captureAgentAriaSnapshot(page: Page): Promise<string> {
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
  const option = page.getByRole('option', { name: optionText, exact: true });
  await expect(option).toBeVisible();
  await option.click();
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
`,
    },
    {
      path: '.env.dev.example',
      scope: 'core',
      category: 'config',
      language: 'env',
      description: 'Dev sandbox environment template (copy to .env.dev)',
      content: buildEnvTemplate('dev'),
    },
    {
      path: '.env.qa.example',
      scope: 'core',
      category: 'config',
      language: 'env',
      description: 'QA sandbox environment template (copy to .env.qa)',
      content: buildEnvTemplate('qa'),
    },
    {
      path: '.env.uat.example',
      scope: 'core',
      category: 'config',
      language: 'env',
      description: 'UAT full-copy sandbox environment template (copy to .env.uat)',
      content: buildEnvTemplate('uat'),
    },
    {
      path: '.gitignore',
      scope: 'core',
      category: 'config',
      language: 'env',
      description: 'Ignores local .env.*, ECA private keys, .auth sessions, and test artifacts',
      content: `node_modules/
.env
.env.dev
.env.qa
.env.uat
.auth/
certs/*.pem
playwright-report/
reporting-labs/
test-results/
`,
    },
    {
      path: 'mcp.json',
      scope: 'core',
      category: 'config',
      language: 'json',
      description: 'Model Context Protocol config connecting Atlassian Jira MCP and @playwright/mcp',
      content: JSON.stringify(
        {
          mcpServers: {
            playwright: {
              command: 'npx',
              args: ['@playwright/mcp@latest', '--headless'],
              env: {
                PLAYWRIGHT_STORAGE_STATE: `.auth/${repo.activeEnvProfile}/system-admin.json`,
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
      scope: 'core',
      category: 'skill',
      language: 'markdown',
      description: 'Self-evolving POM Locator Skill with active Learner guardrails & Verified Locator Cache',
      content: `# Salesforce Playwright POM & Role-Based Locator Skill

## Strong POM Foundation Rules (Enforced by Reviewer Guardrail Agent)
1. **Zero raw locators inside \`tests/<object>/*.spec.${ext}\`**: All \`getByRole\`, \`getByLabel\`, and modal scopes live inside \`src/pages/<Object>Page.${ext}\` extending \`BaseSalesforcePage\`.
2. **Do Not Mask Real Bugs**: If Triage classifies a failure as \`PRODUCT_DEFECT\`, Healer is bypassed — never weaken \`expect()\` or add \`test.skip()\`.
3. **Priority Order**: \`getByRole(role, { name, exact: true })\` → \`getByLabel()\` → \`getByPlaceholder()\` → \`toMatchAriaSnapshot()\`.

## Verified Locator Cache (${repo.locatorCache.length} entries)
| Page Object | Element | Resilient Locator | Layout Hint | Release |
| :--- | :--- | :--- | :--- | :--- |
${repo.locatorCache
  .map(
    (c) =>
      `| \`${c.pageObjectClass}\` | ${c.elementName} | \`${c.resilientLocator}\` | ${c.boundingBoxHint || '-'} | ${c.verifiedInRelease} |`
  )
  .join('\n')}

## Self-Learned Release Guardrails (Active: ${activeRules.length})
${activeRules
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
      path: '.github/agents/forcegrid-playwright-agents.md',
      scope: 'core',
      category: 'agent',
      language: 'markdown',
      description: '7-Agent Bounded Lead-QA Architecture integrated with Official Playwright Test Agents',
      content: `# ForceGrid 7-Agent Bounded Architecture × Playwright Test Agents

Bootstrap official Playwright Test Agents in VS Code / Claude Code:
\`\`\`bash
npx playwright init-agents --loop=vscode
\`\`\`

## Strict Agent Boundaries
1. **Orchestrator & Memory Layer**: Typed deterministic state graph coordinating handoffs, Locator Cache, and Hybrid RAG memory.
2. **Planner Agent**: Fetches Jira story via Atlassian MCP, explores Lightning via \`@playwright/mcp\`, recalls Prevention Rules, writes \`specs/<story>-plan.md\`, and pauses for QA review if requested.
3. **Generator Agent**: Extends \`BaseSalesforcePage\`, safely auto-merges new methods into \`src/pages/<Object>Page.${ext}\`, updates \`src/fixtures/salesforce.fixture.${ext}\`, and writes thin tagged specs in \`tests/<object>/<story>.spec.${ext}\`.
4. **Triage / Failure Classifier Agent**: Strictly separates \`PRODUCT_DEFECT\` (real Salesforce bug → bypass Healer, draft Jira Bug) from \`LOCATOR_DRIFT\` / \`TIMING_FLAKE\`.
5. **Locator & DOM/Visual Healer Agent**: Invoked ONLY when Triage permits; inspects ARIA tree + bounding boxes + Locator Cache to patch **strictly inside \`src/pages/<Object>Page.${ext}\`**.
6. **Reviewer / Guardrail Agent**: Mandatory PR gate checking non-destructive assertions, POM encapsulation, scope safety, and syntax before committing.
7. **Learner Agent**: Distills resolved heals & defects into permanent rules inside \`skills/salesforce-locator-skill.md\` and Hybrid RAG.
`,
    },
    {
      path: '.github/workflows/playwright-salesforce.yml',
      scope: 'core',
      category: 'ci',
      language: 'yaml',
      description: 'GitHub Actions CI supporting Dev/QA/UAT dispatch, Playwright @tag filtering, 4-way sharding & ReportingLabs',
      content: `name: ForceGrid Universal Salesforce Playwright CI
on:
  push:
    branches: [main, release/*]
  pull_request:
  workflow_dispatch:
    inputs:
      env:
        description: 'Salesforce Target Environment'
        required: true
        default: 'qa'
        type: choice
        options: [dev, qa, uat]
      tag:
        description: 'Playwright Tag Filter'
        required: true
        default: '@smoke'
        type: choice
        options: [all, '@smoke', '@regression', '@rbac', '@preventive']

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
      - name: Run Multi-Env Headless ECA JWT & Sharded Suite
        env:
          SF_ENV: \${{ inputs.env || 'qa' }}
          SF_LOGIN_URL: https://test.salesforce.com
          SF_INSTANCE_URL: \${{ secrets.SF_INSTANCE_URL }}
          SF_ECA_CLIENT_ID: \${{ secrets.SF_ECA_CLIENT_ID }}
          SF_JWT_PRIVATE_KEY_BASE64: \${{ secrets.SF_JWT_PRIVATE_KEY_BASE64 }}
          SF_USERNAME_SYSTEM_ADMIN: \${{ secrets.SF_USERNAME_SYSTEM_ADMIN }}
          SF_USERNAME_SALES_REP: \${{ secrets.SF_USERNAME_SALES_REP }}
          SF_USERNAME_READ_ONLY_USER: \${{ secrets.SF_USERNAME_READ_ONLY_USER }}
        run: |
          if [ "\${{ inputs.tag }}" = "all" ] || [ -z "\${{ inputs.tag }}" ]; then
            npx playwright test --shard=\${{ matrix.shardIndex }}/\${{ matrix.shardTotal }}
          else
            npx playwright test --grep "\${{ inputs.tag }}" --shard=\${{ matrix.shardIndex }}/\${{ matrix.shardTotal }}
          fi
      - name: Upload ReportingLabs & Playwright Artifacts
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: reporting-labs-\${{ inputs.env || 'qa' }}-shard-\${{ matrix.shardIndex }}
          path: |
            reporting-labs/
            playwright-report/
            test-results/
`,
    },
    {
      path: `agents/state-graph.${ext}`,
      scope: 'core',
      category: 'agent',
      language: codeLang,
      description: 'Lightweight LangGraph-patterned deterministic State Machine coordinating all 7 bounded agents',
      content: isTs
        ? `/**
 * Deterministic LangGraph-Patterned State Machine for ForceGrid 7-Agent Pipeline.
 * Supports conditional edges (e.g. Triage PRODUCT_DEFECT -> bypass Healer -> Reviewer/Learner).
 */
export type NodeFn<S> = (state: S) => Promise<S>;
export type EdgeRouter<S> = (state: S) => string | '__END__';

export class DeterministicStateGraph<S> {
  private nodes = new Map<string, NodeFn<S>>();
  private edges = new Map<string, EdgeRouter<S>>();

  addNode(name: string, fn: NodeFn<S>): this {
    this.nodes.set(name, fn);
    return this;
  }

  addConditionalEdge(from: string, router: EdgeRouter<S>): this {
    this.edges.set(from, router);
    return this;
  }

  async run(startNode: string, initialState: S, maxSteps = 16): Promise<S> {
    let current: string | '__END__' = startNode;
    let state = initialState;
    let steps = 0;

    while (current !== '__END__' && steps < maxSteps) {
      const fn = this.nodes.get(current);
      if (!fn) throw new Error(\`Unknown state graph node: \${current}\`);
      state = await fn(state);
      const router = this.edges.get(current);
      current = router ? router(state) : '__END__';
      steps += 1;
    }
    return state;
  }
}
`
        : `export class DeterministicStateGraph {
  constructor() {
    this.nodes = new Map();
    this.edges = new Map();
  }
  addNode(name, fn) {
    this.nodes.set(name, fn);
    return this;
  }
  addConditionalEdge(from, router) {
    this.edges.set(from, router);
    return this;
  }
  async run(startNode, initialState, maxSteps = 16) {
    let current = startNode;
    let state = initialState;
    let steps = 0;
    while (current !== '__END__' && steps < maxSteps) {
      const fn = this.nodes.get(current);
      if (!fn) throw new Error(\`Unknown state graph node: \${current}\`);
      state = await fn(state);
      const router = this.edges.get(current);
      current = router ? router(state) : '__END__';
      steps += 1;
    }
    return state;
  }
}
`,
    },
    {
      path: `agents/telemetry.${ext}`,
      scope: 'core',
      category: 'agent',
      language: codeLang,
      description: 'Langfuse-compatible trace & span recorder with optional non-blocking cloud export',
      content: isTs
        ? `export interface TraceSpan {
  traceId: string;
  spanId: string;
  agent: string;
  status: string;
  durationMs: number;
  metadata: Record<string, string | number | boolean>;
}

export async function exportSpansToLangfuse(traceId: string, name: string, spans: TraceSpan[]): Promise<void> {
  const pub = process.env.LANGFUSE_PUBLIC_KEY;
  const sec = process.env.LANGFUSE_SECRET_KEY;
  const baseUrl = (process.env.LANGFUSE_BASEURL || 'https://cloud.langfuse.com').replace(/\\/+$/, '');
  if (!pub || !sec || !baseUrl.startsWith('https://')) return;

  const auth = Buffer.from(\`\${pub}:\${sec}\`).toString('base64');
  await fetch(\`\${baseUrl}/api/public/ingestion\`, {
    method: 'POST',
    headers: { Authorization: \`Basic \${auth}\`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      batch: [
        { id: \`tr-\${traceId}\`, type: 'trace-create', timestamp: new Date().toISOString(), body: { id: traceId, name } },
        ...spans.map((s) => ({
          id: \`sp-\${s.spanId}\`,
          type: 'span-create',
          timestamp: new Date().toISOString(),
          body: { id: s.spanId, traceId, name: s.agent, metadata: { status: s.status, durationMs: s.durationMs, ...s.metadata } },
        })),
      ],
    }),
  }).catch(() => {});
}
`
        : `export async function exportSpansToLangfuse(traceId, name, spans) {
  const pub = process.env.LANGFUSE_PUBLIC_KEY;
  const sec = process.env.LANGFUSE_SECRET_KEY;
  const baseUrl = (process.env.LANGFUSE_BASEURL || 'https://cloud.langfuse.com').replace(/\\/+$/, '');
  if (!pub || !sec || !baseUrl.startsWith('https://')) return;
  const auth = Buffer.from(\`\${pub}:\${sec}\`).toString('base64');
  await fetch(\`\${baseUrl}/api/public/ingestion\`, {
    method: 'POST',
    headers: { Authorization: \`Basic \${auth}\`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      batch: [
        { id: \`tr-\${traceId}\`, type: 'trace-create', timestamp: new Date().toISOString(), body: { id: traceId, name } },
        ...spans.map((s) => ({
          id: \`sp-\${s.spanId}\`,
          type: 'span-create',
          timestamp: new Date().toISOString(),
          body: { id: s.spanId, traceId, name: s.agent, metadata: { status: s.status, durationMs: s.durationMs, ...s.metadata } },
        })),
      ],
    }),
  }).catch(() => {});
}
`,
    },
    {
      path: `agents/orchestrator-cli.${ext}`,
      scope: 'core',
      category: 'agent',
      language: codeLang,
      description: 'Universal 7-Agent CLI (--mode=plan|generate|heal|automate --story=... --env=dev|qa|uat) appending into ONE repo',
      content: `import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { DeterministicStateGraph } from './state-graph';
import { exportSpansToLangfuse } from './telemetry';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  })
);

const sfEnv = (args.env || process.env.SF_ENV || '${repo.activeEnvProfile}').toLowerCase();
const envPath = path.resolve(process.cwd(), \`.env.\${sfEnv}\`);
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });
else dotenv.config();

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL || '${modelUsed}';
const mode = args.mode || 'automate';
const storyKey = (args.story || 'SFQA-101').toUpperCase();
const objectName = args.object || 'Lead';

async function main() {
  const traceId = \`cli-\${Date.now()}\`;
  const spans${isTs ? ': Array<{ traceId: string; spanId: string; agent: string; status: string; durationMs: number; metadata: Record<string, string | number | boolean> }>' : ''} = [];
  const planPath = path.resolve(process.cwd(), 'specs', \`\${storyKey.toLowerCase()}-plan.md\`);

  const graph = new DeterministicStateGraph${isTs ? '<{ storyKey: string; planText: string }>' : ''}()
    .addNode('planner', async (state) => {
      const t0 = Date.now();
      if (mode === 'generate' && fs.existsSync(planPath)) {
        state.planText = fs.readFileSync(planPath, 'utf8');
        spans.push({ traceId, spanId: 'sp-plan', agent: 'planner', status: 'ok', durationMs: Date.now() - t0, metadata: { reusedEditedPlan: true } });
        return state;
      }
      const res = await ai.models.generateContent({
        model: MODEL,
        contents: \`Act as a Lead Salesforce QA Planner. Write a concise Markdown Playwright Test Plan for Jira story \${state.storyKey} (\${objectName}, env \${sfEnv.toUpperCase()}) with @smoke, @regression, and @rbac tags and zero raw locators.\`,
      });
      state.planText = res.text || '';
      fs.mkdirSync(path.dirname(planPath), { recursive: true });
      fs.writeFileSync(planPath, state.planText, 'utf8');
      console.log(\`[Planner] Wrote \${planPath}\`);
      spans.push({ traceId, spanId: 'sp-plan', agent: 'planner', status: 'ok', durationMs: Date.now() - t0, metadata: { mode } });
      return state;
    })
    .addConditionalEdge('planner', () => (mode === 'plan' ? '__END__' : 'generator'))
    .addNode('generator', async (state) => {
      const t0 = Date.now();
      console.log(\`[Generator] Ready to safely merge \${objectName}Page and generate tests/\${objectName.toLowerCase()}/\${state.storyKey.toLowerCase()}.spec.${ext} from \${planPath}\`);
      spans.push({ traceId, spanId: 'sp-gen', agent: 'generator', status: 'ok', durationMs: Date.now() - t0, metadata: { objectName } });
      return state;
    })
    .addConditionalEdge('generator', () => '__END__');

  await graph.run('planner', { storyKey, planText: '' });
  await exportSpansToLangfuse(traceId, \`forcegrid-cli-\${storyKey}\`, spans);
  console.log(\`[ForceGrid CLI] Completed \${mode} for \${storyKey} on \${sfEnv.toUpperCase()} (\${MODEL}).\`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
`,
    },
    {
      path: 'docs/EXTERNAL_CLIENT_APP_SETUP.md',
      scope: 'core',
      category: 'auth',
      language: 'markdown',
      description: 'Salesforce External Client App (ECA) JWT Bearer headless auth & Multi-Env (Dev/QA/UAT) setup guide',
      content: `# Salesforce External Client App (ECA) & Multi-Env Setup

ForceGrid authenticates headlessly across **Dev, QA, and UAT** sandboxes using **External Client App + OAuth 2.0 JWT Bearer Flow + \`frontdoor.jsp\`**.

## 1. Create Environment Files
Copy \`.env.dev.example\`, \`.env.qa.example\`, and \`.env.uat.example\` to \`.env.dev\`, \`.env.qa\`, and \`.env.uat\` and populate your sandbox URLs, ECA Consumer Key, and Persona Usernames.

## 2. Generate X.509 Certificate
\`\`\`bash
mkdir -p certs
openssl req -x509 -sha256 -nodes -days 365 -newkey rsa:2048 \\
  -keyout certs/sf_qa_private_key.pem \\
  -out certs/sf_qa_public_cert.crt \\
  -subj "/CN=ForceGridPlaywrightECA"
\`\`\`

## 3. Configure External Client App in Salesforce Setup
1. Open **Setup → External Client App Manager → New External Client App**.
2. Enable **OAuth Settings** and **Use digital signatures**, then upload \`certs/sf_qa_public_cert.crt\`.
3. Select OAuth Scopes: \`api\`, \`web\` *(required for \`frontdoor.jsp\`)*, \`refresh_token\`.
4. Pre-authorize your test persona users via a **Custom Permission Set** in ECA Policies.

## 4. Authenticate & Execute by Environment and Tag
\`\`\`bash
npm install
npm run auth:setup:qa
npm run test:smoke
SF_ENV=uat npm run test:regression
\`\`\`
`,
    },
    {
      path: 'docs/FRAMEWORK_GUIDE.md',
      scope: 'core',
      category: 'skill',
      language: 'markdown',
      description: 'Complete Lead-QA & Junior QA End-to-End Universal Framework Guide',
      content: readFrameworkGuide(),
    },
    {
      path: 'package.json',
      scope: 'core',
      category: 'config',
      language: 'json',
      description: 'Universal Salesforce Playwright + ReportingLabs + Multi-Env + 7-Agent CLI manifest',
      content: JSON.stringify(
        {
          name: 'forcegrid-universal-salesforce-playwright',
          version: '2.0.0',
          type: 'module',
          scripts: {
            'agents:init': 'playwright init-agents --loop=vscode',
            'report:init': 'reporting-labs init',
            'auth:setup': 'playwright test --project=eca-jwt-auth-setup',
            'auth:setup:dev': 'SF_ENV=dev playwright test --project=eca-jwt-auth-setup',
            'auth:setup:qa': 'SF_ENV=qa playwright test --project=eca-jwt-auth-setup',
            'auth:setup:uat': 'SF_ENV=uat playwright test --project=eca-jwt-auth-setup',
            test: 'playwright test',
            'test:smoke': 'playwright test --grep @smoke',
            'test:regression': 'playwright test --grep @regression',
            'test:rbac': 'playwright test --grep @rbac',
            'test:env:dev': 'SF_ENV=dev playwright test',
            'test:env:qa': 'SF_ENV=qa playwright test',
            'test:env:uat': 'SF_ENV=uat playwright test',
            'test:bun': 'bunx --bun playwright test',
            'test:headed': 'playwright test --headed',
            'report:open': 'playwright show-report',
            'agent:automate': `${isTs ? 'tsx' : 'node'} agents/orchestrator-cli.${ext} --mode=automate`,
            'agent:plan': `${isTs ? 'tsx' : 'node'} agents/orchestrator-cli.${ext} --mode=plan`,
            'agent:generate': `${isTs ? 'tsx' : 'node'} agents/orchestrator-cli.${ext} --mode=generate`,
            'agent:heal': `${isTs ? 'tsx' : 'node'} agents/orchestrator-cli.${ext} --mode=heal`,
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

  return [...sprintFiles, ...coreFiles];
}
