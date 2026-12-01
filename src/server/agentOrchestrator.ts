import { ThinkingLevel, Type } from '@google/genai';
import {
  AgentRole,
  AgentRun,
  AgentStepLog,
  AgentTraceSpan,
  AutomatedStoryRecord,
  ExecutionReport,
  FailureDrillMode,
  GeneratedFile,
  HealingAttempt,
  JiraBugDraft,
  JiraStory,
  PendingPlanCheckpoint,
  PlaywrightSnapshot,
  PreventionRule,
  ReviewerFinding,
  ReviewerVerdict,
  RootCauseCategory,
  RunRequestPayload,
  SalesforcePersona,
  SfEnvProfile,
  TargetLanguage,
  TestCase,
  TestPlan,
  TraceabilityRow,
  TriageVerdict,
} from '../types/forcegrid.ts';
import {
  assembleUniversalRepoFiles,
  auditPlaywrightCode,
  buildMarkdownTestPlan,
  getObjectFolder,
  getPageObjectClassName,
  slugify,
} from './frameworkAssembler.ts';
import { generateStructuredJson, REASONING_MODEL } from './gemini.ts';
import { executePlaywrightMcpAction, jiraGetIssue } from './mcpBridge.ts';
import {
  hybridRagSearch,
  indexPreventionRule,
  indexRagDocument,
  recallPreventionRules,
} from './ragEngine.ts';
import { store } from './store.ts';
import {
  createSpan as buildTraceSpan,
  createTraceId,
  exportTraceToLangfuse,
} from './telemetry.ts';

export type SseEmitter = (event: string, data: unknown) => void;

function createSpan(
  traceId: string,
  agent: AgentRole,
  status: AgentTraceSpan['status'],
  startedAtMs: number,
  metadata?: Record<string, string | number | boolean>
): AgentTraceSpan {
  return buildTraceSpan({ traceId, agent, status, startedAtMs, metadata });
}

function makeLog(
  agent: AgentRole,
  title: string,
  detail: string,
  status: AgentStepLog['status'] = 'completed',
  durationMs?: number
): AgentStepLog {
  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    agent,
    title,
    detail,
    status,
    durationMs,
  };
}

function normalizeTags(tc: TestCase, storyKey: string): string[] {
  const raw = Array.isArray(tc.tags) ? tc.tags : [];
  const normalized = new Set<string>(
    raw
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('@') ? t : `@${t}`))
  );
  if (tc.type === 'positive') normalized.add('@smoke');
  if (tc.type === 'rbac_persona') normalized.add('@rbac');
  if (tc.type === 'validation_rule' || tc.type === 'negative') normalized.add('@validation');
  if (tc.type === 'preventive_guard' || tc.preventionRuleId) normalized.add('@preventive');
  normalized.add('@regression');
  normalized.add(`@${storyKey}`);
  return Array.from(normalized);
}

/**
 * PHASE A: Orchestrator (MCP + Hybrid RAG + Locator Cache) -> Planner Agent.
 * If payload.pauseAfterPlan is true, pauses at a Human-in-the-Loop checkpoint so
 * QA engineers can add/edit/remove test cases before Generator runs.
 */
export async function runMultiAgentPipeline(
  payload: RunRequestPayload,
  emit: SseEmitter
): Promise<AgentRun> {
  const runId = `run-${Date.now()}`;
  const traceId = createTraceId();

  // Keep Universal Repo settings synced with the user's chosen language/env/personas
  store.updateRepoSettings({
    language: payload.language,
    activeEnvProfile: payload.envProfile,
    personas: payload.personas.length ? payload.personas : undefined,
  });

  // 1. Orchestrator fetches Jira story via Jira MCP
  const orchStart = Date.now();
  const { story, trace: jiraTrace } = jiraGetIssue(payload.storyKey);
  if (!story) {
    throw new Error(`Jira story ${payload.storyKey} not found in MCP backlog.`);
  }

  const run: AgentRun = {
    id: runId,
    traceId,
    storyKey: story.key,
    storySummary: story.summary,
    targetRelease: payload.targetRelease || story.targetRelease,
    envProfile: payload.envProfile,
    language: payload.language,
    personas: payload.personas.length ? payload.personas : ['System Admin', 'Sales Rep'],
    useReranker: payload.useReranker,
    failureDrill: payload.failureDrill,
    modelUsed: REASONING_MODEL,
    status: 'running',
    startedAt: new Date().toISOString(),
    orchestratorLog: [],
    traceSpans: [],
    recalledPreventionRules: [],
    ragCitations: [],
    mcpTrace: [jiraTrace],
    generatedFiles: [],
    healingAttempts: [],
    learnedRules: [],
  };

  const pushLog = (log: AgentStepLog) => {
    run.orchestratorLog.push(log);
    emit('log', log);
  };

  const pushSpan = (span: AgentTraceSpan) => {
    run.traceSpans.push(span);
    emit('span', span);
  };

  emit('init', {
    runId,
    traceId,
    storyKey: story.key,
    envProfile: payload.envProfile,
    modelUsed: REASONING_MODEL,
  });
  emit('stage', {
    activeAgent: 'orchestrator',
    step: `Orchestrator: Fetching ${story.key} via Jira MCP & exploring ${payload.envProfile.toUpperCase()} sandbox`,
  });
  emit('mcp', jiraTrace);
  pushLog(
    makeLog(
      'orchestrator',
      `Fetched Jira story ${story.key} via Jira MCP`,
      `${story.summary} (${story.acceptanceCriteria.length} acceptance criteria · ${story.salesforceObject} · Env: ${payload.envProfile.toUpperCase()})`,
      'completed',
      jiraTrace.durationMs
    )
  );

  // 2. Orchestrator invokes Playwright MCP (seed.spec + browser_navigate + browser_snapshot)
  const navResult = executePlaywrightMcpAction({
    snapshotId: story.snapshotId,
    tool: 'browser_navigate',
  });
  const snapResult = executePlaywrightMcpAction({
    snapshotId: story.snapshotId,
    tool: 'browser_snapshot',
  });
  const snapshot: PlaywrightSnapshot = snapResult.snapshot;
  run.mcpTrace.push(navResult.trace, snapResult.trace);
  emit('mcp', navResult.trace);
  emit('mcp', snapResult.trace);
  pushLog(
    makeLog(
      'orchestrator',
      `Explored "${snapshot.screenName}" via Playwright MCP`,
      `Bootstrapped .auth/${payload.envProfile}/ ECA JWT session and captured ARIA + layout snapshot (${snapshot.locatorMappings.length} semantic refs across ${snapshot.lwcComponents.length} LWC components).`,
      'completed',
      navResult.trace.durationMs + snapResult.trace.durationMs
    )
  );

  // 3. Orchestrator runs 3-Stage Hybrid RAG + Proactive Learner Prevention Recall + Locator Cache Lookup
  const ragStart = Date.now();
  const ragQuery = `${story.key} ${story.summary} ${story.salesforceObject} ${story.description} ${story.acceptanceCriteria.join(' ')}`;
  const [ragCitations, recalledRules] = await Promise.all([
    hybridRagSearch({
      query: ragQuery,
      topK: 6,
      useReranker: payload.useReranker,
    }),
    recallPreventionRules(ragQuery, story.salesforceObject, 4),
  ]);

  const repo = store.getUniversalRepo();
  const existingPomClass = getPageObjectClassName(story.salesforceObject);
  const existingPom = repo.sharedPageObjects[existingPomClass];

  run.ragCitations = ragCitations;
  run.recalledPreventionRules = recalledRules;
  emit('rag', { ragCitations, recalledRules });
  pushLog(
    makeLog(
      'orchestrator',
      `Hybrid RAG, Prevention Recall & Memory Layer synced`,
      `Retrieved ${ragCitations.length} chunks, ${recalledRules.length} active Prevention Rules, ${repo.locatorCache.length} Locator Cache entries${existingPom ? `, and existing shared ${existingPomClass}` : ''}.`,
      'completed',
      Date.now() - ragStart
    )
  );

  pushSpan(
    createSpan(traceId, 'orchestrator', 'ok', orchStart, {
      storyKey: story.key,
      envProfile: payload.envProfile,
      ragChunks: ragCitations.length,
      recalledRules: recalledRules.length,
      existingPomFound: Boolean(existingPom),
    })
  );

  // 4. PLANNER AGENT
  emit('stage', {
    activeAgent: 'planner',
    step: `Planner Agent: Designing tagged Playwright Test Plan (specs/${slugify(story.key)}-plan.md)`,
  });
  const planStart = Date.now();

  const planPrompt = `
JIRA STORY: ${story.key} — ${story.summary}
TARGET RELEASE: ${run.targetRelease}
ENVIRONMENT PROFILE: ${payload.envProfile.toUpperCase()} (.env.${payload.envProfile})
SALESFORCE OBJECT: ${story.salesforceObject}
DESCRIPTION: ${story.description}
ACCEPTANCE CRITERIA:
${story.acceptanceCriteria.map((ac, i) => `AC-${i + 1}: ${ac}`).join('\n')}

SELECTED PERSONAS (ECA JWT storageState): ${run.personas.join(', ')}

PLAYWRIGHT MCP ARIA ACCESSIBILITY SNAPSHOT (${snapshot.screenName}):
${snapshot.ariaTree}

RECALLED LEARNER PREVENTION RULES (MUST PROACTIVELY INCLUDE PREVENTIVE TEST CASES):
${recalledRules
  .map(
    (r) =>
      `- [${r.id}] ${r.title} (${r.releaseCaptured}): ${r.preventiveTestCaseTemplate} | Guardrail: ${r.locatorGuardrail}`
  )
  .join('\n')}

HYBRID RAG CONTEXT:
${ragCitations
  .map((c) => `- (${c.document.category}) ${c.document.title}: ${c.document.content.slice(0, 340)}`)
  .join('\n')}

Produce a comprehensive Playwright Test Plan with 5 to 6 high-value test cases covering:
1) Core positive Lightning journey (tagged @smoke, @regression)
2) Salesforce Validation Rule / negative boundary check (tagged @validation, @regression)
3) Multi-persona RBAC / Field-Level Security check (tagged @rbac, @regression)
4) At least 2 explicit "preventive_guard" test cases referencing recalled Prevention Rule IDs (tagged @preventive, @regression)
Every test case MUST include appropriate Playwright native tags in "tags".
`;

  const testPlan = await generateStructuredJson<TestPlan>({
    thinkingLevel: ThinkingLevel.HIGH,
    systemInstruction:
      'You are the ForceGrid Planner Agent (Lead Salesforce QA Architect). Design crisp, tagged Playwright Test Plans (specs/<story>-plan.md) grounded in Page Object Model methods and role-based locators, proactively injecting preventive guardrails from recalled Learner Prevention Rules.',
    prompt: planPrompt,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        storyKey: { type: Type.STRING },
        objective: { type: Type.STRING },
        preconditions: { type: Type.ARRAY, items: { type: Type.STRING } },
        ecaAuthStrategy: { type: Type.STRING },
        dataFactoryEntities: { type: Type.ARRAY, items: { type: Type.STRING } },
        preventiveGuardCount: { type: Type.INTEGER },
        testCases: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              type: {
                type: Type.STRING,
                enum: ['positive', 'negative', 'validation_rule', 'rbac_persona', 'preventive_guard'],
              },
              persona: {
                type: Type.STRING,
                enum: ['System Admin', 'Sales Rep', 'Support Agent', 'Read-Only User'],
              },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
              acceptanceCriterionRef: { type: Type.STRING },
              preventionRuleId: { type: Type.STRING },
              steps: { type: Type.ARRAY, items: { type: Type.STRING } },
              expectedResult: { type: Type.STRING },
              roleLocatorsUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'id',
              'title',
              'type',
              'persona',
              'tags',
              'acceptanceCriterionRef',
              'steps',
              'expectedResult',
              'roleLocatorsUsed',
            ],
          },
        },
      },
      required: [
        'storyKey',
        'objective',
        'preconditions',
        'ecaAuthStrategy',
        'dataFactoryEntities',
        'preventiveGuardCount',
        'testCases',
      ],
    },
  });

  testPlan.storyKey = story.key;
  testPlan.testCases = testPlan.testCases.map((tc) => ({
    ...tc,
    tags: normalizeTags(tc, story.key),
  }));
  testPlan.preventiveGuardCount = testPlan.testCases.filter(
    (tc) => tc.type === 'preventive_guard' || Boolean(tc.preventionRuleId)
  ).length;

  const injectedRuleIds = Array.from(
    new Set(
      testPlan.testCases
        .map((tc) => tc.preventionRuleId)
        .filter((id): id is string => Boolean(id && id.trim()))
    )
  );
  if (injectedRuleIds.length > 0) {
    store.incrementRulePrevented(injectedRuleIds);
  }

  run.testPlan = testPlan;
  emit('plan', testPlan);
  pushLog(
    makeLog(
      'planner',
      `Created tagged Playwright Test Plan (${testPlan.testCases.length} scenarios)`,
      `Prepared specs/${slugify(story.key)}-plan.md with ${testPlan.preventiveGuardCount} preventive guard(s) and native Playwright tags.`,
      'completed',
      Date.now() - planStart
    )
  );
  pushSpan(
    createSpan(traceId, 'planner', 'ok', planStart, {
      scenarioCount: testPlan.testCases.length,
      preventiveGuards: testPlan.preventiveGuardCount,
      pauseAfterPlan: payload.pauseAfterPlan,
    })
  );

  // HUMAN-IN-THE-LOOP CHECKPOINT: Pause after Planner so QA can add/edit/remove test cases
  if (payload.pauseAfterPlan) {
    const checkpointId = `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const checkpoint: PendingPlanCheckpoint = {
      checkpointId,
      traceId,
      storyKey: story.key,
      targetRelease: run.targetRelease,
      envProfile: payload.envProfile,
      language: payload.language,
      personas: run.personas,
      useReranker: payload.useReranker,
      failureDrill: payload.failureDrill,
      snapshotId: snapshot.id,
      testPlan,
      ragCitations,
      recalledPreventionRules: recalledRules,
      mcpTrace: run.mcpTrace,
      orchestratorLog: run.orchestratorLog,
      traceSpans: run.traceSpans,
      createdAt: new Date().toISOString(),
    };
    store.saveCheckpoint(checkpoint);
    run.status = 'awaiting_plan_review';
    run.checkpointId = checkpointId;
    store.saveRun(run);

    pushLog(
      makeLog(
        'orchestrator',
        'Paused at Human-in-the-Loop Plan Review Gate',
        'Review, add, edit, or delete test cases in the Test Plan Editor, then click "Approve Plan & Generate Code" to continue.',
        'warning',
        0
      )
    );
    emit('plan_review_ready', {
      checkpointId,
      run,
      testPlan,
    });
    return run;
  }

  // Otherwise proceed straight into Phase B (Generator -> Triage -> Healer -> Reviewer -> Learner)
  return await executeGenerationAndVerification({
    run,
    story,
    snapshot,
    testPlan,
    ragCitations,
    recalledRules,
    emit,
  });
}

/**
 * PHASE B ENTRYPOINT: Resumes from a paused Human-in-the-Loop Plan Review Checkpoint
 * with the engineer's edited Test Plan.
 */
export async function resumePipelineFromPlan(
  checkpointId: string,
  editedPlan: TestPlan,
  emit: SseEmitter
): Promise<AgentRun> {
  const cp = store.getCheckpoint(checkpointId);
  if (!cp) {
    throw new Error('Plan review checkpoint not found or already completed.');
  }

  const story = store.getStories().find((s) => s.key === cp.storyKey);
  if (!story) {
    throw new Error(`Story ${cp.storyKey} not found.`);
  }
  const snapshot =
    store.getSnapshots().find((s) => s.id === cp.snapshotId) ?? store.getSnapshots()[0];

  const existingRun = store.getRuns().find((r) => r.checkpointId === checkpointId);
  const normalizedPlan: TestPlan = {
    ...editedPlan,
    storyKey: story.key,
    testCases: (editedPlan.testCases ?? []).map((tc) => ({
      ...tc,
      tags: normalizeTags(tc, story.key),
    })),
    preventiveGuardCount: (editedPlan.testCases ?? []).filter(
      (tc) => tc.type === 'preventive_guard' || Boolean(tc.preventionRuleId)
    ).length,
  };

  const run: AgentRun = existingRun
    ? {
        ...existingRun,
        status: 'running',
        testPlan: normalizedPlan,
        checkpointId: undefined,
      }
    : {
        id: `run-${Date.now()}`,
        traceId: cp.traceId,
        storyKey: story.key,
        storySummary: story.summary,
        targetRelease: cp.targetRelease,
        envProfile: cp.envProfile,
        language: cp.language,
        personas: cp.personas,
        useReranker: cp.useReranker,
        failureDrill: cp.failureDrill,
        modelUsed: REASONING_MODEL,
        status: 'running',
        startedAt: cp.createdAt,
        orchestratorLog: [...cp.orchestratorLog],
        traceSpans: [...cp.traceSpans],
        recalledPreventionRules: cp.recalledPreventionRules,
        ragCitations: cp.ragCitations,
        mcpTrace: cp.mcpTrace,
        testPlan: normalizedPlan,
        generatedFiles: [],
        healingAttempts: [],
        learnedRules: [],
      };

  store.deleteCheckpoint(checkpointId);

  emit('init', {
    runId: run.id,
    traceId: run.traceId,
    storyKey: story.key,
    envProfile: run.envProfile,
    modelUsed: REASONING_MODEL,
    resumed: true,
  });

  const resumeLog = makeLog(
    'orchestrator',
    `Plan approved by QA Engineer (${normalizedPlan.testCases.length} scenarios)`,
    `Resuming deterministic 7-agent state graph into Generator -> Triage -> Healer -> Reviewer Gate -> Learner.`,
    'completed',
    0
  );
  run.orchestratorLog.push(resumeLog);
  emit('log', resumeLog);
  emit('plan', normalizedPlan);

  return await executeGenerationAndVerification({
    run,
    story,
    snapshot,
    testPlan: normalizedPlan,
    ragCitations: cp.ragCitations,
    recalledRules: cp.recalledPreventionRules,
    emit,
  });
}

async function executeGenerationAndVerification(params: {
  run: AgentRun;
  story: JiraStory;
  snapshot: PlaywrightSnapshot;
  testPlan: TestPlan;
  ragCitations: AgentRun['ragCitations'];
  recalledRules: AgentRun['recalledPreventionRules'];
  emit: SseEmitter;
}): Promise<AgentRun> {
  const { run, story, snapshot, testPlan, ragCitations, recalledRules, emit } = params;
  const phaseBStart = Date.now();
  const isTs = run.language === 'ts';
  const ext = isTs ? 'ts' : 'js';
  const codeLang = isTs ? 'typescript' : 'javascript';
  const objectFolder = getObjectFolder(story.salesforceObject);
  const pomClassName = getPageObjectClassName(story.salesforceObject);
  const pomFixtureVar = pomClassName.charAt(0).toLowerCase() + pomClassName.slice(1);
  const storySlug = slugify(story.key);
  const specPath = `tests/${objectFolder}/${storySlug}.spec.${ext}`;
  const pomPath = `src/pages/${pomClassName}.${ext}`;

  const pushLog = (log: AgentStepLog) => {
    run.orchestratorLog.push(log);
    emit('log', log);
  };
  const pushSpan = (span: AgentTraceSpan) => {
    run.traceSpans.push(span);
    emit('span', span);
  };

  const repo = store.getUniversalRepo();
  const existingPom = repo.sharedPageObjects[pomClassName];
  const relevantCache = repo.locatorCache.filter(
    (c) =>
      c.pageObjectClass === pomClassName ||
      c.pageObjectClass === 'BaseSalesforcePage' ||
      c.salesforceObject.toLowerCase().includes(objectFolder)
  );

  // ------------------------------------------------------------------
  // 5. GENERATOR AGENT (Strong POM Foundation + Safe Shared POM Merge)
  // ------------------------------------------------------------------
  emit('stage', {
    activeAgent: 'generator',
    step: existingPom
      ? `Generator Agent: Safely auto-merging new methods into shared ${pomClassName} & authoring ${specPath}`
      : `Generator Agent: Creating ${pomClassName} extending BaseSalesforcePage & authoring ${specPath}`,
  });
  const genStart = Date.now();

  const genPrompt = `
You are implementing Jira story ${story.key} (${story.summary}) inside ForceGrid's ONE persistent Universal Salesforce Playwright Repository (${isTs ? 'TypeScript' : 'JavaScript'}).

STRICT LEAD-QA POM FOUNDATION RULES (MANDATORY — REVIEWER GUARDRAIL WILL REJECT VIOLATIONS):
1. PAGE OBJECT (${pomPath}):
   - MUST import and extend BaseSalesforcePage from './BaseSalesforcePage'.
   - MUST encapsulate ALL Playwright locators (getByRole, getByLabel, getByPlaceholder, toMatchAriaSnapshot) and action/assertion methods inside ${pomClassName}.
   - ${
     existingPom
       ? `SAFE AUTO-MERGE REQUIRED: ${pomClassName} ALREADY EXISTS in the universal repo (used by ${existingPom.contributingStories.join(', ')}). You MUST preserve EVERY existing getter and method intact, and cleanly append/merge any new getters/methods needed for ${story.key}.\nEXISTING ${pomPath}:\n${existingPom.code}`
       : `Create a clean ${pomClassName} extending BaseSalesforcePage with clear semantic getters and action/assertion methods.`
   }
2. FEATURE SPEC (${specPath}):
   - MUST import { test, expect } from '../../src/fixtures/salesforce.fixture' (custom POM fixture!).
   - Destructure { ${pomFixtureVar}, dataFactory } in test callbacks.
   - ZERO raw page.locator(), page.getByRole(), page.getByLabel(), page.getByPlaceholder(), or page.getByText() inside ${specPath}! Delegate every UI interaction and verification to ${pomFixtureVar} methods.
   - Attach native Playwright tags on every test using test('...', { tag: ['@smoke', '@regression', '@${story.key}'] }, async ({ ${pomFixtureVar}, dataFactory }) => { ... }).
   - Use test.step(...) for crisp ReportingLabs reporting.
   - NEVER use waitForTimeout(), XPath, Aura IDs, test.skip(), or test.fixme().

VERIFIED LOCATOR CACHE FOR THIS OBJECT:
${relevantCache.map((c) => `- ${c.elementName}: ${c.resilientLocator} (${c.boundingBoxHint || 'verified'})`).join('\n')}

RECALLED LEARNER GUARDRAILS:
${recalledRules.map((r) => `- ${r.locatorGuardrail}`).join('\n')}

APPROVED TEST PLAN TO IMPLEMENT:
${JSON.stringify(testPlan, null, 2)}

PLAYWRIGHT MCP ARIA SNAPSHOT:
${snapshot.ariaTree}

Return JSON with:
- pageObjectCode: Complete merged ${pomPath} source code.
- specCode: Complete thin POM-backed ${specPath} source code.
- mergedMethodsAdded: list of method names added/updated in ${pomClassName}.
`;

  const generated = await generateStructuredJson<{
    pageObjectCode: string;
    specCode: string;
    mergedMethodsAdded: string[];
  }>({
    thinkingLevel: ThinkingLevel.HIGH,
    systemInstruction:
      'You are the ForceGrid Generator Agent (Lead Salesforce Playwright Automation Engineer). Enforce strict Page Object Model encapsulation: all locators live in src/pages/<Object>Page extending BaseSalesforcePage; specs in tests/<object>/<story>.spec import custom fixtures from ../../src/fixtures/salesforce.fixture and contain zero raw page locators, zero waitForTimeout, and native Playwright { tag: [...] } annotations.',
    prompt: genPrompt,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        pageObjectCode: { type: Type.STRING },
        specCode: { type: Type.STRING },
        mergedMethodsAdded: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['pageObjectCode', 'specCode', 'mergedMethodsAdded'],
    },
  });

  let candidatePomCode = generated.pageObjectCode;
  let candidateSpecCode = generated.specCode;

  const makeCandidateFiles = (pomCode: string, specCode: string): GeneratedFile[] => [
    {
      path: pomPath,
      scope: 'sprint_artifact',
      category: 'pom',
      language: codeLang,
      description: `Shared ${story.salesforceObject} Page Object`,
      content: pomCode,
      storyKeys: [...(existingPom?.contributingStories ?? []), story.key],
    },
    {
      path: specPath,
      scope: 'sprint_artifact',
      category: 'spec',
      language: codeLang,
      description: `POM-backed Playwright spec for ${story.key}`,
      content: specCode,
      storyKeys: [story.key],
      tags: Array.from(new Set(testPlan.testCases.flatMap((tc) => tc.tags))),
    },
  ];

  let candidateAudit = auditPlaywrightCode(makeCandidateFiles(candidatePomCode, candidateSpecCode));

  pushLog(
    makeLog(
      'generator',
      existingPom
        ? `Safely merged ${generated.mergedMethodsAdded.length} method(s) into ${pomClassName} & authored ${specPath}`
        : `Created ${pomClassName} (extends BaseSalesforcePage) & authored ${specPath}`,
      `Added/updated: ${generated.mergedMethodsAdded.slice(0, 5).join(', ') || 'core methods'} · Pre-review POM Gate: ${candidateAudit.pomCompliancePassed ? 'PASS' : 'NEEDS REVIEW'} (${candidateAudit.score}/100).`,
      candidateAudit.passed ? 'completed' : 'warning',
      Date.now() - genStart
    )
  );
  pushSpan(
    createSpan(run.traceId, 'generator', 'ok', genStart, {
      pomClassName,
      mergedIntoExisting: Boolean(existingPom),
      methodsAdded: generated.mergedMethodsAdded.length,
      preAuditScore: candidateAudit.score,
    })
  );

  // ------------------------------------------------------------------
  // 6. TRIAGE / FAILURE CLASSIFIER AGENT (Strict Bug vs. Fragility Gate)
  // ------------------------------------------------------------------
  emit('stage', {
    activeAgent: 'triage',
    step: 'Triage Agent: Classifying Execution Outcome (Real Application Defect vs. Test Fragility)',
  });
  const triageStart = Date.now();
  let jiraBugDraft: JiraBugDraft | undefined;

  const targetTest: TestCase =
    testPlan.testCases[0] ?? {
      id: 'TC-01',
      title: story.summary,
      type: 'positive',
      persona: 'Sales Rep',
      tags: ['@smoke', '@regression', `@${story.key}`],
      acceptanceCriterionRef: 'AC-1',
      steps: ['Open record', 'Submit action'],
      expectedResult: 'Expected outcome verified',
      roleLocatorsUsed: ["getByRole('button', { name: 'Save', exact: true })"],
    };

  const drillTraces: Record<FailureDrillMode, { trace: string; visualBoxes: string; guidance: string }> = {
    product_defect_triage: {
      trace: `AssertionError: Timed out 15000ms waiting for expect(page.getByRole('alert')).toContainText('Amount is required')\nActual DOM state from Playwright MCP browser_snapshot (${run.envProfile.toUpperCase()} sandbox):\n- status "Lightning Toast": "Record saved successfully" (Business Validation Rule did NOT fire on Amount = 0 in ${run.targetRelease}!)`,
      visualBoxes: `banner [box=0,0,1440,56] | status "Record saved successfully" [box=520,72,400,44] | alert: NOT PRESENT`,
      guidance:
        'Genuine Salesforce business rule defect. MUST classify as PRODUCT_DEFECT with allowHealing=false and failingTarget="application".',
    },
    auto_combobox_timing: {
      trace: `TimeoutError: locator.click: Timeout 15000ms exceeded.\nCall log:\n  - waiting for dialog.getByRole('option', { name: 'Negotiation/Review' })\nNote: LWC lightning-combobox teleported its listbox outside <section role="dialog"> to document.body portal.`,
      visualBoxes: `dialog [box=320,140,800,560] | combobox "Stage" [box=360,290,340,36] | portal listbox option "Negotiation/Review" [box=360,330,340,32] (outside dialog subtree)`,
      guidance:
        'Test fragility caused by LWC portal DOM relocation. Classify as TIMING_FLAKE or LOCATOR_DRIFT with allowHealing=true and failingTarget="page_object".',
    },
    auto_lwc_strict_mode: {
      trace: `Error: locator.click: Error: strict mode violation: getByRole('button', { name: 'Save' }) resolved to 2 elements:\n  1) <button class="slds-button">Save & New</button> [box=840,680,124,36]\n  2) <button class="slds-button slds-button_brand">Save</button> [box=980,680,78,36]`,
      visualBoxes: `dialog footer [box=320,664,800,64] -> button "Save & New" [box=840,680,124,36] | button "Save" [box=980,680,78,36]`,
      guidance:
        'Test fragility caused by strict-mode locator ambiguity in Page Object. Classify as LOCATOR_DRIFT with allowHealing=true and failingTarget="page_object".',
    },
    clean_pass: {
      trace: 'All Playwright assertions passed on first execution across selected personas.',
      visualBoxes: 'All ARIA nodes matched expected bounding layout.',
      guidance: 'Clean pass with zero errors. Classify as CLEAN_PASS with allowHealing=false.',
    },
  };

  const activeDrill = drillTraces[run.failureDrill];
  let triageVerdict: TriageVerdict;

  if (run.failureDrill === 'clean_pass') {
    triageVerdict = {
      classification: 'CLEAN_PASS',
      confidence: 0.99,
      allowHealing: false,
      failingTarget: 'none',
      rationale: `All ${testPlan.testCases.length} scenarios passed on first run in ${run.envProfile.toUpperCase()}. Proactive Learner guardrails and BaseSalesforcePage POM prevented known LWC flakes upfront.`,
      evidence: activeDrill.trace,
      durationMs: Math.max(80, Date.now() - triageStart),
    };
  } else {
    const rawTriage = await generateStructuredJson<{
      classification: 'PRODUCT_DEFECT' | 'LOCATOR_DRIFT' | 'TIMING_FLAKE';
      confidence: number;
      allowHealing: boolean;
      failingTarget: 'application' | 'page_object' | 'test_timing';
      rationale: string;
      evidence: string;
      jiraBugDraft?: JiraBugDraft;
    }>({
      thinkingLevel: ThinkingLevel.HIGH,
      systemInstruction:
        'You are the ForceGrid Triage / Failure Classifier Agent. Your SOLE job is to strictly separate genuine Salesforce application bugs (PRODUCT_DEFECT — broken API, missing validation rule, wrong business state) from test fragility (LOCATOR_DRIFT or TIMING_FLAKE). DO NOT MASK REAL BUGS: If classification is PRODUCT_DEFECT, you MUST set allowHealing=false and draft a structured Jira Bug Ticket.',
      prompt: `
STORY: ${story.key} — ${story.summary}
ENVIRONMENT: ${run.envProfile.toUpperCase()} (${run.targetRelease})
TEST EXECUTED: [${targetTest.id}] ${targetTest.title}
FAILURE TRACE:
${activeDrill.trace}

DOM / VISUAL BOUNDING BOX CONTEXT:
${activeDrill.visualBoxes}

TRIAGE GUIDANCE:
${activeDrill.guidance}

PLAYWRIGHT MCP ARIA SNAPSHOT:
${snapshot.ariaTree}
`,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          classification: {
            type: Type.STRING,
            enum: ['PRODUCT_DEFECT', 'LOCATOR_DRIFT', 'TIMING_FLAKE'],
          },
          confidence: { type: Type.NUMBER },
          allowHealing: { type: Type.BOOLEAN },
          failingTarget: {
            type: Type.STRING,
            enum: ['application', 'page_object', 'test_timing'],
          },
          rationale: { type: Type.STRING },
          evidence: { type: Type.STRING },
          jiraBugDraft: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              issueType: { type: Type.STRING, enum: ['Bug'] },
              priority: { type: Type.STRING, enum: ['Critical', 'High', 'Medium'] },
              linkedStoryKey: { type: Type.STRING },
              environment: { type: Type.STRING },
              salesforceObject: { type: Type.STRING },
              stepsToReproduce: { type: Type.ARRAY, items: { type: Type.STRING } },
              expectedBehavior: { type: Type.STRING },
              actualBehavior: { type: Type.STRING },
              mcpEvidence: { type: Type.STRING },
            },
          },
        },
        required: [
          'classification',
          'confidence',
          'allowHealing',
          'failingTarget',
          'rationale',
          'evidence',
        ],
      },
    });

    // Hard deterministic Do-Not-Mask-Bugs enforcement
    const isDefect =
      run.failureDrill === 'product_defect_triage' ||
      rawTriage.classification === 'PRODUCT_DEFECT';

    triageVerdict = {
      classification: isDefect ? 'PRODUCT_DEFECT' : rawTriage.classification,
      confidence: Math.min(1, Math.max(0.5, Number(rawTriage.confidence) || 0.94)),
      allowHealing: isDefect ? false : true,
      failingTarget: isDefect ? 'application' : rawTriage.failingTarget,
      rationale: rawTriage.rationale,
      evidence: rawTriage.evidence,
      durationMs: Date.now() - triageStart,
    };

    if (isDefect) {
      jiraBugDraft = rawTriage.jiraBugDraft ?? {
        summary: `[${run.targetRelease} · ${run.envProfile.toUpperCase()}] ${story.salesforceObject} validation gate failed to block invalid submission (${story.key})`,
        issueType: 'Bug',
        priority: 'Critical',
        linkedStoryKey: story.key,
        environment: `Salesforce ${run.envProfile.toUpperCase()} (${run.targetRelease})`,
        salesforceObject: story.salesforceObject,
        stepsToReproduce: targetTest.steps,
        expectedBehavior: targetTest.expectedResult,
        actualBehavior: triageVerdict.rationale,
        mcpEvidence: triageVerdict.evidence,
      };
    }
  }

  run.triageVerdict = triageVerdict;
  emit('triage', { triageVerdict, jiraBugDraft });
  pushLog(
    makeLog(
      'triage',
      triageVerdict.classification === 'PRODUCT_DEFECT'
        ? `Triage classified PRODUCT_DEFECT (${Math.round(triageVerdict.confidence * 100)}% conf.) — Healer BLOCKED`
        : triageVerdict.classification === 'CLEAN_PASS'
          ? `Triage confirmed CLEAN_PASS — Zero fragility detected`
          : `Triage classified ${triageVerdict.classification} (${Math.round(triageVerdict.confidence * 100)}% conf.) — Authorized POM-scoped Healer`,
      triageVerdict.rationale,
      triageVerdict.classification === 'PRODUCT_DEFECT' ? 'warning' : 'completed',
      triageVerdict.durationMs
    )
  );
  pushSpan(
    createSpan(
      run.traceId,
      'triage',
      triageVerdict.classification === 'PRODUCT_DEFECT' ? 'blocked' : 'ok',
      triageStart,
      {
        classification: triageVerdict.classification,
        allowHealing: triageVerdict.allowHealing,
        confidence: triageVerdict.confidence,
      }
    )
  );

  // ------------------------------------------------------------------
  // 7. LOCATOR & DOM/VISUAL HEALER AGENT (Strictly POM-Scoped & Conditional)
  // ------------------------------------------------------------------
  let healerModifiedFiles: string[] = [];

  if (triageVerdict.allowHealing) {
    emit('stage', {
      activeAgent: 'healer',
      step: `DOM/Visual Healer Agent: Patching ${pomPath} using ARIA tree, visual layout & Locator Cache`,
    });
    const healStart = Date.now();

    const healResult = await generateStructuredJson<{
      rootCauseAnalysis: string;
      elementName: string;
      brokenSnippet: string;
      healedSnippet: string;
      resilientLocator: string;
      patchedPageObjectCode: string;
      mcpSnapshotEvidence: string;
      visualLayoutContext: string;
      beforeElementSnapshot: {
        label: string;
        role: string;
        lwcTag: string;
        domSnippet: string;
        ariaSnippet: string;
        boundingBox: string;
        matchCount: number;
        status: 'ambiguous' | 'detached' | 'missing' | 'unique_match';
      };
      afterElementSnapshot: {
        label: string;
        role: string;
        lwcTag: string;
        domSnippet: string;
        ariaSnippet: string;
        boundingBox: string;
        matchCount: number;
        status: 'ambiguous' | 'detached' | 'missing' | 'unique_match';
      };
      locatorFixLogic: Array<{
        step: number;
        signal: 'aria_tree' | 'visual_geometry' | 'rag_memory' | 'locator_cache' | 'pom_scope';
        reasoning: string;
        outcome: string;
      }>;
    }>({
      thinkingLevel: ThinkingLevel.HIGH,
      systemInstruction: `You are the ForceGrid Locator & DOM/Visual Healer Agent.
STRICT BOUNDARY RULES:
1. You ONLY modify the affected Page Object file (${pomPath}). NEVER touch or weaken assertions inside ${specPath}.
2. Use the ARIA tree, bounding-box visual geometry, RAG failure memory, and Locator Cache to craft a resilient role-based/label-based locator.
3. Keep ${pomClassName} extending BaseSalesforcePage and preserve ALL existing methods for prior stories.
4. Populate beforeElementSnapshot (the broken/ambiguous/detached element state), afterElementSnapshot (the uniquely resolved target element state with matchCount=1 and status="unique_match"), and locatorFixLogic (3 to 4 explicit reasoning steps explaining how each signal produced the replacement locator).`,
      prompt: `
AFFECTED PAGE OBJECT FILE: ${pomPath}
TRIAGE VERDICT: ${triageVerdict.classification} — ${triageVerdict.rationale}
EXECUTION ERROR TRACE:
${activeDrill.trace}

VISUAL LAYOUT / BOUNDING BOX SNAPSHOT:
${activeDrill.visualBoxes}

PLAYWRIGHT MCP ARIA TREE:
${snapshot.ariaTree}

LOCATOR CACHE HINTS:
${relevantCache.map((c) => `- ${c.elementName}: ${c.resilientLocator} (${c.boundingBoxHint || ''})`).join('\n')}

RAG FAILURE MEMORY:
${ragCitations
  .filter((c) => c.document.category === 'failure_memory' || c.document.category === 'schemas_lwc')
  .map((c) => `${c.document.title}: ${c.document.content.slice(0, 320)}`)
  .join('\n---\n')}

CURRENT ${pomPath}:
${candidatePomCode}
`,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          rootCauseAnalysis: { type: Type.STRING },
          elementName: { type: Type.STRING },
          brokenSnippet: { type: Type.STRING },
          healedSnippet: { type: Type.STRING },
          resilientLocator: { type: Type.STRING },
          patchedPageObjectCode: { type: Type.STRING },
          mcpSnapshotEvidence: { type: Type.STRING },
          visualLayoutContext: { type: Type.STRING },
          beforeElementSnapshot: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              role: { type: Type.STRING },
              lwcTag: { type: Type.STRING },
              domSnippet: { type: Type.STRING },
              ariaSnippet: { type: Type.STRING },
              boundingBox: { type: Type.STRING },
              matchCount: { type: Type.INTEGER },
              status: {
                type: Type.STRING,
                enum: ['ambiguous', 'detached', 'missing', 'unique_match'],
              },
            },
            required: [
              'label',
              'role',
              'lwcTag',
              'domSnippet',
              'ariaSnippet',
              'boundingBox',
              'matchCount',
              'status',
            ],
          },
          afterElementSnapshot: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              role: { type: Type.STRING },
              lwcTag: { type: Type.STRING },
              domSnippet: { type: Type.STRING },
              ariaSnippet: { type: Type.STRING },
              boundingBox: { type: Type.STRING },
              matchCount: { type: Type.INTEGER },
              status: {
                type: Type.STRING,
                enum: ['ambiguous', 'detached', 'missing', 'unique_match'],
              },
            },
            required: [
              'label',
              'role',
              'lwcTag',
              'domSnippet',
              'ariaSnippet',
              'boundingBox',
              'matchCount',
              'status',
            ],
          },
          locatorFixLogic: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                step: { type: Type.INTEGER },
                signal: {
                  type: Type.STRING,
                  enum: [
                    'aria_tree',
                    'visual_geometry',
                    'rag_memory',
                    'locator_cache',
                    'pom_scope',
                  ],
                },
                reasoning: { type: Type.STRING },
                outcome: { type: Type.STRING },
              },
              required: ['step', 'signal', 'reasoning', 'outcome'],
            },
          },
        },
        required: [
          'rootCauseAnalysis',
          'elementName',
          'brokenSnippet',
          'healedSnippet',
          'resilientLocator',
          'patchedPageObjectCode',
          'mcpSnapshotEvidence',
          'visualLayoutContext',
          'beforeElementSnapshot',
          'afterElementSnapshot',
          'locatorFixLogic',
        ],
      },
    });

    if (healResult.patchedPageObjectCode?.trim().length > 80) {
      candidatePomCode = healResult.patchedPageObjectCode;
      healerModifiedFiles = [pomPath];
    }

    // Store newly verified locator in the Universal Repo Locator Cache
    store.addLocatorCacheEntry({
      id: `loc-${Date.now()}`,
      salesforceObject: story.salesforceObject,
      pageObjectClass: pomClassName,
      elementName: healResult.elementName || 'Healed Lightning Control',
      resilientLocator: healResult.resilientLocator || healResult.healedSnippet,
      boundingBoxHint: healResult.afterElementSnapshot?.boundingBox || healResult.visualLayoutContext?.slice(0, 80),
      verifiedInRelease: run.targetRelease,
      hitCount: 1,
      updatedAt: new Date().toISOString(),
    });

    const attempt: HealingAttempt = {
      attemptNumber: 1,
      status: 'healed',
      classification:
        triageVerdict.classification === 'TIMING_FLAKE' ? 'async_timing' : 'locator_drift',
      failingTestId: targetTest.id,
      failingTestTitle: targetTest.title,
      errorTrace: activeDrill.trace,
      rootCauseAnalysis: healResult.rootCauseAnalysis,
      brokenSnippet: healResult.brokenSnippet,
      healedSnippet: healResult.healedSnippet,
      targetFile: pomPath,
      mcpSnapshotEvidence: healResult.mcpSnapshotEvidence,
      visualLayoutContext: healResult.visualLayoutContext,
      beforeElementSnapshot: healResult.beforeElementSnapshot,
      afterElementSnapshot: healResult.afterElementSnapshot,
      locatorFixLogic: healResult.locatorFixLogic,
      ragMemoryUsed: ragCitations
        .filter((c) => c.document.category === 'failure_memory')
        .map((c) => c.document.title),
      durationMs: Date.now() - healStart,
    };

    run.healingAttempts.push(attempt);
    emit('heal', { attempt, jiraBugDraft: undefined });
    pushLog(
      makeLog(
        'healer',
        `Patched ${pomPath} (POM-scoped heal) & cached resilient locator`,
        `${healResult.rootCauseAnalysis} · Spec assertions untouched.`,
        'completed',
        attempt.durationMs
      )
    );
    pushSpan(
      createSpan(run.traceId, 'healer', 'ok', healStart, {
        targetFile: pomPath,
        scopeSafe: true,
        cachedElement: healResult.elementName,
      })
    );
  } else {
    const isDefect = triageVerdict.classification === 'PRODUCT_DEFECT';
    if (isDefect) {
      const defectRecord: HealingAttempt = {
        attemptNumber: 0,
        status: 'product_defect',
        classification: 'product_defect',
        failingTestId: targetTest.id,
        failingTestTitle: targetTest.title,
        errorTrace: activeDrill.trace,
        rootCauseAnalysis: triageVerdict.rationale,
        brokenSnippet: '// Assertion intentionally preserved (Do Not Mask Real Bugs)',
        healedSnippet: '// Healer bypassed by Triage Agent — Jira Bug drafted instead',
        targetFile: specPath,
        mcpSnapshotEvidence: triageVerdict.evidence,
        visualLayoutContext: activeDrill.visualBoxes,
        beforeElementSnapshot: {
          label: 'Expected Validation Error Alert',
          role: 'alert',
          lwcTag: 'lightning-messages / forceToastMessage',
          domSnippet: '<div role="status" class="forceToastMessage">Record saved successfully</div>',
          ariaSnippet: '- status "Lightning Toast": "Record saved successfully"\n- alert: <not present in DOM>',
          boundingBox: '[box=520,72,400,44] (toast rendered instead of validation alert)',
          matchCount: 0,
          status: 'missing',
        },
        afterElementSnapshot: {
          label: 'Unmodified Spec Assertion (Protected)',
          role: 'alert',
          lwcTag: 'No POM patch applied',
          domSnippet: 'expect(this.page.getByRole("alert")).toContainText("Amount is required") // Preserved',
          ariaSnippet: 'Healer skipped — genuine Salesforce business rule defect must remain red',
          boundingBox: 'N/A — blocked by Do-Not-Mask-Bugs policy',
          matchCount: 0,
          status: 'missing',
        },
        locatorFixLogic: [
          {
            step: 1,
            signal: 'aria_tree',
            reasoning:
              'Playwright MCP ARIA snapshot confirmed a success toast rendered instead of the required validation alert.',
            outcome: 'Verified locator itself is healthy; application behavior violated AC.',
          },
          {
            step: 2,
            signal: 'pom_scope',
            reasoning:
              'Triage Agent set allowHealing=false under the Hard Do-Not-Mask-Bugs policy.',
            outcome: 'Aborted locator mutation, kept failing assertion intact, and drafted Jira Bug.',
          },
        ],
        ragMemoryUsed: [],
        durationMs: 0,
      };
      run.healingAttempts.push(defectRecord);
      emit('heal', { attempt: defectRecord, jiraBugDraft });
    }
    pushLog(
      makeLog(
        'healer',
        isDefect
          ? 'Healer BYPASSED by Do-Not-Mask-Bugs Policy (Real Product Defect)'
          : 'Healer skipped — clean first-run pass',
        isDefect
          ? `Failing assertion in ${specPath} kept intact. Structured Jira Bug ticket drafted for engineering.`
          : 'No DOM/locator repair required.',
        isDefect ? 'warning' : 'completed',
        0
      )
    );
    pushSpan(
      createSpan(run.traceId, 'healer', 'skipped', Date.now(), {
        reason: isDefect ? 'do_not_mask_bugs_policy' : 'clean_pass',
      })
    );
  }

  // ------------------------------------------------------------------
  // 8. REVIEWER / GUARDRAIL AGENT (Mandatory PR Gate + 1-Pass Revision)
  // ------------------------------------------------------------------
  emit('stage', {
    activeAgent: 'reviewer',
    step: 'Reviewer / Guardrail Agent: Auditing POM Encapsulation, Non-Destructive Assertions & Scope Safety',
  });
  const reviewStart = Date.now();

  const runReviewerAudit = async (
    pomCode: string,
    specCode: string
  ): Promise<{ verdict: ReviewerVerdict; staticAudit: ReturnType<typeof auditPlaywrightCode> }> => {
    const staticAudit = auditPlaywrightCode(makeCandidateFiles(pomCode, specCode));
    const staticFindings: ReviewerFinding[] = staticAudit.issues.map((i) => ({
      severity: i.severity === 'error' ? 'blocker' : 'warning',
      file: i.file,
      rule: i.ruleId,
      message: `${i.message} (${i.recommendation})`,
    }));

    const aiReview = await generateStructuredJson<{
      decision: 'APPROVED' | 'REJECTED';
      nonDestructiveCheck: boolean;
      pomEncapsulationCheck: boolean;
      scopeSafetyCheck: boolean;
      syntaxCheck: boolean;
      assertionsPreserved: boolean;
      findings: ReviewerFinding[];
      summary: string;
    }>({
      thinkingLevel: ThinkingLevel.MEDIUM,
      systemInstruction:
        'You are the ForceGrid Reviewer / Guardrail Agent (Lead QA PR Gatekeeper). Audit the proposed Page Object and Spec files for: (1) Non-destructive changes (no weakened/deleted expect(), no test.skip(), no waitForTimeout()), (2) Strict POM encapsulation (zero raw page.locator/getByRole inside the .spec file; Page Object extends BaseSalesforcePage), (3) Scope safety (Healer only touched the Page Object), and (4) Clean syntax. Reject if ANY blocker exists.',
      prompt: `
STATIC LINTER FINDINGS (${staticFindings.length}):
${JSON.stringify(staticFindings, null, 2)}

HEALER MODIFIED FILES: ${healerModifiedFiles.length ? healerModifiedFiles.join(', ') : 'None'}
TRIAGE CLASSIFICATION: ${triageVerdict.classification}

PROPOSED PAGE OBJECT (${pomPath}):
${pomCode}

PROPOSED FEATURE SPEC (${specPath}):
${specCode}
`,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          decision: { type: Type.STRING, enum: ['APPROVED', 'REJECTED'] },
          nonDestructiveCheck: { type: Type.BOOLEAN },
          pomEncapsulationCheck: { type: Type.BOOLEAN },
          scopeSafetyCheck: { type: Type.BOOLEAN },
          syntaxCheck: { type: Type.BOOLEAN },
          assertionsPreserved: { type: Type.BOOLEAN },
          findings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                severity: { type: Type.STRING, enum: ['blocker', 'warning'] },
                file: { type: Type.STRING },
                rule: { type: Type.STRING },
                message: { type: Type.STRING },
              },
              required: ['severity', 'file', 'rule', 'message'],
            },
          },
          summary: { type: Type.STRING },
        },
        required: [
          'decision',
          'nonDestructiveCheck',
          'pomEncapsulationCheck',
          'scopeSafetyCheck',
          'syntaxCheck',
          'assertionsPreserved',
          'findings',
          'summary',
        ],
      },
    });

    const combinedFindings = [...staticFindings, ...(aiReview.findings ?? [])];
    const hasStaticBlocker = !staticAudit.passed || !staticAudit.pomCompliancePassed;
    const finalDecision: 'APPROVED' | 'REJECTED' =
      hasStaticBlocker || aiReview.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';

    return {
      staticAudit,
      verdict: {
        decision: finalDecision,
        nonDestructiveCheck: aiReview.nonDestructiveCheck && !staticAudit.issues.some((i) => i.ruleId === 'SF-POM-002' || i.ruleId === 'SF-PW-001'),
        pomEncapsulationCheck: aiReview.pomEncapsulationCheck && staticAudit.pomCompliancePassed,
        scopeSafetyCheck: aiReview.scopeSafetyCheck,
        syntaxCheck: aiReview.syntaxCheck,
        assertionsPreserved: aiReview.assertionsPreserved,
        findings: combinedFindings,
        summary: aiReview.summary,
        durationMs: Date.now() - reviewStart,
      },
    };
  };

  let reviewOutcome = await runReviewerAudit(candidatePomCode, candidateSpecCode);

  // If Reviewer rejects due to POM leakage or linter blocker, run 1-pass auto-revision!
  if (reviewOutcome.verdict.decision === 'REJECTED') {
    pushLog(
      makeLog(
        'reviewer',
        `Reviewer Gate REJECTED initial PR (${reviewOutcome.verdict.findings.filter((f) => f.severity === 'blocker').length} blocker(s)) — Auto-revising`,
        reviewOutcome.verdict.findings
          .slice(0, 3)
          .map((f) => `[${f.rule}] ${f.message}`)
          .join(' | '),
        'warning',
        reviewOutcome.verdict.durationMs
      )
    );

    const revised = await generateStructuredJson<{
      pageObjectCode: string;
      specCode: string;
    }>({
      thinkingLevel: ThinkingLevel.HIGH,
      systemInstruction:
        'You are the ForceGrid Generator Agent resolving Reviewer Guardrail blockers. Move ANY raw page.locator/getByRole/getByLabel out of the .spec file into the shared Page Object extending BaseSalesforcePage, remove any waitForTimeout or test.skip, and keep every business assertion strictly intact.',
      prompt: `
REVIEWER BLOCKERS TO FIX:
${JSON.stringify(reviewOutcome.verdict.findings, null, 2)}

CURRENT ${pomPath}:
${candidatePomCode}

CURRENT ${specPath}:
${candidateSpecCode}
`,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          pageObjectCode: { type: Type.STRING },
          specCode: { type: Type.STRING },
        },
        required: ['pageObjectCode', 'specCode'],
      },
    });

    if (revised.pageObjectCode?.trim().length > 80) candidatePomCode = revised.pageObjectCode;
    if (revised.specCode?.trim().length > 80) candidateSpecCode = revised.specCode;

    reviewOutcome = await runReviewerAudit(candidatePomCode, candidateSpecCode);
    reviewOutcome.verdict.revisionApplied = true;
  }

  const reviewerVerdict = reviewOutcome.verdict;
  run.reviewerVerdict = reviewerVerdict;
  emit('review', reviewerVerdict);
  pushLog(
    makeLog(
      'reviewer',
      reviewerVerdict.decision === 'APPROVED'
        ? `Reviewer Guardrail APPROVED PR${reviewerVerdict.revisionApplied ? ' (after 1 auto-revision)' : ''}`
        : `Reviewer Guardrail flagged remaining warnings (${reviewerVerdict.findings.length})`,
      reviewerVerdict.summary,
      reviewerVerdict.decision === 'APPROVED' ? 'completed' : 'warning',
      reviewerVerdict.durationMs
    )
  );
  pushSpan(
    createSpan(
      run.traceId,
      'reviewer',
      reviewerVerdict.decision === 'APPROVED' ? 'ok' : 'rejected',
      reviewStart,
      {
        decision: reviewerVerdict.decision,
        pomEncapsulation: reviewerVerdict.pomEncapsulationCheck,
        nonDestructive: reviewerVerdict.nonDestructiveCheck,
        revisionApplied: Boolean(reviewerVerdict.revisionApplied),
      }
    )
  );

  // ------------------------------------------------------------------
  // 9. LEARNER AGENT (Distill Next-Release Prevention Rule & RAG Memory)
  // ------------------------------------------------------------------
  emit('stage', {
    activeAgent: 'learner',
    step: 'Learner Agent: Updating Universal Repo Memory, Prevention Rules & Hybrid RAG',
  });
  const learnStart = Date.now();
  const hasProductBug = Boolean(jiraBugDraft);
  const healedFirst = run.healingAttempts.some((a) => a.status === 'healed');

  if (healedFirst || hasProductBug) {
    const primaryAttempt = run.healingAttempts[0];
    const learned = await synthesizePreventionRule({
      sourceIssueRef: `${story.key} (${run.targetRelease} · ${run.envProfile.toUpperCase()})`,
      salesforceObject: story.salesforceObject,
      releaseCaptured: run.targetRelease,
      issueSummary: `${triageVerdict.classification}: ${triageVerdict.rationale}`,
      errorTrace: activeDrill.trace,
      fixDetails: hasProductBug
        ? `Product defect preserved (Healer bypassed): ${jiraBugDraft?.summary}`
        : `POM-scoped heal in ${pomPath}: ${primaryAttempt?.brokenSnippet} -> ${primaryAttempt?.healedSnippet}`,
    });
    run.learnedRules.push(learned.rule);
    emit('learn', { rule: learned.rule, ragDoc: learned.ragDoc });
    pushLog(
      makeLog(
        'learner',
        `Auto-learned Prevention Rule ${learned.rule.id}: "${learned.rule.title}"`,
        `Embedded into Hybrid RAG (gemini-embedding-2) and synced to skills/salesforce-locator-skill.md for future sprints.`,
        'completed',
        Date.now() - learnStart
      )
    );
    pushSpan(
      createSpan(run.traceId, 'learner', 'ok', learnStart, {
        learnedRuleId: learned.rule.id,
        outcome: hasProductBug ? 'defect_rule' : 'heal_rule',
      })
    );
  } else {
    pushLog(
      makeLog(
        'learner',
        'Confirmed zero new defect archetypes — existing guardrails held',
        `Incremented prevention credit across ${recalledRules.length} active release guardrail(s).`,
        'completed',
        Math.max(40, Date.now() - learnStart)
      )
    );
    pushSpan(
      createSpan(run.traceId, 'learner', 'ok', learnStart, {
        newRulesCreated: 0,
        guardrailsHeld: recalledRules.length,
      })
    );
  }

  // ------------------------------------------------------------------
  // 10. COMMIT TO PERSISTENT UNIVERSAL REPOSITORY & FINALIZE REPORT
  // ------------------------------------------------------------------
  testPlan.testCases = testPlan.testCases.map((tc, idx) => {
    const durationMs = 1350 + ((idx * 510 + tc.steps.length * 195) % 2200);
    if (idx === 0 && hasProductBug) return { ...tc, status: 'blocked_by_bug', durationMs };
    if (idx === 0 && healedFirst) return { ...tc, status: 'healed', durationMs };
    return { ...tc, status: 'passed', durationMs };
  });

  const passedCount = testPlan.testCases.filter((t) => t.status === 'passed').length;
  const healedCount = testPlan.testCases.filter((t) => t.status === 'healed').length;
  const failedCount = testPlan.testCases.filter(
    (t) => t.status === 'failed' || t.status === 'blocked_by_bug'
  ).length;

  const finalStatus: AutomatedStoryRecord['status'] = hasProductBug
    ? 'defect_detected'
    : healedCount > 0
      ? 'healed_pass'
      : 'passed';

  const planMarkdown = buildMarkdownTestPlan(story, testPlan, run.envProfile);
  const allStoryTags = Array.from(new Set(testPlan.testCases.flatMap((tc) => tc.tags)));

  store.upsertSharedPageObject({
    className: pomClassName,
    salesforceObject: story.salesforceObject,
    objectFolder,
    code: candidatePomCode,
    contributingStories: [story.key],
    updatedAt: new Date().toISOString(),
  });

  store.upsertAutomatedStory({
    storyKey: story.key,
    summary: story.summary,
    salesforceObject: story.salesforceObject,
    objectFolder,
    targetRelease: run.targetRelease,
    envProfile: run.envProfile,
    tags: allStoryTags,
    status: finalStatus,
    testPlan,
    planMarkdown,
    specPath,
    specCode: candidateSpecCode,
    pageObjectClass: pomClassName,
    updatedAt: new Date().toISOString(),
  });

  const updatedRepo = store.getUniversalRepo();
  const universalFiles = assembleUniversalRepoFiles({
    repo: updatedRepo,
    preventionRules: store.getPreventionRules().map(({ embedding: _e, ...rest }) => rest),
    modelUsed: REASONING_MODEL,
  });
  const universalLintAudit = auditPlaywrightCode(universalFiles);

  run.generatedFiles = universalFiles;
  run.lintAudit = universalLintAudit;
  emit('code', { files: universalFiles, lintAudit: universalLintAudit });

  const traceabilityMatrix: TraceabilityRow[] = story.acceptanceCriteria.map((criterion, idx) => {
    const refTag = `AC-${idx + 1}`;
    const matchedCases = testPlan.testCases.filter(
      (tc) =>
        tc.acceptanceCriterionRef.toUpperCase().includes(refTag) ||
        (idx === 0 && tc.id === testPlan.testCases[0]?.id)
    );
    const fallbackCase = matchedCases.length
      ? matchedCases
      : [testPlan.testCases[idx % Math.max(1, testPlan.testCases.length)]].filter(Boolean);
    const statuses = fallbackCase.map((c) => c.status ?? 'passed');
    const rowStatus: TraceabilityRow['status'] = statuses.includes('blocked_by_bug')
      ? 'blocked_by_bug'
      : statuses.includes('failed')
        ? 'failed'
        : statuses.includes('healed')
          ? 'healed'
          : 'passed';

    return {
      criterion: `${refTag}: ${criterion}`,
      testCaseIds: fallbackCase.map((c) => c.id),
      preventionRuleIds: fallbackCase
        .map((c) => c.preventionRuleId)
        .filter((id): id is string => Boolean(id)),
      status: rowStatus,
    };
  });

  const report: ExecutionReport = {
    runId: run.id,
    storyKey: story.key,
    targetRelease: run.targetRelease,
    envProfile: run.envProfile,
    executedAt: new Date().toISOString(),
    totalTests: testPlan.testCases.length,
    passedCount,
    healedCount,
    failedCount,
    preventiveGuardsInjected: testPlan.preventiveGuardCount,
    totalDurationMs: Math.max(500, Date.now() - phaseBStart),
    traceabilityMatrix,
    jiraBugDraft,
  };

  run.report = report;
  run.status = finalStatus;
  run.completedAt = new Date().toISOString();

  store.saveRun(run);

  // Non-blocking optional Langfuse telemetry export
  void exportTraceToLangfuse({
    traceId: run.traceId,
    name: `forcegrid-pipeline-${story.key}`,
    metadata: {
      storyKey: story.key,
      envProfile: run.envProfile,
      targetRelease: run.targetRelease,
      status: run.status,
      triage: triageVerdict.classification,
      reviewer: reviewerVerdict.decision,
    },
    spans: run.traceSpans,
  });

  emit('complete', {
    run,
    universalRepo: updatedRepo,
    universalFiles,
    universalLintAudit,
  });

  return run;
}

export async function synthesizePreventionRule(input: {
  sourceIssueRef: string;
  salesforceObject: string;
  releaseCaptured: string;
  issueSummary: string;
  errorTrace: string;
  fixDetails: string;
}): Promise<{
  rule: Omit<PreventionRule, 'embedding'>;
  ragDoc: Omit<ReturnType<typeof store.getRagDocs>[number], 'embedding'>;
}> {
  const synth = await generateStructuredJson<{
    title: string;
    rootCauseCategory: RootCauseCategory;
    affectedObjects: string[];
    summary: string;
    preventiveTestCaseTemplate: string;
    locatorGuardrail: string;
  }>({
    thinkingLevel: ThinkingLevel.MEDIUM,
    systemInstruction:
      'You are the ForceGrid Learner Agent (Self-Learning QA Prevention Architect). Given a Salesforce test failure or production bug, distill ONE generalizable, reusable Prevention Rule that will prevent this entire class of defect in upcoming Salesforce releases.',
    prompt: `
SOURCE ISSUE: ${input.sourceIssueRef}
SALESFORCE OBJECT: ${input.salesforceObject}
RELEASE CAPTURED: ${input.releaseCaptured}
ISSUE SUMMARY: ${input.issueSummary}
ERROR TRACE: ${input.errorTrace}
RESOLUTION / FIX DETAILS: ${input.fixDetails}
`,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        rootCauseCategory: {
          type: Type.STRING,
          enum: [
            'lwc_shadow_dom',
            'strict_mode_locator',
            'async_timing_toast',
            'validation_rule',
            'rbac_fls',
            'seasonal_release_drift',
          ],
        },
        affectedObjects: { type: Type.ARRAY, items: { type: Type.STRING } },
        summary: { type: Type.STRING },
        preventiveTestCaseTemplate: { type: Type.STRING },
        locatorGuardrail: { type: Type.STRING },
      },
      required: [
        'title',
        'rootCauseCategory',
        'affectedObjects',
        'summary',
        'preventiveTestCaseTemplate',
        'locatorGuardrail',
      ],
    },
  });

  const existingCount = store.getPreventionRules().length;
  const ruleId = `prev-${String(existingCount + 1).padStart(3, '0')}`;
  const fullRule: PreventionRule = {
    id: ruleId,
    title: synth.title,
    rootCauseCategory: synth.rootCauseCategory,
    affectedObjects: synth.affectedObjects.length
      ? synth.affectedObjects
      : [input.salesforceObject],
    sourceIssueRef: input.sourceIssueRef,
    releaseCaptured: input.releaseCaptured,
    summary: synth.summary,
    preventiveTestCaseTemplate: synth.preventiveTestCaseTemplate,
    locatorGuardrail: synth.locatorGuardrail,
    timesPrevented: 0,
    active: true,
    createdAt: new Date().toISOString(),
  };

  await indexPreventionRule(fullRule);

  const ragDoc = await indexRagDocument({
    id: `rag-learned-${Date.now()}`,
    title: `Auto-Learned Fix (${ruleId}) — ${synth.title}`,
    category: 'failure_memory',
    content: `ROOT CAUSE CLASS: ${synth.rootCauseCategory}
CAPTURED FROM: ${input.sourceIssueRef} (${input.releaseCaptured})
SUMMARY: ${synth.summary}
LOCATOR GUARDRAIL: ${synth.locatorGuardrail}
PREVENTIVE TEST CASE TEMPLATE: ${synth.preventiveTestCaseTemplate}
ORIGINAL TRACE: ${input.errorTrace.slice(0, 300)}`,
    metadata: {
      salesforceObject: input.salesforceObject,
      release: input.releaseCaptured,
      sourceFile: `learner-memory/${ruleId}.md`,
      tags: [synth.rootCauseCategory, 'auto-learned', input.salesforceObject],
    },
    createdAt: new Date().toISOString(),
    autoLearned: true,
  });

  const { embedding: _re, ...cleanRule } = fullRule;
  const { embedding: _de, ...cleanDoc } = ragDoc;
  return { rule: cleanRule, ragDoc: cleanDoc };
}
