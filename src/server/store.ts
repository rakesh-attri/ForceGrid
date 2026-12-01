import fs from 'fs';
import path from 'path';
import {
  AgentRun,
  JiraStory,
  PlaywrightSnapshot,
  PreventionRule,
  RagDocument,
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
}

const DATA_DIR = path.resolve(process.cwd(), '.forcegrid-data');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

// Confine storage strictly inside DATA_DIR
if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid storage path configuration.');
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
        };
      }
    } catch {
      // Fallback to clean seed data if store file was corrupted
    }

    const initial: PersistentStoreData = {
      stories: structuredClone(SEED_STORIES),
      snapshots: structuredClone(SEED_SNAPSHOTS),
      ragDocs: structuredClone(SEED_RAG_DOCS),
      preventionRules: structuredClone(SEED_PREVENTION_RULES),
      runs: [],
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

  public getData(): PersistentStoreData {
    return this.data;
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
}

export const store = new ForceGridStore();
