import {
  JiraStory,
  PlaywrightSnapshot,
  PreventionRule,
  RagDocument,
} from '../types/forcegrid.ts';

export const SEED_STORIES: JiraStory[] = [
  {
    key: 'SFQA-101',
    summary: 'Lead-to-Opportunity Conversion with Amount Validation Gate',
    description:
      'Sales Reps convert qualified Enterprise Leads into Accounts, Contacts, and Opportunities in Salesforce Lightning. When the Opportunity enters the Negotiation/Review stage, Validation Rule Opp_Amount_Required_At_Negotiation must block saving if Amount is empty or <= 0, and allow conversion once a positive Amount is supplied.',
    acceptanceCriteria: [
      'Sales Rep navigates to a Qualified Lead record and clicks Convert inside Lightning Path / Action Bar.',
      'Convert Lead modal opens with Account, Contact, and Opportunity creation cards and pre-populated company name.',
      'Clicking Convert triggers Lightning Toast confirmation and redirects to the newly created Opportunity record.',
      'Moving Opportunity Stage to Negotiation/Review without Amount triggers validation error banner: "Amount is required before entering Negotiation/Review."',
      'Entering Amount = 125000 and clicking modal/record Save succeeds and persists Stage = Negotiation/Review.',
      'Read-Only User persona cannot see or invoke the Convert action on the Lead record.',
    ],
    salesforceObject: 'Lead / Opportunity',
    targetRelease: "Summer '26",
    priority: 'Critical',
    status: 'Ready for QA',
    labels: ['salesforce-lwc', 'lead-conversion', 'validation-rule', 'rbac'],
    snapshotId: 'snap-lead-convert',
    source: 'sandbox',
  },
  {
    key: 'SFQA-102',
    summary: 'Account Onboarding Screen Flow with LWC Record Lookup',
    description:
      'Account Executives launch the Account_Onboarding_ScreenFlow from the Account List View to register enterprise customers, pick a Parent Account via lightning-record-picker, select Industry and SLA Tier via lightning-combobox, and submit to trigger onboarding tasks.',
    acceptanceCriteria: [
      'System Admin or Sales Rep opens Accounts via App Launcher and triggers "New Enterprise Onboarding" Screen Flow.',
      'User searches and selects an existing Parent Account via LWC Record Picker combobox without relying on dynamic Aura IDs.',
      'Selecting Tier = "Platinum" dynamically reveals the Dedicated TAM lookup field via LWC conditional reactivity.',
      'Clicking Finish completes the Screen Flow, displays success toast, and creates the Account record with Active SLA status.',
      'Leaving Account Name blank prevents progression and surfaces accessible inline error text.',
    ],
    salesforceObject: 'Account',
    targetRelease: "Summer '26",
    priority: 'High',
    status: 'Ready for QA',
    labels: ['screen-flow', 'lwc-lookup', 'account-onboarding'],
    snapshotId: 'snap-account-flow',
    source: 'sandbox',
  },
  {
    key: 'SFQA-103',
    summary: 'Enterprise Quote Discount Approval & Multi-Persona RBAC',
    description:
      'Sales Reps generate Quotes from Opportunities. Discounts exceeding 20% trigger Quote_Approval_Discount_Gate, locking Quote Status to "In Review" until a Sales Manager / System Admin approves it. Read-Only Users must see the Quote detail but cannot edit Discount or submit for approval.',
    acceptanceCriteria: [
      'Sales Rep creates a Quote linked to an active Opportunity seeded via SObject REST API Data Factory.',
      'Applying Discount = 25% displays approval warning banner and routes Status to "In Review" on Save.',
      'System Admin opens the Quote, approves the discount via the Approval History action, and Status transitions to "Approved".',
      'Read-Only User opens the same Quote and verifies Edit and Submit for Approval buttons are absent (RBAC/FLS check).',
    ],
    salesforceObject: 'Quote',
    targetRelease: "Winter '27",
    priority: 'Critical',
    status: 'In Progress',
    labels: ['quote', 'approval-process', 'rbac', 'sobject-api'],
    snapshotId: 'snap-quote-approval',
    source: 'sandbox',
  },
  {
    key: 'SFQA-104',
    summary: 'Service Cloud Case Escalation & Lightning Path Stage Progression',
    description:
      'Support Agents triage High-Priority Cases in Service Console, escalate SLA-breached cases to Tier 2, update Case Origin and Escalation Reason via Lightning Comboboxes, and mark Stage as Escalated via Lightning Path.',
    acceptanceCriteria: [
      'Support Agent opens an existing High-Priority Case seeded via SObject API fixture.',
      'Selecting Escalation Reason = "SLA Breach" and saving updates the Case Priority badge and triggers escalation toast.',
      'Clicking "Escalated" on the Lightning Path and pressing "Mark as Current Status" updates the path aria-current state.',
      'Audit comment is logged in the Case Feed and verified using role-based accessible text locators.',
    ],
    salesforceObject: 'Case',
    targetRelease: "Summer '26",
    priority: 'High',
    status: 'Ready for QA',
    labels: ['service-cloud', 'lightning-path', 'case-escalation'],
    snapshotId: 'snap-case-console',
    source: 'sandbox',
  },
];

export const SEED_SNAPSHOTS: PlaywrightSnapshot[] = [
  {
    id: 'snap-lead-convert',
    screenName: 'Lead Record & Convert Modal (Lightning Experience)',
    salesforceObject: 'Lead / Opportunity',
    url: '/lightning/r/Lead/00Q5e000008Xk2aEAC/view',
    lwcComponents: [
      'force-highlights-panel',
      'runtime_sales_lead-convert-modal',
      'lightning-combobox',
      'lightning-input',
      'force-toast-message',
    ],
    knownFailureModes: [
      'Strict mode violation: Both "Save" and "Save & New" buttons match getByRole("button", { name: "Save" }) unless exact: true is specified inside the active modal dialog.',
      'Lightning Path stage update requires clicking the stage option followed by the "Mark as Current Stage" button after Aura spinner clears.',
    ],
    ariaTree: `- banner "Global Header" [ref=e1]:
  - button "App Launcher" [ref=e2]
  - searchbox "Search..." [ref=e3]
- main "Lead Record Workspace" [ref=e10]:
  - region "Highlights Panel" [ref=e11]:
    - heading "Lead: Priya Nair — Acme Cloud Corp" [level=1] [ref=e12]
    - button "Edit" [ref=e13]
    - button "Convert" [ref=e14]
  - navigation "Path Assistant" [ref=e15]:
    - option "New" [ref=e16]
    - option "Working - Contacted" [ref=e17]
    - option "Qualified" [selected] [ref=e18]
    - button "Mark as Current Status" [ref=e19]
  - dialog "Convert Lead" [ref=e20]:
    - heading "Convert Lead" [level=2] [ref=e21]
    - group "Account" [ref=e22]:
      - radio "Create New Account" [checked] [ref=e23]
      - textbox "Account Name" [ref=e24]: "Acme Cloud Corp"
    - group "Opportunity" [ref=e25]:
      - textbox "Opportunity Name" [ref=e26]: "Acme Cloud Corp - Enterprise Expansion"
      - combobox "Stage" [ref=e27]: "Prospecting"
      - spinbutton "Amount" [ref=e28]
    - alert "Validation Error" [ref=e29]: "Amount is required before entering Negotiation/Review."
    - button "Cancel" [ref=e30]
    - button "Save & New" [ref=e31]
    - button "Save" [ref=e32]
    - button "Convert" [ref=e33]
  - status "Lightning Toast" [ref=e34]: "Your lead has been converted"`,
    locatorMappings: [
      {
        ref: 'e2',
        role: 'button',
        name: 'App Launcher',
        lwcTag: 'one-app-launcher-header',
        playwrightLocator: "page.getByRole('button', { name: 'App Launcher' })",
        note: 'Pierces open LWC Shadow DOM automatically.',
      },
      {
        ref: 'e14',
        role: 'button',
        name: 'Convert',
        lwcTag: 'force-highlights-panel',
        playwrightLocator: "page.getByRole('button', { name: 'Convert', exact: true })",
        note: 'Scoped to highlights panel when modal is closed.',
      },
      {
        ref: 'e24',
        role: 'textbox',
        name: 'Account Name',
        lwcTag: 'lightning-input',
        playwrightLocator: "page.getByRole('dialog', { name: 'Convert Lead' }).getByRole('textbox', { name: 'Account Name' })",
        note: 'Scoped inside modal dialog to avoid background record input collision.',
      },
      {
        ref: 'e27',
        role: 'combobox',
        name: 'Stage',
        lwcTag: 'lightning-combobox',
        playwrightLocator: "page.getByRole('combobox', { name: 'Stage' })",
        note: 'Click combobox, then select page.getByRole("option", { name: "Negotiation/Review", exact: true }).',
      },
      {
        ref: 'e32',
        role: 'button',
        name: 'Save',
        lwcTag: 'lightning-button',
        playwrightLocator: "page.getByRole('dialog', { name: 'Convert Lead' }).getByRole('button', { name: 'Save', exact: true })",
        note: 'Uses exact: true to avoid Playwright strict mode collision with "Save & New".',
      },
      {
        ref: 'e34',
        role: 'status',
        name: 'Lightning Toast',
        lwcTag: 'force-toast-message',
        playwrightLocator: "page.locator('.forceToastMessage').or(page.getByRole('status'))",
        note: 'Assert toast text immediately with web-first expect(...).toBeVisible().',
      },
    ],
  },
  {
    id: 'snap-account-flow',
    screenName: 'Account Onboarding Screen Flow (LWC Flow Runtime)',
    salesforceObject: 'Account',
    url: '/lightning/o/Account/list?filterName=Recent',
    lwcComponents: [
      'flowruntime-flow',
      'lightning-record-picker',
      'lightning-combobox',
      'lightning-input',
      'lightning-button',
    ],
    knownFailureModes: [
      'lightning-record-picker renders options inside a teleported listbox portal; must wait for role="option" visibility after typing.',
      'Conditional TAM lookup renders asynchronously after SLA Tier combobox change.',
    ],
    ariaTree: `- banner "Global Header" [ref=e1]:
  - button "App Launcher" [ref=e2]
- main "Accounts List View" [ref=e10]:
  - button "New Enterprise Onboarding" [ref=e11]
  - dialog "Account Onboarding Flow" [ref=e12]:
    - heading "New Enterprise Onboarding" [level=2] [ref=e13]
    - textbox "Account Name" [required] [ref=e14]
    - combobox "Parent Account" [ref=e15]
    - listbox "Parent Account Results" [ref=e16]:
      - option "Global Holdings Inc" [ref=e17]
    - combobox "Industry" [ref=e18]: "Technology"
    - combobox "SLA Tier" [ref=e19]: "Platinum"
    - combobox "Dedicated TAM" [ref=e20]
    - button "Previous" [ref=e21]
    - button "Finish" [ref=e22]`,
    locatorMappings: [
      {
        ref: 'e11',
        role: 'button',
        name: 'New Enterprise Onboarding',
        lwcTag: 'force-list-view-manager-button-bar',
        playwrightLocator: "page.getByRole('button', { name: 'New Enterprise Onboarding' })",
        note: 'Launches Screen Flow modal.',
      },
      {
        ref: 'e14',
        role: 'textbox',
        name: 'Account Name',
        lwcTag: 'lightning-input',
        playwrightLocator: "page.getByRole('dialog').getByRole('textbox', { name: 'Account Name' })",
        note: 'Native ARIA textbox inside shadow root.',
      },
      {
        ref: 'e15',
        role: 'combobox',
        name: 'Parent Account',
        lwcTag: 'lightning-record-picker',
        playwrightLocator: "page.getByRole('combobox', { name: 'Parent Account' })",
        note: 'Fill query string, then click getByRole("option", { name: "Global Holdings Inc" }).',
      },
      {
        ref: 'e22',
        role: 'button',
        name: 'Finish',
        lwcTag: 'flowruntime-navigation-bar',
        playwrightLocator: "page.getByRole('dialog').getByRole('button', { name: 'Finish', exact: true })",
        note: 'Completes Screen Flow interview.',
      },
    ],
  },
  {
    id: 'snap-quote-approval',
    screenName: 'Enterprise Quote Detail & Approval Action Modal',
    salesforceObject: 'Quote',
    url: '/lightning/r/Quote/0Q05e000001Ab9cCAC/view',
    lwcComponents: [
      'force-highlights-panel',
      'records-record-layout-item',
      'lightning-input',
      'force-related-list-single-container',
    ],
    knownFailureModes: [
      'Approval banner renders inside an SLDS scoped notification; verify with getByRole("alert") rather than CSS class matching.',
      'Read-Only persona hides Edit/Submit buttons; use expect(locator).toHaveCount(0) instead of checking visibility after timeout.',
    ],
    ariaTree: `- main "Quote Record Page" [ref=e1]:
  - region "Highlights Panel" [ref=e2]:
    - heading "Q-2026-0842 — Annual Enterprise License" [level=1] [ref=e3]
    - button "Edit" [ref=e4]
    - button "Submit for Approval" [ref=e5]
    - button "Approve" [ref=e6]
  - alert "Approval Required" [ref=e7]: "Discounts above 20% require Sales Manager approval."
  - region "Quote Information" [ref=e8]:
    - textbox "Discount (%)" [ref=e9]: "25"
    - combobox "Status" [ref=e10]: "In Review"
  - dialog "Approve Quote" [ref=e11]:
    - textbox "Comments" [ref=e12]
    - button "Approve" [ref=e13]`,
    locatorMappings: [
      {
        ref: 'e5',
        role: 'button',
        name: 'Submit for Approval',
        lwcTag: 'runtime_platform_actions-action-renderer',
        playwrightLocator: "page.getByRole('button', { name: 'Submit for Approval', exact: true })",
        note: 'Hidden for Read-Only User persona.',
      },
      {
        ref: 'e9',
        role: 'textbox',
        name: 'Discount (%)',
        lwcTag: 'lightning-input',
        playwrightLocator: "page.getByLabel('Discount (%)')",
        note: 'Accessible label matches across LWC shadow boundary.',
      },
      {
        ref: 'e13',
        role: 'button',
        name: 'Approve',
        lwcTag: 'lightning-button',
        playwrightLocator: "page.getByRole('dialog', { name: 'Approve Quote' }).getByRole('button', { name: 'Approve', exact: true })",
        note: 'Dialog-scoped to avoid collision with Highlights Panel Approve button.',
      },
    ],
  },
  {
    id: 'snap-case-console',
    screenName: 'Service Cloud Console — Case Escalation & Path',
    salesforceObject: 'Case',
    url: '/lightning/r/Case/5005e000004Mn1pAAC/view',
    lwcComponents: [
      'one-console-tab-container',
      'runtime_sales_pathassistant-path-assistant',
      'lightning-combobox',
      'forceChatter-publisher',
    ],
    knownFailureModes: [
      'Service Console keeps background workspace tabs in DOM; always scope locators to the active tabpanel or main workspace.',
    ],
    ariaTree: `- main "Service Console Active Tab" [ref=e1]:
  - tabpanel "Case 00019482" [ref=e2]:
    - heading "Case 00019482 — Production API Latency" [level=1] [ref=e3]
    - navigation "Case Path" [ref=e4]:
      - option "New" [ref=e5]
      - option "Working" [selected] [ref=e6]
      - option "Escalated" [ref=e7]
      - button "Mark as Current Status" [ref=e8]
    - combobox "Escalation Reason" [ref=e9]
    - listbox "Escalation Reason Options" [ref=e10]:
      - option "SLA Breach" [ref=e11]
      - option "Executive Request" [ref=e12]
    - button "Save" [ref=e13]
    - region "Case Feed" [ref=e14]:
      - textbox "Share an update..." [ref=e15]
      - button "Share" [ref=e16]`,
    locatorMappings: [
      {
        ref: 'e7',
        role: 'option',
        name: 'Escalated',
        lwcTag: 'runtime_sales_pathassistant-path-assistant',
        playwrightLocator: "page.getByRole('tabpanel').getByRole('option', { name: 'Escalated', exact: true })",
        note: 'Scoped to active console tabpanel.',
      },
      {
        ref: 'e9',
        role: 'combobox',
        name: 'Escalation Reason',
        lwcTag: 'lightning-combobox',
        playwrightLocator: "page.getByRole('tabpanel').getByRole('combobox', { name: 'Escalation Reason' })",
        note: 'Select option via getByRole("option", { name: "SLA Breach", exact: true }).',
      },
    ],
  },
];

export const SEED_RAG_DOCS: RagDocument[] = [
  // 1. Salesforce Object Schemas & LWC Shadow DOM Locator Patterns
  {
    id: 'rag-lwc-skill-01',
    title: 'Salesforce Locator Skill — Role-Based Hierarchy & LWC Shadow DOM Rules',
    category: 'schemas_lwc',
    content: `SALESFORCE PLAYWRIGHT LOCATOR SKILL (MANDATORY PRIORITY ORDER):
1. Prefer page.getByRole(role, { name, exact: true }) — Playwright pierces open LWC Shadow DOM roots natively without needing deep CSS or XPath.
2. Second priority: page.getByLabel('Field Label') for lightning-input, lightning-textarea, and lightning-combobox fields.
3. Third priority: page.getByPlaceholder('Search...') for lightning-record-picker and App Launcher search boxes.
4. MODAL SCOPING RULE: Salesforce Lightning modals coexist with underlying record pages in the DOM. Always scope modal actions via page.getByRole('dialog', { name: '...' }).getByRole('button', { name: 'Save', exact: true }) to prevent strict-mode collisions with "Save & New" or background Save buttons.
5. BANNED PATTERNS: Never use auto-generated Aura IDs (#123:0;a), never use absolute XPath (//div/div/span), never use hardcoded page.waitForTimeout(ms). Always use web-first assertions: await expect(locator).toBeVisible().`,
    metadata: {
      salesforceObject: 'Global / LWC',
      release: "Summer '26",
      sourceFile: 'skills/salesforce-locator-skill.md',
      tags: ['lwc', 'shadow-dom', 'role-locators', 'strict-mode'],
    },
    createdAt: '2026-04-12T09:00:00Z',
  },
  {
    id: 'rag-schema-lead-opp',
    title: 'SObject Schema — Lead & Opportunity Fields, RecordTypes & Relationships',
    category: 'schemas_lwc',
    content: `SOBJECT: Lead (API Name: Lead)
Required Fields: LastName (string), Company (string), Status (picklist: New | Working - Contacted | Qualified | Unqualified).
Conversion Mapping: Lead.Company -> Account.Name, Lead.LastName -> Contact.LastName, Lead.AnnualRevenue -> Opportunity.Amount (optional).

SOBJECT: Opportunity (API Name: Opportunity)
Required Fields: Name (string), StageName (picklist: Prospecting | Qualification | Proposal/Price Quote | Negotiation/Review | Closed Won | Closed Lost), CloseDate (date).
Custom/Key Fields: Amount (currency, required when StageName = 'Negotiation/Review'), AccountId (lookup to Account), Discount_Percent__c (percent).`,
    metadata: {
      salesforceObject: 'Lead / Opportunity',
      release: "Summer '26",
      sourceFile: 'metadata/sobjects/Lead_Opportunity.json',
      tags: ['Lead', 'Opportunity', 'StageName', 'Amount'],
    },
    createdAt: '2026-04-14T10:30:00Z',
  },
  {
    id: 'rag-lwc-combobox-recipe',
    title: 'LWC Component Recipe — lightning-combobox, lightning-record-picker & Toast',
    category: 'schemas_lwc',
    content: `LIGHTNING COMBOBOX INTERACTION:
const combo = scope.getByRole('combobox', { name: label });
await expect(combo).toBeVisible();
await combo.click();
const option = page.getByRole('option', { name: optionText, exact: true });
await expect(option).toBeVisible();
await option.click();

LIGHTNING RECORD PICKER (LOOKUP):
const picker = scope.getByRole('combobox', { name: lookupLabel });
await picker.click();
await picker.fill(searchText);
await page.getByRole('option', { name: new RegExp(searchText, 'i') }).first().click();

LIGHTNING TOAST ASSERTION:
const toast = page.getByRole('status').or(page.locator('.forceToastMessage'));
await expect(toast).toContainText(expectedMessage);`,
    metadata: {
      salesforceObject: 'Global / LWC',
      release: "Summer '26",
      sourceFile: 'src/utils/salesforce-locators.ts',
      tags: ['lightning-combobox', 'lightning-record-picker', 'toast'],
    },
    createdAt: '2026-04-15T14:20:00Z',
  },

  // 2. Uploaded Docs, User Stories & Existing Page Objects
  {
    id: 'rag-pom-base',
    title: 'Existing Page Object — BaseSalesforcePage & App Launcher Navigation',
    category: 'docs_poms',
    content: `export class BaseSalesforcePage {
  constructor(protected readonly page: Page) {}

  async waitForLightningReady(): Promise<void> {
    await this.page.locator('.slds-spinner_container').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  }

  async openAppViaLauncher(appName: string): Promise<void> {
    await this.page.getByRole('button', { name: 'App Launcher' }).click();
    const search = this.page.getByPlaceholder('Search apps and items...');
    await search.fill(appName);
    await this.page.getByRole('option', { name: appName, exact: true }).click();
    await this.waitForLightningReady();
  }
}`,
    metadata: {
      salesforceObject: 'Global / POM',
      release: "Summer '26",
      sourceFile: 'src/pages/BaseSalesforcePage.ts',
      tags: ['BaseSalesforcePage', 'App Launcher', 'POM'],
    },
    createdAt: '2026-04-16T08:45:00Z',
  },
  {
    id: 'rag-auth-eca-jwt',
    title: 'Auth Architecture — Headless External Client App (ECA) JWT Bearer + frontdoor.jsp',
    category: 'docs_poms',
    content: `SALESFORCE HEADLESS AUTHENTICATION STANDARD (EXTERNAL CLIENT APP + JWT):
1. Do NOT automate login.salesforce.com username/password UI screens (fails on MFA/SSO).
2. Configure a Salesforce External Client App (ECA) with OAuth 2.0 enabled, X.509 public certificate uploaded, scopes = ['api', 'web', 'refresh_token'], and pre-approved via a Custom Permission Set.
3. Sign an RS256 JWT assertion with iss = SF_ECA_CLIENT_ID, sub = persona username, aud = https://test.salesforce.com (sandbox) or https://login.salesforce.com (prod), exp = now + 180s.
4. POST grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer to /services/oauth2/token to get access_token + instance_url.
5. Navigate Playwright setup project to \${instance_url}/secur/frontdoor.jsp?sid=\${access_token}&retURL=/lightning/page/home, wait for global header, and save storageState per persona (.auth/admin.json, .auth/sales-rep.json, .auth/readonly.json).
6. Reuse the exact same access_token for SObject REST API test data seeding & teardown.`,
    metadata: {
      salesforceObject: 'Auth / Security',
      release: "Summer '26",
      sourceFile: 'docs/EXTERNAL_CLIENT_APP_SETUP.md',
      tags: ['External Client App', 'JWT', 'frontdoor.jsp', 'storageState', 'RBAC'],
    },
    createdAt: '2026-04-18T11:10:00Z',
  },
  {
    id: 'rag-pom-opportunity',
    title: 'Existing Page Object — OpportunityPage & SObject API Data Factory Usage',
    category: 'docs_poms',
    content: `Existing OpportunityPage conventions:
- Always seed prerequisite Accounts, Leads, and Opportunities via SObjectDataFactory.createRecord('Lead', { LastName, Company, Status: 'Qualified' }) in test.beforeEach and clean up via deleteRecord in test.afterEach.
- Navigate directly to /lightning/r/\${sobject}/\${recordId}/view to bypass slow list-view searches.
- Scope all Lightning Path clicks to page.getByRole('navigation', { name: /Path/i }) followed by clicking button "Mark as Current Status" or "Mark as Current Stage".`,
    metadata: {
      salesforceObject: 'Opportunity',
      release: "Summer '26",
      sourceFile: 'src/pages/OpportunityPage.ts',
      tags: ['OpportunityPage', 'SObjectDataFactory', 'Lightning Path'],
    },
    createdAt: '2026-04-20T13:00:00Z',
  },

  // 3. Historical Test Failure Logs & Self-Healing Fix Memory
  {
    id: 'rag-fail-strict-save',
    title: 'Healer Memory — Strict Mode Violation on Modal "Save" vs "Save & New"',
    category: 'failure_memory',
    content: `FAILURE TRACE (Spring '26 Regression):
Error: locator.click: Error: strict mode violation: getByRole('button', { name: 'Save' }) resolved to 2 elements:
  1) <button>Save & New</button>
  2) <button>Save</button>

VERIFIED HEALER FIX:
Always scope inside the active dialog AND pass exact: true:
await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();`,
    metadata: {
      salesforceObject: 'Lead / Opportunity',
      release: "Spring '26",
      sourceFile: 'healer-memory/strict-mode-save.log',
      tags: ['strict-mode', 'Save', 'Save & New', 'dialog'],
    },
    createdAt: '2026-03-02T16:15:00Z',
    autoLearned: true,
  },
  {
    id: 'rag-fail-combobox-portal',
    title: 'Healer Memory — Lightning Combobox Dropdown Teleported Outside Modal Shadow Root',
    category: 'failure_memory',
    content: `FAILURE TRACE (Spring '26):
TimeoutError: locator.click: Timeout 10000ms exceeded waiting for dialog.getByRole('option', { name: 'Negotiation/Review' })

ROOT CAUSE:
In Salesforce LWC, lightning-combobox opens its dropdown listbox at document body portal level outside the <section role="dialog"> subtree.

VERIFIED HEALER FIX:
Click the combobox inside the dialog scope, then select the option at page level:
await dialog.getByRole('combobox', { name: 'Stage' }).click();
await page.getByRole('option', { name: 'Negotiation/Review', exact: true }).click();`,
    metadata: {
      salesforceObject: 'Global / LWC',
      release: "Spring '26",
      sourceFile: 'healer-memory/combobox-portal.log',
      tags: ['lightning-combobox', 'portal', 'TimeoutError'],
    },
    createdAt: '2026-03-19T11:40:00Z',
    autoLearned: true,
  },
  {
    id: 'rag-fail-console-tabs',
    title: 'Healer Memory — Service Console Background Tab Duplicate Locator Collision',
    category: 'failure_memory',
    content: `FAILURE TRACE (Winter '26):
strict mode violation: getByRole('combobox', { name: 'Escalation Reason' }) resolved to 2 elements across active and inactive Service Console tabs.

VERIFIED HEALER FIX:
Scope interactions inside the active tabpanel: page.getByRole('tabpanel').filter({ has: page.getByRole('heading', { name: caseNumber }) }).`,
    metadata: {
      salesforceObject: 'Case',
      release: "Winter '26",
      sourceFile: 'healer-memory/service-console-tabs.log',
      tags: ['Service Console', 'tabpanel', 'strict-mode'],
    },
    createdAt: '2026-02-11T17:20:00Z',
    autoLearned: true,
  },

  // 4. Salesforce Flows, Apex Triggers & Validation Rules
  {
    id: 'rag-rule-opp-amount',
    title: 'Validation Rule — Opp_Amount_Required_At_Negotiation (Opportunity)',
    category: 'flows_apex_rules',
    content: `VALIDATION RULE: Opp_Amount_Required_At_Negotiation
Object: Opportunity | Active: true
Formula: AND(ISPICKVAL(StageName, "Negotiation/Review"), OR(ISBLANK(Amount), Amount <= 0))
Error Location: Top of Page (renders in SLDS alert / popover role="alert")
Error Message: "Amount is required before entering Negotiation/Review."
QA Boundary Requirements: Test Amount = null, Amount = 0 (blocked), and Amount = 125000 (allowed).`,
    metadata: {
      salesforceObject: 'Opportunity',
      release: "Summer '26",
      sourceFile: 'force-app/main/default/objects/Opportunity/validationRules/Opp_Amount_Required_At_Negotiation.validationRule-meta.xml',
      tags: ['validation-rule', 'Opportunity', 'Amount', 'Negotiation/Review'],
    },
    createdAt: '2026-04-21T09:15:00Z',
  },
  {
    id: 'rag-flow-account-onboard',
    title: 'Screen Flow — Account_Onboarding_ScreenFlow & Conditional Reactivity',
    category: 'flows_apex_rules',
    content: `SCREEN FLOW: Account_Onboarding_ScreenFlow
Trigger: Account List View Quick Action "New Enterprise Onboarding"
Screens:
1. Company Details: Account Name (required), Parent Account (lightning-record-picker), Industry (combobox), SLA Tier (combobox: Silver | Gold | Platinum).
2. Conditional Visibility Rule: Dedicated_TAM__c lookup only renders when SLA_Tier__c == 'Platinum'.
3. Apex Invocable Action: Creates onboarding Welcome Task upon Finish and emits toast "Account onboarding completed".`,
    metadata: {
      salesforceObject: 'Account',
      release: "Summer '26",
      sourceFile: 'force-app/main/default/flows/Account_Onboarding_ScreenFlow.flow-meta.xml',
      tags: ['Screen Flow', 'Account', 'SLA Tier', 'Platinum'],
    },
    createdAt: '2026-04-22T15:05:00Z',
  },
  {
    id: 'rag-apex-quote-approval',
    title: 'Apex Trigger & Approval Process — Quote_Approval_Discount_Gate',
    category: 'flows_apex_rules',
    content: `APPROVAL PROCESS: Quote_Approval_Discount_Gate
Object: Quote | Trigger Condition: Discount > 20%
Behavior: Before-Update Apex trigger sets Status = 'In Review' and locks record edits for Sales Rep profile until a user with Sales_Manager or System_Admin profile approves.
RBAC Matrix:
- Sales Rep: Create/Edit Quote when Draft, Submit for Approval, cannot Approve own quote.
- System Admin: Full CRUD + Approve/Reject.
- Read-Only User: Read-only access; Edit and Submit for Approval actions must not render.`,
    metadata: {
      salesforceObject: 'Quote',
      release: "Winter '27",
      sourceFile: 'force-app/main/default/triggers/QuoteApprovalGate.trigger',
      tags: ['Apex Trigger', 'Quote', 'Approval', 'RBAC', 'Discount'],
    },
    createdAt: '2026-04-24T12:30:00Z',
  },
];

export const SEED_PREVENTION_RULES: PreventionRule[] = [
  {
    id: 'prev-001',
    title: 'Guard Against Modal Save vs. Save & New Strict-Mode Collisions',
    rootCauseCategory: 'strict_mode_locator',
    affectedObjects: ['Lead', 'Opportunity', 'Account', 'Quote', 'Case'],
    sourceIssueRef: 'SFQA-089 (Spring \'26)',
    releaseCaptured: "Spring '26",
    summary:
      'Salesforce Lightning record modals render both "Save" and "Save & New" buttons simultaneously. Unscoped or partial-match button locators fail under Playwright strict mode.',
    preventiveTestCaseTemplate:
      'Verify modal submission uses exact role matching inside the active dialog container and confirm no duplicate button ambiguity occurs during save.',
    locatorGuardrail:
      "Always use page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }) — never partial-match 'Save'.",
    timesPrevented: 14,
    active: true,
    createdAt: '2026-03-04T10:00:00Z',
  },
  {
    id: 'prev-002',
    title: 'Teleported Lightning Combobox Option Portal Verification',
    rootCauseCategory: 'lwc_shadow_dom',
    affectedObjects: ['Lead', 'Opportunity', 'Account', 'Case'],
    sourceIssueRef: 'SFQA-094 (Spring \'26)',
    releaseCaptured: "Spring '26",
    summary:
      'LWC lightning-combobox and lightning-record-picker teleport option lists outside modal dialog trees. Querying role="option" inside dialog scope causes false timeouts.',
    preventiveTestCaseTemplate:
      'Exercise combobox picklist selection inside modals by asserting dropdown listbox visibility at page root after combobox expansion.',
    locatorGuardrail:
      "Open combobox from dialog scope, then select option via page.getByRole('option', { name: value, exact: true }).",
    timesPrevented: 9,
    active: true,
    createdAt: '2026-03-21T14:30:00Z',
  },
  {
    id: 'prev-003',
    title: 'Mandatory Zero & Null Boundary Check for Currency Validation Rules',
    rootCauseCategory: 'validation_rule',
    affectedObjects: ['Opportunity', 'Quote'],
    sourceIssueRef: 'PROD-412 (Spring \'26)',
    releaseCaptured: "Spring '26",
    summary:
      'Production incident where Opportunity stage advanced with Amount = 0 because tests only checked blank Amount, missing the <= 0 boundary in Opp_Amount_Required_At_Negotiation.',
    preventiveTestCaseTemplate:
      'Include explicit negative boundary assertions for both blank and zero (0) numeric values before verifying positive-value acceptance.',
    locatorGuardrail:
      "Assert Salesforce validation errors via page.getByRole('alert') with web-first expect(...).toContainText(...) rather than brittle SLDS toast classes.",
    timesPrevented: 6,
    active: true,
    createdAt: '2026-04-02T09:15:00Z',
  },
  {
    id: 'prev-004',
    title: 'Enforce Read-Only Persona Action Absence on High-Privilege Actions',
    rootCauseCategory: 'rbac_fls',
    affectedObjects: ['Lead', 'Opportunity', 'Quote', 'Account'],
    sourceIssueRef: 'SEC-208 (Winter \'26)',
    releaseCaptured: "Winter '26",
    summary:
      'Seasonal Permission Set updates accidentally exposed Convert and Approve buttons to Read-Only profiles when suites only ran under System Admin storageState.',
    preventiveTestCaseTemplate:
      'Run a dedicated Read-Only User persona storageState check confirming privileged action buttons (Convert, Edit, Approve) have count 0.',
    locatorGuardrail:
      "Use multi-persona ECA JWT storageState fixtures and assert await expect(page.getByRole('button', { name: action })).toHaveCount(0).",
    timesPrevented: 11,
    active: true,
    createdAt: '2026-02-19T16:40:00Z',
  },
];
