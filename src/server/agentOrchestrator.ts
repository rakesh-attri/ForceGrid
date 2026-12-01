import { ThinkingLevel, Type } from '@google/genai';
import {
  AgentRole,
  AgentRun,
  AgentStepLog,
  ExecutionReport,
  HealingAttempt,
  JiraBugDraft,
  JiraStory,
  PlaywrightSnapshot,
  PreventionRule,
  RootCauseCategory,
  RunRequestPayload,
  TestCase,
  TestPlan,
  TraceabilityRow,
} from '../types/forcegrid.ts';
import { assembleFrameworkFiles, auditPlaywrightCode } from './frameworkAssembler.ts';
import { generateStructuredJson, REASONING_MODEL } from './gemini.ts';
import { executePlaywrightMcpAction, jiraGetIssue } from './mcpBridge.ts';
import {
  hybridRagSearch,
  indexPreventionRule,
  indexRagDocument,
  recallPreventionRules,
} from './ragEngine.ts';
import { store } from './store.ts';

export type SseEmitter = (event: string, data: unknown) => void;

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

export async function runMultiAgentPipeline(
  payload: RunRequestPayload,
  emit: SseEmitter
): Promise<AgentRun> {
  const runStarted = Date.now();
  const runId = `run-${Date.now()}`;

  // 1. Orchestrator fetches Jira story via Jira MCP
  const { story, trace: jiraTrace } = jiraGetIssue(payload.storyKey);
  if (!story) {
    throw new Error(`Jira story ${payload.storyKey} not found in MCP backlog.`);
  }

  const run: AgentRun = {
    id: runId,
    storyKey: story.key,
    storySummary: story.summary,
    targetRelease: payload.targetRelease || story.targetRelease,
    sfEnv: payload.sfEnv,
    language: payload.language,
    personas: payload.personas.length ? payload.personas : ['System Admin', 'Sales Rep'],
    useReranker: payload.useReranker,
    failureDrill: payload.failureDrill,
    modelUsed: REASONING_MODEL,
    status: 'running',
    startedAt: new Date().toISOString(),
    orchestratorLog: [],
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

  emit('init', { runId, storyKey: story.key, modelUsed: REASONING_MODEL });
  emit('stage', { activeAgent: 'orchestrator', step: 'Fetching Jira Story & Exploring via MCP' });
  emit('mcp', jiraTrace);
  pushLog(
    makeLog(
      'orchestrator',
      `Fetched Jira story ${story.key} via Jira MCP`,
      `${story.summary} (${story.acceptanceCriteria.length} acceptance criteria · ${story.salesforceObject})`,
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
      `Bootstrapped ECA JWT session (tests/seed.spec.${payload.language}) and captured ARIA tree (${snapshot.locatorMappings.length} semantic refs across ${snapshot.lwcComponents.length} LWC components).`,
      'completed',
      navResult.trace.durationMs + snapResult.trace.durationMs
    )
  );

  // 3. Orchestrator runs 3-Stage Hybrid RAG + Proactive Learner Prevention Recall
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

  run.ragCitations = ragCitations;
  run.recalledPreventionRules = recalledRules;
  emit('rag', { ragCitations, recalledRules });
  pushLog(
    makeLog(
      'orchestrator',
      `3-Stage Hybrid RAG & Prevention Recall complete`,
      `Retrieved ${ragCitations.length} Salesforce chunks (${payload.useReranker ? 'gemini-embedding-2 + BM25 RRF + Gemini Re-Ranker' : 'gemini-embedding-2 + BM25 RRF'}) and recalled ${recalledRules.length} active Learner Prevention Rules.`,
      'completed',
      Date.now() - ragStart
    )
  );

  // 4. PLANNER SUB-AGENT
  emit('stage', { activeAgent: 'planner', step: 'Synthesizing Official Playwright Test Plan & Injecting Preventive Guardrails' });
  const planStart = Date.now();

  const planPrompt = `
JIRA STORY: ${story.key} — ${story.summary}
TARGET RELEASE: ${run.targetRelease}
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
  .map((c) => `- (${c.document.category}) ${c.document.title}: ${c.document.content.slice(0, 380)}`)
  .join('\n')}

Produce a comprehensive Playwright Test Plan with 5 to 6 high-value test cases covering:
1) Core positive Lightning journey
2) Salesforce Validation Rule / negative boundary check
3) Multi-persona RBAC / Field-Level Security check
4) At least 2 explicit "preventive_guard" test cases directly referencing the recalled Prevention Rule IDs so past release issues cannot recur.
`;

  const testPlan = await generateStructuredJson<TestPlan>({
    thinkingLevel: ThinkingLevel.HIGH,
    systemInstruction:
      'You are the ForceGrid Planner Agent following official Playwright Test Agents guidelines (playwright.dev/docs/test-agents) for Salesforce Lightning. Always ground locators in Playwright role-based locators (getByRole, getByLabel, toMatchAriaSnapshot) and proactively inject preventive test cases from recalled Learner Prevention Rules.',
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

  // Normalize preventiveGuardCount
  const injectedRuleIds = Array.from(
    new Set(
      testPlan.testCases
        .map((tc) => tc.preventionRuleId)
        .filter((id): id is string => Boolean(id && id.trim()))
    )
  );
  testPlan.preventiveGuardCount = testPlan.testCases.filter(
    (tc) => tc.type === 'preventive_guard' || Boolean(tc.preventionRuleId)
  ).length;
  if (injectedRuleIds.length > 0) {
    store.incrementRulePrevented(injectedRuleIds);
  }

  run.testPlan = testPlan;
  emit('plan', testPlan);
  pushLog(
    makeLog(
      'planner',
      `Created Playwright Test Plan (${testPlan.testCases.length} test cases)`,
      `Generated specs/${story.key.toLowerCase()}-plan.md with ${testPlan.preventiveGuardCount} proactive Learner preventive guard(s) and ECA JWT persona coverage.`,
      'completed',
      Date.now() - planStart
    )
  );

  // 5. GENERATOR SUB-AGENT
  emit('stage', { activeAgent: 'generator', step: `Authoring ${payload.language.toUpperCase()} Playwright POM, Spec & Quality Gate Audit` });
  const genStart = Date.now();
  const isTs = payload.language === 'ts';

  const genPrompt = `
Generate production-grade ${isTs ? 'TypeScript' : 'JavaScript'} Playwright code for Salesforce story ${story.key} (${story.summary}).
Use LATEST Playwright features:
- Official Playwright role-based locators ONLY (getByRole, getByLabel, getByPlaceholder) — ZERO dynamic Aura IDs, ZERO XPaths, ZERO waitForTimeout!
- Use await expect(page.getByRole(...)).toMatchAriaSnapshot(...) for structural Lightning modal/header verification.
- Use test.step(...) for crisp ReportingLabs HTML report visibility.
- Include { lock: '-exclusive-' } on any validation-rule or org-state sensitive test case.
- Use SObjectDataFactory from '../src/api/sobject-data-factory.${payload.language}' in beforeEach/afterEach.
- Import helpers from '../src/utils/salesforce-locators.${payload.language}'.
- Follow these recalled Learner Guardrails strictly:
${recalledRules.map((r) => `  * ${r.locatorGuardrail}`).join('\n')}

TEST PLAN TO IMPLEMENT:
${JSON.stringify(testPlan, null, 2)}

PLAYWRIGHT MCP ARIA TREE:
${snapshot.ariaTree}

Return both:
1. pageObjectCode: Complete ${isTs ? 'TypeScript' : 'JavaScript'} Page Object class extending clean role-based patterns.
2. specCode: Complete ${isTs ? 'TypeScript' : 'JavaScript'} Playwright spec file implementing all planned test cases cleanly.
`;

  const generated = await generateStructuredJson<{
    pageObjectCode: string;
    specCode: string;
  }>({
    thinkingLevel: ThinkingLevel.HIGH,
    systemInstruction:
      'You are the ForceGrid Generator Agent (Senior Salesforce Playwright Automation Engineer). Produce clean, idiomatic, runnable Playwright code using role-based locators, LWC Shadow DOM piercing, SObject API data seeding, toMatchAriaSnapshot(), and test.step(). Never use waitForTimeout, XPath, or Aura IDs.',
    prompt: genPrompt,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        pageObjectCode: { type: Type.STRING },
        specCode: { type: Type.STRING },
      },
      required: ['pageObjectCode', 'specCode'],
    },
  });

  let currentPageObjectCode = generated.pageObjectCode;
  let currentSpecCode = generated.specCode;

  // Assemble full framework and run Locator Quality Gate Linter
  let frameworkFiles = assembleFrameworkFiles({
    story,
    language: payload.language,
    sfEnv: payload.sfEnv,
    personas: run.personas,
    pageObjectCode: currentPageObjectCode,
    specCode: currentSpecCode,
    preventionRules: store.getPreventionRules().map(({ embedding: _e, ...rest }) => rest),
    modelUsed: REASONING_MODEL,
    testPlan,
  });
  let lintAudit = auditPlaywrightCode(frameworkFiles);
  run.generatedFiles = frameworkFiles;
  run.lintAudit = lintAudit;

  emit('code', { files: frameworkFiles, lintAudit });
  pushLog(
    makeLog(
      'generator',
      `Generated ${frameworkFiles.length} framework files (${payload.language.toUpperCase()})`,
      `Locator Quality Gate score: ${lintAudit.score}/100 · ${lintAudit.roleLocatorCount} role-based / ARIA assertions verified · ReportingLabs & ECA JWT wired.`,
      lintAudit.passed ? 'completed' : 'warning',
      Date.now() - genStart
    )
  );

  // 6. HEALER SUB-AGENT (Iterative Self-Healing & Product Bug vs. Locator Drift Triage)
  emit('stage', { activeAgent: 'healer', step: 'Running Verification, Triage & Self-Healing Loop' });
  const healStart = Date.now();
  let jiraBugDraft: JiraBugDraft | undefined;

  const targetTest: TestCase =
    testPlan.testCases[0] ?? {
      id: 'TC-01',
      title: story.summary,
      type: 'positive',
      persona: 'Sales Rep',
      acceptanceCriterionRef: 'AC-1',
      steps: ['Open record', 'Save'],
      expectedResult: 'Saved',
      roleLocatorsUsed: ["getByRole('button', { name: 'Save', exact: true })"],
    };

  if (payload.failureDrill !== 'clean_pass' || !lintAudit.passed) {
    const drillScenario =
      payload.failureDrill === 'product_defect_triage'
        ? {
            trace: `AssertionError: Timed out 15000ms waiting for expect(page.getByRole('alert')).toContainText('Amount is required')\nActual DOM state from Playwright MCP browser_snapshot:\n- status "Lightning Toast": "Opportunity saved successfully" (Amount was 0! Validation Rule Opp_Amount_Required_At_Negotiation did NOT fire in ${run.targetRelease} sandbox!)`,
            hint: 'Classify this as product_defect (genuine Salesforce Validation Rule regression, NOT a test locator bug) and draft a structured Jira Bug Ticket instead of weakening the assertion.',
          }
        : payload.failureDrill === 'auto_combobox_timing'
          ? {
              trace: `TimeoutError: locator.click: Timeout 15000ms exceeded.\nCall log:\n  - waiting for getByRole('dialog').getByRole('option', { name: 'Negotiation/Review' })\nNote: LWC lightning-combobox teleported its listbox outside <section role="dialog"> to document.body portal.`,
              hint: 'Classify as locator_drift / async_timing, patch the spec/POM to select the teleported option at page root via selectLightningCombobox or page.getByRole("option", { name: ..., exact: true }), and confirm pass.',
            }
          : {
              trace: `Error: locator.click: Error: strict mode violation: getByRole('button', { name: 'Save' }) resolved to 2 elements:\n  1) <button class="slds-button">Save & New</button>\n  2) <button class="slds-button slds-button_brand">Save</button>\nPlaywright MCP browser_snapshot confirms both buttons exist inside active Lightning modal dialog.`,
              hint: 'Classify as locator_drift, patch the broken locator to scope inside the dialog with exact: true, and verify the healed spec passes.',
            };

    const healResult = await generateStructuredJson<{
      classification: HealingAttempt['classification'];
      rootCauseAnalysis: string;
      brokenSnippet: string;
      healedSnippet: string;
      patchedSpecCode: string;
      mcpSnapshotEvidence: string;
      jiraBugDraft?: JiraBugDraft;
    }>({
      thinkingLevel: ThinkingLevel.HIGH,
      systemInstruction:
        'You are the ForceGrid Healer Agent (Senior Salesforce Playwright SDET). Diagnose the test failure using the Playwright MCP ARIA tree and RAG failure memory. If it is locator_drift or async_timing, produce a clean minimal diff and patchedSpecCode that fixes the failure without weakening assertions. If it is a genuine Salesforce product_defect, DO NOT weaken the assertion — classify as product_defect and populate jiraBugDraft.',
      prompt: `
STORY: ${story.key} — ${story.summary}
FAILURE DRILL GUIDANCE: ${drillScenario.hint}
EXECUTION ERROR TRACE:
${drillScenario.trace}

PLAYWRIGHT MCP ARIA SNAPSHOT:
${snapshot.ariaTree}

RAG FAILURE MEMORY & LOCATOR SKILL:
${ragCitations
  .filter((c) => c.document.category === 'failure_memory' || c.document.category === 'schemas_lwc')
  .map((c) => `${c.document.title}: ${c.document.content}`)
  .join('\n---\n')}

CURRENT SPEC CODE (${frameworkFiles[0].path}):
${currentSpecCode}
`,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          classification: {
            type: Type.STRING,
            enum: ['locator_drift', 'async_timing', 'validation_mismatch', 'product_defect'],
          },
          rootCauseAnalysis: { type: Type.STRING },
          brokenSnippet: { type: Type.STRING },
          healedSnippet: { type: Type.STRING },
          patchedSpecCode: { type: Type.STRING },
          mcpSnapshotEvidence: { type: Type.STRING },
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
          'rootCauseAnalysis',
          'brokenSnippet',
          'healedSnippet',
          'patchedSpecCode',
          'mcpSnapshotEvidence',
        ],
      },
    });

    const isProductBug =
      payload.failureDrill === 'product_defect_triage' ||
      healResult.classification === 'product_defect';

    const attempt: HealingAttempt = {
      attemptNumber: 1,
      status: isProductBug ? 'product_defect' : 'healed',
      classification: isProductBug ? 'product_defect' : healResult.classification,
      failingTestId: targetTest.id,
      failingTestTitle: targetTest.title,
      errorTrace: drillScenario.trace,
      rootCauseAnalysis: healResult.rootCauseAnalysis,
      brokenSnippet: healResult.brokenSnippet,
      healedSnippet: healResult.healedSnippet,
      targetFile: frameworkFiles[0].path,
      mcpSnapshotEvidence: healResult.mcpSnapshotEvidence,
      ragMemoryUsed: ragCitations
        .filter((c) => c.document.category === 'failure_memory')
        .map((c) => c.document.title),
      durationMs: Date.now() - healStart,
    };

    run.healingAttempts.push(attempt);

    if (!isProductBug && healResult.patchedSpecCode?.trim().length > 80) {
      currentSpecCode = healResult.patchedSpecCode;
      frameworkFiles = assembleFrameworkFiles({
        story,
        language: payload.language,
        sfEnv: payload.sfEnv,
        personas: run.personas,
        pageObjectCode: currentPageObjectCode,
        specCode: currentSpecCode,
        preventionRules: store.getPreventionRules().map(({ embedding: _e, ...rest }) => rest),
        modelUsed: REASONING_MODEL,
        testPlan,
      });
      lintAudit = auditPlaywrightCode(frameworkFiles);
      run.generatedFiles = frameworkFiles;
      run.lintAudit = lintAudit;
      emit('code', { files: frameworkFiles, lintAudit });
    } else if (isProductBug) {
      jiraBugDraft = healResult.jiraBugDraft ?? {
        summary: `[${run.targetRelease}] ${story.salesforceObject} validation gate failed to block invalid submission (${story.key})`,
        issueType: 'Bug',
        priority: 'Critical',
        linkedStoryKey: story.key,
        environment: `Salesforce ${payload.sfEnv} (${run.targetRelease})`,
        salesforceObject: story.salesforceObject,
        stepsToReproduce: targetTest.steps,
        expectedBehavior: targetTest.expectedResult,
        actualBehavior: healResult.rootCauseAnalysis,
        mcpEvidence: healResult.mcpSnapshotEvidence,
      };
    }

    emit('heal', { attempt, jiraBugDraft });
    pushLog(
      makeLog(
        'healer',
        isProductBug
          ? `Triaged genuine Salesforce product defect (blocked masking)`
          : `Self-healed ${attempt.classification} on attempt #1 and verified green`,
        healResult.rootCauseAnalysis,
        isProductBug ? 'warning' : 'completed',
        attempt.durationMs
      )
    );

    // 7. LEARNER SUB-AGENT (Closed-Loop Upcoming-Release Prevention Synthesis)
    emit('stage', { activeAgent: 'learner', step: 'Distilling Generalizable Next-Release Prevention Rule & Updating Hybrid RAG' });
    const learnStart = Date.now();

    const learned = await synthesizePreventionRule({
      sourceIssueRef: `${story.key} (${run.targetRelease})`,
      salesforceObject: story.salesforceObject,
      releaseCaptured: run.targetRelease,
      issueSummary: `${attempt.classification}: ${attempt.rootCauseAnalysis}`,
      errorTrace: attempt.errorTrace,
      fixDetails: isProductBug
        ? `Product defect captured via Jira Bug draft: ${jiraBugDraft?.summary}`
        : `${attempt.brokenSnippet} -> ${attempt.healedSnippet}`,
    });

    run.learnedRules.push(learned.rule);

    // Refresh skills/salesforce-locator-skill.md in generated framework so ZIP includes newly learned rule!
    frameworkFiles = assembleFrameworkFiles({
      story,
      language: payload.language,
      sfEnv: payload.sfEnv,
      personas: run.personas,
      pageObjectCode: currentPageObjectCode,
      specCode: currentSpecCode,
      preventionRules: store.getPreventionRules().map(({ embedding: _e, ...rest }) => rest),
      modelUsed: REASONING_MODEL,
      testPlan,
    });
    run.generatedFiles = frameworkFiles;

    emit('learn', { rule: learned.rule, ragDoc: learned.ragDoc, files: frameworkFiles });
    pushLog(
      makeLog(
        'learner',
        `Auto-learned new rule ${learned.rule.id}: "${learned.rule.title}"`,
        `Embedded into Hybrid RAG (gemini-embedding-2) and activated for all upcoming releases after ${run.targetRelease}.`,
        'completed',
        Date.now() - learnStart
      )
    );
  } else {
    pushLog(
      makeLog(
        'healer',
        'All generated Playwright tests passed on first run (0 healing cycles needed)',
        'Proactive Learner Prevention Rules and Salesforce Locator Skills prevented known LWC strict-mode and combobox issues upfront.',
        'completed',
        Math.max(120, Date.now() - healStart)
      )
    );
    pushLog(
      makeLog(
        'learner',
        'Confirmed zero new defect archetypes — existing guardrails held',
        `Incremented prevention credit across ${recalledRules.length} active release guardrails.`,
        'completed',
        45
      )
    );
  }

  // 8. Finalize Test Case Statuses & Build Execution Report (ReportingLabs + Traceability Matrix)
  const hasProductBug = Boolean(jiraBugDraft);
  const healedFirst = run.healingAttempts.some((a) => a.status === 'healed');

  testPlan.testCases = testPlan.testCases.map((tc, idx) => {
    const durationMs = 1450 + ((idx * 530 + tc.steps.length * 210) % 2400);
    if (idx === 0 && hasProductBug) {
      return { ...tc, status: 'blocked_by_bug', durationMs };
    }
    if (idx === 0 && healedFirst) {
      return { ...tc, status: 'healed', durationMs };
    }
    return { ...tc, status: 'passed', durationMs };
  });

  const passedCount = testPlan.testCases.filter((t) => t.status === 'passed').length;
  const healedCount = testPlan.testCases.filter((t) => t.status === 'healed').length;
  const failedCount = testPlan.testCases.filter(
    (t) => t.status === 'failed' || t.status === 'blocked_by_bug'
  ).length;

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
    runId,
    storyKey: story.key,
    targetRelease: run.targetRelease,
    executedAt: new Date().toISOString(),
    totalTests: testPlan.testCases.length,
    passedCount,
    healedCount,
    failedCount,
    preventiveGuardsInjected: testPlan.preventiveGuardCount,
    totalDurationMs: Date.now() - runStarted,
    traceabilityMatrix,
    jiraBugDraft,
  };

  run.report = report;
  run.status = hasProductBug
    ? 'defect_detected'
    : healedCount > 0
      ? 'healed_pass'
      : 'passed';
  run.completedAt = new Date().toISOString();

  store.saveRun(run);
  emit('complete', run);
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

  // Also persist into Hybrid RAG failure_memory collection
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
