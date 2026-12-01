export type TargetLanguage = 'ts' | 'js';

export type SfEnvProfile = 'dev' | 'qa' | 'uat';

export type SalesforceEnv = 'sandbox' | 'production';

export type SalesforcePersona =
  | 'System Admin'
  | 'Sales Rep'
  | 'Support Agent'
  | 'Read-Only User';

export type PlaywrightTag =
  | '@smoke'
  | '@regression'
  | '@rbac'
  | '@preventive'
  | '@validation';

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
  | 'triage'
  | 'healer'
  | 'reviewer'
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
  boundingBox?: string;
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

export interface LocatorCacheEntry {
  id: string;
  salesforceObject: string;
  pageObjectClass: string;
  elementName: string;
  resilientLocator: string;
  boundingBoxHint?: string;
  verifiedInRelease: string;
  hitCount: number;
  updatedAt: string;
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

export interface AgentTraceSpan {
  traceId: string;
  spanId: string;
  agent: AgentRole;
  status: 'ok' | 'blocked' | 'rejected' | 'skipped' | 'error';
  startedAt: string;
  durationMs: number;
  metadata: Record<string, string | number | boolean>;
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
  tags: string[];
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
  scope: 'core' | 'sprint_artifact';
  category: 'spec' | 'pom' | 'fixture' | 'auth' | 'api' | 'skill' | 'config' | 'ci' | 'agent';
  language: 'typescript' | 'javascript' | 'json' | 'yaml' | 'markdown' | 'env';
  content: string;
  description: string;
  storyKeys?: string[];
  tags?: string[];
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
  pomCompliancePassed: boolean;
  issues: LintIssue[];
}

export interface TriageVerdict {
  classification: 'PRODUCT_DEFECT' | 'LOCATOR_DRIFT' | 'TIMING_FLAKE' | 'CLEAN_PASS';
  confidence: number;
  allowHealing: boolean;
  failingTarget: 'application' | 'page_object' | 'test_timing' | 'none';
  rationale: string;
  evidence: string;
  durationMs: number;
}

export interface ElementSnapshotNode {
  label: string;
  role: string;
  lwcTag: string;
  domSnippet: string;
  ariaSnippet: string;
  boundingBox: string;
  matchCount: number;
  status: 'ambiguous' | 'detached' | 'missing' | 'unique_match';
}

export interface LocatorFixLogicStep {
  step: number;
  signal: 'aria_tree' | 'visual_geometry' | 'rag_memory' | 'locator_cache' | 'pom_scope';
  reasoning: string;
  outcome: string;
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
  visualLayoutContext?: string;
  beforeElementSnapshot?: ElementSnapshotNode;
  afterElementSnapshot?: ElementSnapshotNode;
  locatorFixLogic?: LocatorFixLogicStep[];
  ragMemoryUsed: string[];
  durationMs: number;
}

export interface ReviewerFinding {
  severity: 'blocker' | 'warning';
  file: string;
  rule: string;
  message: string;
}

export interface ReviewerVerdict {
  decision: 'APPROVED' | 'REJECTED';
  nonDestructiveCheck: boolean;
  pomEncapsulationCheck: boolean;
  scopeSafetyCheck: boolean;
  syntaxCheck: boolean;
  assertionsPreserved: boolean;
  findings: ReviewerFinding[];
  summary: string;
  revisionApplied?: boolean;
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
  envProfile: SfEnvProfile;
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

export interface SharedPageObjectRecord {
  className: string;
  salesforceObject: string;
  objectFolder: string;
  code: string;
  contributingStories: string[];
  updatedAt: string;
}

export interface AutomatedStoryRecord {
  storyKey: string;
  summary: string;
  salesforceObject: string;
  objectFolder: string;
  targetRelease: string;
  envProfile: SfEnvProfile;
  tags: string[];
  status: 'passed' | 'healed_pass' | 'defect_detected';
  testPlan: TestPlan;
  planMarkdown: string;
  specPath: string;
  specCode: string;
  pageObjectClass: string;
  updatedAt: string;
}

export interface UniversalRepoState {
  language: TargetLanguage;
  activeEnvProfile: SfEnvProfile;
  personas: SalesforcePersona[];
  sharedPageObjects: Record<string, SharedPageObjectRecord>;
  automatedStories: Record<string, AutomatedStoryRecord>;
  locatorCache: LocatorCacheEntry[];
}

export interface PendingPlanCheckpoint {
  checkpointId: string;
  traceId: string;
  storyKey: string;
  targetRelease: string;
  envProfile: SfEnvProfile;
  language: TargetLanguage;
  personas: SalesforcePersona[];
  useReranker: boolean;
  failureDrill: FailureDrillMode;
  snapshotId: string;
  testPlan: TestPlan;
  ragCitations: HybridSearchResult[];
  recalledPreventionRules: Omit<PreventionRule, 'embedding'>[];
  mcpTrace: McpToolTrace[];
  orchestratorLog: AgentStepLog[];
  traceSpans: AgentTraceSpan[];
  createdAt: string;
}

export interface AgentRun {
  id: string;
  traceId: string;
  storyKey: string;
  storySummary: string;
  targetRelease: string;
  envProfile: SfEnvProfile;
  language: TargetLanguage;
  personas: SalesforcePersona[];
  useReranker: boolean;
  failureDrill: FailureDrillMode;
  modelUsed: string;
  status: 'running' | 'awaiting_plan_review' | 'passed' | 'healed_pass' | 'defect_detected' | 'error';
  checkpointId?: string;
  startedAt: string;
  completedAt?: string;
  orchestratorLog: AgentStepLog[];
  traceSpans: AgentTraceSpan[];
  recalledPreventionRules: Omit<PreventionRule, 'embedding'>[];
  ragCitations: HybridSearchResult[];
  mcpTrace: McpToolTrace[];
  testPlan?: TestPlan;
  generatedFiles: GeneratedFile[];
  lintAudit?: LintAudit;
  triageVerdict?: TriageVerdict;
  healingAttempts: HealingAttempt[];
  reviewerVerdict?: ReviewerVerdict;
  learnedRules: Omit<PreventionRule, 'embedding'>[];
  report?: ExecutionReport;
}

export interface RunRequestPayload {
  storyKey: string;
  targetRelease: string;
  envProfile: SfEnvProfile;
  language: TargetLanguage;
  personas: SalesforcePersona[];
  useReranker: boolean;
  maxHealRetries: number;
  failureDrill: FailureDrillMode;
  pauseAfterPlan: boolean;
}

export interface WorkspaceBootstrapState {
  stories: JiraStory[];
  snapshots: PlaywrightSnapshot[];
  ragDocs: Omit<RagDocument, 'embedding'>[];
  preventionRules: Omit<PreventionRule, 'embedding'>[];
  runs: AgentRun[];
  universalRepo: UniversalRepoState;
  universalFiles: GeneratedFile[];
  universalLintAudit: LintAudit;
  jiraLiveConfigured: boolean;
  langfuseConfigured: boolean;
  activeModel: string;
  embeddingModel: string;
}
