export type TargetLanguage = 'ts' | 'js';

export type SalesforceEnv = 'sandbox' | 'production';

export type SalesforcePersona =
  | 'System Admin'
  | 'Sales Rep'
  | 'Support Agent'
  | 'Read-Only User';

export type RagCategory =
  | 'schemas_lwc'
  | 'docs_poms'
  | 'failure_memory'
  | 'flows_apex_rules';

export type RootCauseCategory =
  | 'lwc_shadow_dom'
  | 'strict_mode_locator'
  | 'async_timing_toast'
  | 'validation_rule'
  | 'rbac_fls'
  | 'seasonal_release_drift';

export type AgentRole =
  | 'orchestrator'
  | 'planner'
  | 'generator'
  | 'healer'
  | 'learner';

export type FailureDrillMode =
  | 'auto_lwc_strict_mode'
  | 'auto_combobox_timing'
  | 'product_defect_triage'
  | 'clean_pass';

export interface JiraStory {
  key: string;
  summary: string;
  description: string;
  acceptanceCriteria: string[];
  salesforceObject: string;
  targetRelease: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  status: 'Ready for QA' | 'In Progress' | 'In Review' | 'Automated';
  labels: string[];
  snapshotId: string;
  source: 'sandbox' | 'live-jira' | 'custom';
}

export interface AriaLocatorMapping {
  ref: string;
  role: string;
  name: string;
  lwcTag: string;
  playwrightLocator: string;
  note: string;
}

export interface PlaywrightSnapshot {
  id: string;
  screenName: string;
  salesforceObject: string;
  url: string;
  ariaTree: string;
  lwcComponents: string[];
  knownFailureModes: string[];
  locatorMappings: AriaLocatorMapping[];
}

export interface RagDocument {
  id: string;
  title: string;
  category: RagCategory;
  content: string;
  metadata: {
    salesforceObject?: string;
    release?: string;
    sourceFile?: string;
    tags?: string[];
  };
  embedding?: number[];
  createdAt: string;
  autoLearned?: boolean;
}

export interface HybridSearchResult {
  document: Omit<RagDocument, 'embedding'>;
  vectorScore: number;
  bm25Score: number;
  rrfScore: number;
  rerankScore?: number;
  rerankRationale?: string;
  finalScore: number;
}

export interface PreventionRule {
  id: string;
  title: string;
  rootCauseCategory: RootCauseCategory;
  affectedObjects: string[];
  sourceIssueRef: string;
  releaseCaptured: string;
  summary: string;
  preventiveTestCaseTemplate: string;
  locatorGuardrail: string;
  timesPrevented: number;
  active: boolean;
  createdAt: string;
  embedding?: number[];
}

export interface AgentStepLog {
  id: string;
  timestamp: string;
  agent: AgentRole;
  title: string;
  detail: string;
  status: 'running' | 'completed' | 'warning' | 'failed';
  durationMs?: number;
}

export interface McpToolTrace {
  id: string;
  server: 'jira-mcp' | 'playwright-mcp';
  tool: string;
  arguments: Record<string, unknown>;
  resultSummary: string;
  durationMs: number;
  timestamp: string;
}

export interface TestCase {
  id: string;
  title: string;
  type: 'positive' | 'negative' | 'validation_rule' | 'rbac_persona' | 'preventive_guard';
  persona: SalesforcePersona;
  acceptanceCriterionRef: string;
  preventionRuleId?: string;
  steps: string[];
  expectedResult: string;
  roleLocatorsUsed: string[];
  status?: 'passed' | 'healed' | 'failed' | 'blocked_by_bug';
  durationMs?: number;
}

export interface TestPlan {
  storyKey: string;
  objective: string;
  preconditions: string[];
  ecaAuthStrategy: string;
  dataFactoryEntities: string[];
  preventiveGuardCount: number;
  testCases: TestCase[];
}

export interface GeneratedFile {
  path: string;
  category: 'spec' | 'pom' | 'auth' | 'api' | 'skill' | 'config' | 'ci' | 'agent';
  language: 'typescript' | 'javascript' | 'json' | 'yaml' | 'markdown' | 'env';
  content: string;
  description: string;
}

export interface LintIssue {
  ruleId: string;
  severity: 'error' | 'warning';
  file: string;
  line: number;
  snippet: string;
  message: string;
  recommendation: string;
}

export interface LintAudit {
  passed: boolean;
  score: number;
  checkedFiles: number;
  roleLocatorCount: number;
  issues: LintIssue[];
}

export interface HealingAttempt {
  attemptNumber: number;
  status: 'healed' | 'product_defect' | 'failed' | 'passed';
  classification: 'locator_drift' | 'async_timing' | 'validation_mismatch' | 'product_defect' | 'none';
  failingTestId: string;
  failingTestTitle: string;
  errorTrace: string;
  rootCauseAnalysis: string;
  brokenSnippet: string;
  healedSnippet: string;
  targetFile: string;
  mcpSnapshotEvidence: string;
  ragMemoryUsed: string[];
  durationMs: number;
}

export interface JiraBugDraft {
  summary: string;
  issueType: 'Bug';
  priority: 'Critical' | 'High' | 'Medium';
  linkedStoryKey: string;
  environment: string;
  salesforceObject: string;
  stepsToReproduce: string[];
  expectedBehavior: string;
  actualBehavior: string;
  mcpEvidence: string;
}

export interface TraceabilityRow {
  criterion: string;
  testCaseIds: string[];
  preventionRuleIds: string[];
  status: 'passed' | 'healed' | 'failed' | 'blocked_by_bug';
}

export interface ExecutionReport {
  runId: string;
  storyKey: string;
  targetRelease: string;
  executedAt: string;
  totalTests: number;
  passedCount: number;
  healedCount: number;
  failedCount: number;
  preventiveGuardsInjected: number;
  totalDurationMs: number;
  traceabilityMatrix: TraceabilityRow[];
  jiraBugDraft?: JiraBugDraft;
}

export interface AgentRun {
  id: string;
  storyKey: string;
  storySummary: string;
  targetRelease: string;
  sfEnv: SalesforceEnv;
  language: TargetLanguage;
  personas: SalesforcePersona[];
  useReranker: boolean;
  failureDrill: FailureDrillMode;
  modelUsed: string;
  status: 'running' | 'passed' | 'healed_pass' | 'defect_detected' | 'error';
  startedAt: string;
  completedAt?: string;
  orchestratorLog: AgentStepLog[];
  recalledPreventionRules: Omit<PreventionRule, 'embedding'>[];
  ragCitations: HybridSearchResult[];
  mcpTrace: McpToolTrace[];
  testPlan?: TestPlan;
  generatedFiles: GeneratedFile[];
  lintAudit?: LintAudit;
  healingAttempts: HealingAttempt[];
  learnedRules: Omit<PreventionRule, 'embedding'>[];
  report?: ExecutionReport;
}

export interface RunRequestPayload {
  storyKey: string;
  targetRelease: string;
  sfEnv: SalesforceEnv;
  language: TargetLanguage;
  personas: SalesforcePersona[];
  useReranker: boolean;
  maxHealRetries: number;
  failureDrill: FailureDrillMode;
}

export interface WorkspaceBootstrapState {
  stories: JiraStory[];
  snapshots: PlaywrightSnapshot[];
  ragDocs: Omit<RagDocument, 'embedding'>[];
  preventionRules: Omit<PreventionRule, 'embedding'>[];
  runs: AgentRun[];
  jiraLiveConfigured: boolean;
  activeModel: string;
  embeddingModel: string;
}
