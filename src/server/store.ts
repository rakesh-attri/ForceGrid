import fs from 'fs';
import path from 'path';
import {
  AgentRun,
  AutomatedStoryRecord,
  JiraStory,
  LocatorCacheEntry,
  PendingPlanCheckpoint,
  PlaywrightSnapshot,
  PreventionRule,
  RagDocument,
  SalesforcePersona,
  SfEnvProfile,
  SharedPageObjectRecord,
  TargetLanguage,
  UniversalRepoState,
} from '../types/forcegrid.ts';
import {
  SEED_PREVENTION_RULES,
  SEED_RAG_DOCS,
  SEED_SNAPSHOTS,
  SEED_STORIES,
} from './seedData.ts';

export interface PersistentStoreData {
  stories: JiraStory[];
  snapshots: PlaywrightSnapshot[];
  ragDocs: RagDocument[];
  preventionRules: PreventionRule[];
  runs: AgentRun[];
  universalRepo: UniversalRepoState;
  pendingCheckpoints: Record<string, PendingPlanCheckpoint>;
}

const DATA_DIR = path.resolve(process.cwd(), '.forcegrid-data');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid storage path configuration.');
}

function createInitialUniversalRepo(): UniversalRepoState {
  const now = new Date().toISOString();
  return {
    language: 'ts',
    activeEnvProfile: 'qa',
    personas: ['System Admin', 'Sales Rep', 'Read-Only User'],
    sharedPageObjects: {
      LeadPage: {
        className: 'LeadPage',
        salesforceObject: 'Lead',
        objectFolder: 'lead',
        contributingStories: ['CORE-SEED'],
        updatedAt: now,
        code: `import { expect, Page } from '@playwright/test';
import { BaseSalesforcePage } from './BaseSalesforcePage';

/**
 * Shared Salesforce Lead Page Object (Strong POM Foundation).
 * New Jira stories touching Lead safely merge methods here without overwriting existing flows.
 */
export class LeadPage extends BaseSalesforcePage {
  constructor(page: Page) {
    super(page);
  }

  get convertActionButton() {
    return this.page.getByRole('button', { name: 'Convert', exact: true });
  }

  get convertModal() {
    return this.page.getByRole('dialog', { name: 'Convert Lead' });
  }

  async openLeadRecord(leadId: string): Promise<void> {
    await this.navigateToRecord('Lead', leadId);
    await expect(this.page.getByRole('region', { name: 'Highlights Panel' })).toBeVisible();
  }

  async openConvertModal(): Promise<void> {
    await expect(this.convertActionButton).toBeVisible();
    await this.convertActionButton.click();
    await expect(this.convertModal).toBeVisible();
  }

  async assertConvertActionHiddenForReadOnly(): Promise<void> {
    await expect(this.convertActionButton).toHaveCount(0);
  }
}
`,
      },
      OpportunityPage: {
        className: 'OpportunityPage',
        salesforceObject: 'Opportunity',
        objectFolder: 'opportunity',
        contributingStories: ['CORE-SEED'],
        updatedAt: now,
        code: `import { expect, Page } from '@playwright/test';
import { BaseSalesforcePage } from './BaseSalesforcePage';

/**
 * Shared Salesforce Opportunity Page Object (Strong POM Foundation).
 */
export class OpportunityPage extends BaseSalesforcePage {
  constructor(page: Page) {
    super(page);
  }

  async openOpportunityRecord(oppId: string): Promise<void> {
    await this.navigateToRecord('Opportunity', oppId);
  }

  async updateStageAndAmount(stage: string, amount?: string): Promise<void> {
    const dialog = this.page.getByRole('dialog');
    await this.selectLightningCombobox(dialog, 'Stage', stage);
    if (amount !== undefined) {
      await dialog.getByRole('spinbutton', { name: 'Amount' }).fill(amount);
    }
    await this.clickModalButton(/Convert|Edit|Opportunity/i, 'Save');
  }

  async expectValidationAlert(expectedMessage: string): Promise<void> {
    await expect(this.page.getByRole('alert')).toContainText(expectedMessage);
  }
}
`,
      },
    },
    automatedStories: {},
    locatorCache: [
      {
        id: 'loc-cache-01',
        salesforceObject: 'Lead / Opportunity',
        pageObjectClass: 'LeadPage',
        elementName: 'Modal Save Button',
        resilientLocator:
          "this.page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true })",
        boundingBoxHint: 'footer-right [box=980,680,78,36]',
        verifiedInRelease: "Spring '26",
        hitCount: 14,
        updatedAt: now,
      },
      {
        id: 'loc-cache-02',
        salesforceObject: 'Global / LWC',
        pageObjectClass: 'BaseSalesforcePage',
        elementName: 'Teleported Combobox Option',
        resilientLocator: "this.page.getByRole('option', { name: optionText, exact: true })",
        boundingBoxHint: 'body-portal-listbox',
        verifiedInRelease: "Spring '26",
        hitCount: 9,
        updatedAt: now,
      },
      {
        id: 'loc-cache-03',
        salesforceObject: 'Global / LWC',
        pageObjectClass: 'BaseSalesforcePage',
        elementName: 'Lightning Validation Error Alert',
        resilientLocator: "this.page.getByRole('alert')",
        boundingBoxHint: 'top-banner-popover',
        verifiedInRelease: "Summer '26",
        hitCount: 6,
        updatedAt: now,
      },
    ],
  };
}

class ForceGridStore {
  private data: PersistentStoreData;

  constructor() {
    this.data = this.load();
  }

  private load(): PersistentStoreData {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistentStoreData>;
        return {
          stories: parsed.stories?.length ? parsed.stories : structuredClone(SEED_STORIES),
          snapshots: parsed.snapshots?.length ? parsed.snapshots : structuredClone(SEED_SNAPSHOTS),
          ragDocs: parsed.ragDocs?.length ? parsed.ragDocs : structuredClone(SEED_RAG_DOCS),
          preventionRules: parsed.preventionRules?.length
            ? parsed.preventionRules
            : structuredClone(SEED_PREVENTION_RULES),
          runs: Array.isArray(parsed.runs) ? parsed.runs : [],
          universalRepo: parsed.universalRepo?.sharedPageObjects
            ? parsed.universalRepo
            : createInitialUniversalRepo(),
          pendingCheckpoints: parsed.pendingCheckpoints ?? {},
        };
      }
    } catch {
      // Fallback to clean seed data
    }

    const initial: PersistentStoreData = {
      stories: structuredClone(SEED_STORIES),
      snapshots: structuredClone(SEED_SNAPSHOTS),
      ragDocs: structuredClone(SEED_RAG_DOCS),
      preventionRules: structuredClone(SEED_PREVENTION_RULES),
      runs: [],
      universalRepo: createInitialUniversalRepo(),
      pendingCheckpoints: {},
    };
    this.persist(initial);
    return initial;
  }

  public persist(nextData?: PersistentStoreData): void {
    const target = nextData ?? this.data;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpFile = path.resolve(DATA_DIR, 'store.tmp.json');
      if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
        throw new Error('Invalid temporary storage path.');
      }
      fs.writeFileSync(tmpFile, JSON.stringify(target, null, 2), 'utf8');
      fs.renameSync(tmpFile, STORE_FILE);
    } catch (err) {
      console.error('Failed to persist ForceGrid store:', err);
    }
  }

  public getStories(): JiraStory[] {
    return this.data.stories;
  }

  public addStory(story: JiraStory): JiraStory {
    const existingIdx = this.data.stories.findIndex((s) => s.key === story.key);
    if (existingIdx >= 0) {
      this.data.stories[existingIdx] = story;
    } else {
      this.data.stories.unshift(story);
    }
    this.persist();
    return story;
  }

  public getSnapshots(): PlaywrightSnapshot[] {
    return this.data.snapshots;
  }

  public addSnapshot(snapshot: PlaywrightSnapshot): PlaywrightSnapshot {
    const idx = this.data.snapshots.findIndex((s) => s.id === snapshot.id);
    if (idx >= 0) {
      this.data.snapshots[idx] = snapshot;
    } else {
      this.data.snapshots.unshift(snapshot);
    }
    this.persist();
    return snapshot;
  }

  public getRagDocs(): RagDocument[] {
    return this.data.ragDocs;
  }

  public addRagDoc(doc: RagDocument): RagDocument {
    this.data.ragDocs.unshift(doc);
    this.persist();
    return doc;
  }

  public deleteRagDoc(id: string): boolean {
    const before = this.data.ragDocs.length;
    this.data.ragDocs = this.data.ragDocs.filter((d) => d.id !== id);
    if (this.data.ragDocs.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  public getPreventionRules(): PreventionRule[] {
    return this.data.preventionRules;
  }

  public addPreventionRule(rule: PreventionRule): PreventionRule {
    this.data.preventionRules.unshift(rule);
    this.persist();
    return rule;
  }

  public togglePreventionRule(id: string): PreventionRule | null {
    const rule = this.data.preventionRules.find((r) => r.id === id);
    if (!rule) return null;
    rule.active = !rule.active;
    this.persist();
    return rule;
  }

  public incrementRulePrevented(ids: string[]): void {
    let changed = false;
    for (const id of ids) {
      const rule = this.data.preventionRules.find((r) => r.id === id);
      if (rule) {
        rule.timesPrevented += 1;
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  public getRuns(): AgentRun[] {
    return this.data.runs;
  }

  public saveRun(run: AgentRun): AgentRun {
    const idx = this.data.runs.findIndex((r) => r.id === run.id);
    if (idx >= 0) {
      this.data.runs[idx] = run;
    } else {
      this.data.runs.unshift(run);
      if (this.data.runs.length > 25) {
        this.data.runs = this.data.runs.slice(0, 25);
      }
    }
    this.persist();
    return run;
  }

  // Universal Repository methods
  public getUniversalRepo(): UniversalRepoState {
    return this.data.universalRepo;
  }

  public updateRepoSettings(settings: {
    language?: TargetLanguage;
    activeEnvProfile?: SfEnvProfile;
    personas?: SalesforcePersona[];
  }): UniversalRepoState {
    if (settings.language) this.data.universalRepo.language = settings.language;
    if (settings.activeEnvProfile) {
      this.data.universalRepo.activeEnvProfile = settings.activeEnvProfile;
    }
    if (settings.personas?.length) {
      this.data.universalRepo.personas = settings.personas;
    }
    this.persist();
    return this.data.universalRepo;
  }

  public upsertSharedPageObject(record: SharedPageObjectRecord): SharedPageObjectRecord {
    const existing = this.data.universalRepo.sharedPageObjects[record.className];
    const mergedContributors = Array.from(
      new Set([...(existing?.contributingStories ?? []), ...record.contributingStories])
    );
    const finalRecord: SharedPageObjectRecord = {
      ...record,
      contributingStories: mergedContributors,
      updatedAt: new Date().toISOString(),
    };
    this.data.universalRepo.sharedPageObjects[record.className] = finalRecord;
    this.persist();
    return finalRecord;
  }

  public upsertAutomatedStory(record: AutomatedStoryRecord): AutomatedStoryRecord {
    this.data.universalRepo.automatedStories[record.storyKey] = {
      ...record,
      updatedAt: new Date().toISOString(),
    };
    // Mark story status in backlog as Automated
    const backlogItem = this.data.stories.find((s) => s.key === record.storyKey);
    if (backlogItem) {
      backlogItem.status = 'Automated';
    }
    this.persist();
    return this.data.universalRepo.automatedStories[record.storyKey];
  }

  public removeAutomatedStory(storyKey: string): boolean {
    if (!this.data.universalRepo.automatedStories[storyKey]) return false;
    delete this.data.universalRepo.automatedStories[storyKey];
    const backlogItem = this.data.stories.find((s) => s.key === storyKey);
    if (backlogItem) backlogItem.status = 'Ready for QA';
    this.persist();
    return true;
  }

  public addLocatorCacheEntry(entry: LocatorCacheEntry): LocatorCacheEntry {
    const existing = this.data.universalRepo.locatorCache.find(
      (c) =>
        c.pageObjectClass === entry.pageObjectClass &&
        c.elementName.toLowerCase() === entry.elementName.toLowerCase()
    );
    if (existing) {
      existing.resilientLocator = entry.resilientLocator;
      existing.hitCount += 1;
      existing.updatedAt = new Date().toISOString();
    } else {
      this.data.universalRepo.locatorCache.unshift(entry);
    }
    this.persist();
    return entry;
  }

  // Human-in-the-Loop Plan Review Checkpoints
  public saveCheckpoint(cp: PendingPlanCheckpoint): void {
    this.data.pendingCheckpoints[cp.checkpointId] = cp;
    this.persist();
  }

  public getCheckpoint(id: string): PendingPlanCheckpoint | undefined {
    return this.data.pendingCheckpoints[id];
  }

  public deleteCheckpoint(id: string): void {
    delete this.data.pendingCheckpoints[id];
    this.persist();
  }
}

export const store = new ForceGridStore();
