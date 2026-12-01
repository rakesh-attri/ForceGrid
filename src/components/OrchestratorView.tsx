import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Code2,
  Cpu,
  Crosshair,
  FileSearch,
  GitCompare,
  Layers,
  Loader2,
  PauseCircle,
  Play,
  Plus,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  AgentRole,
  AgentRun,
  ElementSnapshotNode,
  FailureDrillMode,
  HealingAttempt,
  JiraStory,
  LocatorFixLogicStep,
  SalesforcePersona,
  SfEnvProfile,
  TargetLanguage,
  TestCase,
  TestPlan,
} from '../types/forcegrid';

interface OrchestratorViewProps {
  stories: JiraStory[];
  automatedStoryKeys: string[];
  selectedStoryKey: string;
  onSelectStoryKey: (key: string) => void;
  queuedStoryKeys: string[];
  onToggleQueuedStory: (key: string) => void;
  queueProgress: { current: number; total: number; storyKey: string } | null;
  targetRelease: string;
  onChangeTargetRelease: (release: string) => void;
  envProfile: SfEnvProfile;
  onChangeEnvProfile: (env: SfEnvProfile) => void;
  language: TargetLanguage;
  onChangeLanguage: (lang: TargetLanguage) => void;
  personas: SalesforcePersona[];
  onTogglePersona: (persona: SalesforcePersona) => void;
  useReranker: boolean;
  onToggleReranker: () => void;
  pauseAfterPlan: boolean;
  onTogglePauseAfterPlan: () => void;
  failureDrill: FailureDrillMode;
  onChangeFailureDrill: (mode: FailureDrillMode) => void;
  isRunning: boolean;
  activeAgent: AgentRole | null;
  activeStepLabel: string;
  currentRun: AgentRun | null;
  errorMessage: string | null;
  onRunPipeline: () => void;
  onRunSprintQueue: () => void;
  onResumeFromPlan: (checkpointId: string, editedPlan: TestPlan) => void;
  onOpenFramework: () => void;
  onOpenReports: () => void;
}

const ALL_PERSONAS: SalesforcePersona[] = [
  'System Admin',
  'Sales Rep',
  'Support Agent',
  'Read-Only User',
];

const AGENT_NODES: Array<{
  id: AgentRole;
  name: string;
  role: string;
  icon: typeof Cpu;
}> = [
  { id: 'orchestrator', name: 'Orchestrator', role: 'MCP + Memory + RAG', icon: Cpu },
  { id: 'planner', name: 'Planner', role: 'specs/*.md + Tags', icon: FileSearch },
  { id: 'generator', name: 'Generator', role: 'POM Merge + Fixtures', icon: Code2 },
  { id: 'triage', name: 'Triage', role: 'Defect vs. Fragility', icon: Scale },
  { id: 'healer', name: 'DOM Healer', role: 'POM-Only Repair', icon: Wrench },
  { id: 'reviewer', name: 'Reviewer', role: 'PR Guardrail Gate', icon: ShieldAlert },
  { id: 'learner', name: 'Learner', role: 'Next-Release Rules', icon: Brain },
];

type OutputTab = 'plan' | 'triage' | 'dom_healer' | 'reviewer' | 'learner_spans' | 'rag';

const SIGNAL_LABELS: Record<LocatorFixLogicStep['signal'], { label: string; color: string }> = {
  aria_tree: { label: 'ARIA Tree', color: 'text-[#38BDF8]' },
  visual_geometry: { label: 'Visual Geometry', color: 'text-[#A78BFA]' },
  rag_memory: { label: 'RAG Memory', color: 'text-[#F59E0B]' },
  locator_cache: { label: 'Locator Cache', color: 'text-[#22C55E]' },
  pom_scope: { label: 'POM Scope Lock', color: 'text-[#E2E8F0]' },
};

function deriveFallbackSnapshots(attempt: HealingAttempt): {
  before: ElementSnapshotNode;
  after: ElementSnapshotNode;
  logic: LocatorFixLogicStep[];
} {
  const isDefect = attempt.status === 'product_defect';
  const before: ElementSnapshotNode = attempt.beforeElementSnapshot ?? {
    label: attempt.failingTestTitle,
    role: attempt.classification === 'async_timing' ? 'option' : 'button',
    lwcTag: attempt.classification === 'async_timing' ? 'lightning-combobox-portal' : 'lightning-button',
    domSnippet: attempt.brokenSnippet,
    ariaSnippet: attempt.mcpSnapshotEvidence || attempt.errorTrace.split('\n').slice(0, 3).join('\n'),
    boundingBox: attempt.visualLayoutContext || 'Captured via Playwright ariaSnapshot({ boxes: true })',
    matchCount: isDefect ? 0 : attempt.classification === 'async_timing' ? 0 : 2,
    status: isDefect ? 'missing' : attempt.classification === 'async_timing' ? 'detached' : 'ambiguous',
  };

  const after: ElementSnapshotNode = attempt.afterElementSnapshot ?? {
    label: isDefect ? 'Spec Assertion Protected' : `${attempt.targetFile} (Resolved Target)`,
    role: before.role,
    lwcTag: isDefect ? 'No POM mutation applied' : before.lwcTag,
    domSnippet: attempt.healedSnippet,
    ariaSnippet: isDefect
      ? 'Healer bypassed under Do-Not-Mask-Bugs policy — assertion remains failing.'
      : `Unique semantic match locked inside ${attempt.targetFile}`,
    boundingBox: attempt.visualLayoutContext || 'Unique bounding box verified',
    matchCount: isDefect ? 0 : 1,
    status: isDefect ? 'missing' : 'unique_match',
  };

  const logic: LocatorFixLogicStep[] =
    attempt.locatorFixLogic && attempt.locatorFixLogic.length > 0
      ? attempt.locatorFixLogic
      : [
          {
            step: 1,
            signal: 'aria_tree',
            reasoning: attempt.rootCauseAnalysis,
            outcome: attempt.mcpSnapshotEvidence || 'Identified DOM/ARIA root cause.',
          },
          {
            step: 2,
            signal: 'visual_geometry',
            reasoning:
              attempt.visualLayoutContext ||
              'Cross-checked element container hierarchy and bounding-box placement.',
            outcome: isDefect
              ? 'Confirmed application state mismatch rather than locator drift.'
              : 'Isolated unique landmark/dialog container or document-root portal.',
          },
          {
            step: 3,
            signal: 'pom_scope',
            reasoning: isDefect
              ? 'Triage blocked healing to avoid masking a genuine Salesforce defect.'
              : `Scoped replacement locator strictly inside ${attempt.targetFile} while leaving spec assertions untouched.`,
            outcome: isDefect ? 'Assertion preserved & Jira bug drafted.' : attempt.healedSnippet,
          },
        ];

  return { before, after, logic };
}

export function OrchestratorView({
  stories,
  automatedStoryKeys,
  selectedStoryKey,
  onSelectStoryKey,
  queuedStoryKeys,
  onToggleQueuedStory,
  queueProgress,
  targetRelease,
  onChangeTargetRelease,
  envProfile,
  onChangeEnvProfile,
  language,
  onChangeLanguage,
  personas,
  onTogglePersona,
  useReranker,
  onToggleReranker,
  pauseAfterPlan,
  onTogglePauseAfterPlan,
  failureDrill,
  onChangeFailureDrill,
  isRunning,
  activeAgent,
  activeStepLabel,
  currentRun,
  errorMessage,
  onRunPipeline,
  onRunSprintQueue,
  onResumeFromPlan,
  onOpenFramework,
  onOpenReports,
}: OrchestratorViewProps) {
  const [runMode, setRunMode] = useState<'single' | 'queue'>('single');
  const [outputTab, setOutputTab] = useState<OutputTab>('plan');
  const [editablePlan, setEditablePlan] = useState<TestPlan | null>(null);

  const selectedStory = stories.find((s) => s.key === selectedStoryKey) ?? stories[0];
  const isPausedForReview =
    currentRun?.status === 'awaiting_plan_review' && Boolean(currentRun.checkpointId);

  useEffect(() => {
    if (isPausedForReview && currentRun?.testPlan) {
      setEditablePlan(structuredClone(currentRun.testPlan));
      setOutputTab('plan');
    } else if (!isPausedForReview) {
      setEditablePlan(null);
    }
  }, [isPausedForReview, currentRun?.checkpointId, currentRun?.testPlan]);

  const getAgentState = (
    agentId: AgentRole
  ): 'idle' | 'active' | 'done' | 'paused' | 'bypassed' => {
    if (isRunning && activeAgent === agentId) return 'active';
    if (isPausedForReview && agentId === 'planner') return 'paused';
    const span = currentRun?.traceSpans?.find((s) => s.agent === agentId);
    if (span?.status === 'skipped' && agentId === 'healer') return 'bypassed';
    if (span) return 'done';
    const hasLog = currentRun?.orchestratorLog.some((l) => l.agent === agentId);
    if (hasLog) return 'done';
    return 'idle';
  };

  const handleUpdateCase = (index: number, patch: Partial<TestCase>) => {
    setEditablePlan((prev) => {
      if (!prev) return prev;
      const nextCases = prev.testCases.map((tc, i) => (i === index ? { ...tc, ...patch } : tc));
      return { ...prev, testCases: nextCases };
    });
  };

  const handleDeleteCase = (index: number) => {
    setEditablePlan((prev) => {
      if (!prev || prev.testCases.length <= 1) return prev;
      return { ...prev, testCases: prev.testCases.filter((_, i) => i !== index) };
    });
  };

  const handleAddCase = () => {
    setEditablePlan((prev) => {
      if (!prev) return prev;
      const nextNum = String(prev.testCases.length + 1).padStart(2, '0');
      const newCase: TestCase = {
        id: `TC-${nextNum}`,
        title: 'Custom QA edge case verification',
        type: 'negative',
        persona: 'Sales Rep',
        tags: ['@regression', `@${prev.storyKey}`],
        acceptanceCriterionRef: 'AC-Custom',
        steps: [
          'Open Salesforce record via shared Page Object fixture',
          'Perform edge-case interaction and verify error/state boundary',
        ],
        expectedResult: 'Expected Lightning validation or state boundary holds.',
        roleLocatorsUsed: ["getByRole('alert')"],
      };
      return { ...prev, testCases: [...prev.testCases, newCase] };
    });
  };

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Run Configuration Bar */}
      <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1E293B]">
          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-md bg-[#151E32] border border-[#1E293B] p-0.5">
              <button
                type="button"
                disabled={isRunning}
                onClick={() => setRunMode('single')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                  runMode === 'single'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Single Story
              </button>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => setRunMode('queue')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors inline-flex items-center gap-1.5 ${
                  runMode === 'queue'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Sprint Queue ({queuedStoryKeys.length})</span>
              </button>
            </div>
            <span className="text-xs text-[#64748B] hidden md:inline">
              All runs append/auto-merge into the same Universal Repository
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isRunning || runMode === 'queue'}
              onClick={onTogglePauseAfterPlan}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs border transition-colors whitespace-nowrap ${
                pauseAfterPlan && runMode === 'single'
                  ? 'bg-[#151E32] border-[#F59E0B]/60 text-[#FCD34D]'
                  : 'bg-[#151E32] border-[#1E293B] text-[#94A3B8]'
              }`}
              title="Pause after Planner Agent so QA can add, edit, or delete test cases before Generator writes code"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              <span>
                Pause After Planner: {pauseAfterPlan && runMode === 'single' ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              disabled={isRunning}
              onClick={onToggleReranker}
              className={`px-3 py-1.5 rounded text-xs border transition-colors whitespace-nowrap ${
                useReranker
                  ? 'bg-[#151E32] border-[#38BDF8]/50 text-[#38BDF8]'
                  : 'bg-[#151E32] border-[#1E293B] text-[#94A3B8]'
              }`}
            >
              Gemini Re-Ranker: {useReranker ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {runMode === 'single' ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="story-select"
                className="block text-xs font-medium text-[#94A3B8] mb-1.5"
              >
                Jira Story (via Jira MCP)
              </label>
              <select
                id="story-select"
                value={selectedStoryKey}
                onChange={(e) => onSelectStoryKey(e.target.value)}
                disabled={isRunning}
                className="w-full h-9 px-3 rounded-md bg-[#151E32] border border-[#1E293B] text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#38BDF8]"
              >
                {stories.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.key} — {s.summary} {automatedStoryKeys.includes(s.key) ? '(In Repo)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="release-select"
                className="block text-xs font-medium text-[#94A3B8] mb-1.5"
              >
                Salesforce Target Release
              </label>
              <select
                id="release-select"
                value={targetRelease}
                onChange={(e) => onChangeTargetRelease(e.target.value)}
                disabled={isRunning}
                className="w-full h-9 px-3 rounded-md bg-[#151E32] border border-[#1E293B] text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#38BDF8]"
              >
                <option value="Summer '26">Summer &apos;26 (Current)</option>
                <option value="Winter '27">Winter &apos;27 (Upcoming)</option>
                <option value="Spring '27">Spring &apos;27 (Preview)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="drill-select"
                className="block text-xs font-medium text-[#94A3B8] mb-1.5"
              >
                Triage &amp; Healer Verification Drill
              </label>
              <select
                id="drill-select"
                value={failureDrill}
                onChange={(e) => onChangeFailureDrill(e.target.value as FailureDrillMode)}
                disabled={isRunning}
                className="w-full h-9 px-3 rounded-md bg-[#151E32] border border-[#1E293B] text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#38BDF8]"
              >
                <option value="auto_lwc_strict_mode">
                  LWC Strict-Mode Save Collision (POM Heal)
                </option>
                <option value="auto_combobox_timing">
                  Teleported Combobox Portal (POM Heal)
                </option>
                <option value="product_defect_triage">
                  Validation Rule Regression (Block Healer · Real Bug)
                </option>
                <option value="clean_pass">Clean First-Pass Verification</option>
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Language &amp; Environment Profile
              </span>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-md bg-[#151E32] border border-[#1E293B] p-0.5">
                  {(['ts', 'js'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      disabled={isRunning}
                      onClick={() => onChangeLanguage(lang)}
                      className={`px-2 py-1 text-xs font-mono uppercase rounded transition-colors ${
                        language === lang
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>

                <div className="inline-flex rounded-md bg-[#151E32] border border-[#1E293B] p-0.5">
                  {(['dev', 'qa', 'uat'] as const).map((env) => (
                    <button
                      key={env}
                      type="button"
                      disabled={isRunning}
                      onClick={() => onChangeEnvProfile(env)}
                      className={`px-2.5 py-1 text-xs font-mono uppercase rounded transition-colors ${
                        envProfile === env
                          ? 'bg-[#1E293B] text-[#38BDF8]'
                          : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {env}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#94A3B8]">
                Select multiple Jira stories to batch-automate into the Universal Repository (safe
                shared POM auto-merge runs sequentially across each story):
              </div>
              <button
                type="button"
                disabled={isRunning || queuedStoryKeys.length === 0}
                onClick={onRunSprintQueue}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-xs font-medium text-white whitespace-nowrap"
              >
                {isRunning && queueProgress ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      Queue {queueProgress.current}/{queueProgress.total}: {queueProgress.storyKey}
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Run Sprint Queue ({queuedStoryKeys.length} Stories)</span>
                  </>
                )}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {stories.map((s) => {
                const checked = queuedStoryKeys.includes(s.key);
                const inRepo = automatedStoryKeys.includes(s.key);
                return (
                  <button
                    key={s.key}
                    type="button"
                    disabled={isRunning}
                    onClick={() => onToggleQueuedStory(s.key)}
                    className={`text-left p-3 rounded-md border transition-colors flex items-start justify-between gap-3 ${
                      checked
                        ? 'bg-[#151E32] border-[#38BDF8]/60'
                        : 'bg-[#0B1120] border-[#1E293B] hover:bg-[#11192C]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-[#38BDF8]">{s.key}</span>
                        <span className="text-[#64748B]">{s.salesforceObject}</span>
                        {inRepo && <span className="font-mono text-[#22C55E]">In Repo</span>}
                      </div>
                      <div className="text-xs text-[#E2E8F0] truncate mt-0.5">{s.summary}</div>
                    </div>
                    <span className="font-mono text-[11px] text-[#94A3B8] shrink-0">
                      {checked ? '[Selected]' : '[Select]'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Personas Row */}
        <div className="pt-3 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-[#94A3B8]">
              ECA JWT Personas (<span className="font-mono">.auth/{envProfile}/</span>):
            </span>
            {ALL_PERSONAS.map((persona) => {
              const checked = personas.includes(persona);
              return (
                <button
                  key={persona}
                  type="button"
                  disabled={isRunning}
                  onClick={() => onTogglePersona(persona)}
                  className={`px-2.5 py-1 rounded text-xs transition-colors border whitespace-nowrap ${
                    checked
                      ? 'bg-[#151E32] border-[#38BDF8]/60 text-[#F1F5F9]'
                      : 'bg-transparent border-[#1E293B] text-[#64748B] hover:text-[#94A3B8]'
                  }`}
                >
                  {persona}
                </button>
              );
            })}
          </div>

          {selectedStory && runMode === 'single' && (
            <span className="font-mono text-xs text-[#64748B] whitespace-nowrap">
              {selectedStory.salesforceObject} · {selectedStory.acceptanceCriteria.length} ACs ·{' '}
              {automatedStoryKeys.includes(selectedStory.key) ? 'Updates Existing Spec' : 'Appends New Spec'}
            </span>
          )}
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="bg-[#1F1215] border border-[#EF4444]/40 rounded-lg px-4 py-3 flex items-center justify-between gap-4 text-sm text-[#FCA5A5]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onRunPipeline}
            className="px-3 py-1.5 rounded bg-[#EF4444]/20 hover:bg-[#EF4444]/30 text-xs font-medium text-[#FEE2E2] whitespace-nowrap"
          >
            Retry Run
          </button>
        </div>
      )}

      {/* 7-Agent Conditional State Graph Topology */}
      <section
        aria-label="7-Agent bounded state graph"
        className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2.5"
      >
        {AGENT_NODES.map((node, index) => {
          const Icon = node.icon;
          const state = getAgentState(node.id);
          const span = currentRun?.traceSpans?.find((s) => s.agent === node.id);

          return (
            <div
              key={node.id}
              className={`bg-[#0F172A] border rounded-lg p-3.5 transition-colors duration-150 ${
                state === 'active'
                  ? 'border-[#38BDF8] bg-[#131F38]'
                  : state === 'paused'
                    ? 'border-[#F59E0B] bg-[#1A1610]'
                    : state === 'bypassed'
                      ? 'border-[#F59E0B]/50 bg-[#171311]'
                      : state === 'done'
                        ? 'border-[#22C55E]/40'
                        : 'border-[#1E293B]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      state === 'active'
                        ? 'text-[#38BDF8]'
                        : state === 'paused' || state === 'bypassed'
                          ? 'text-[#F59E0B]'
                          : state === 'done'
                            ? 'text-[#22C55E]'
                            : 'text-[#64748B]'
                    }`}
                  />
                  <span className="font-display text-xs font-semibold text-[#F8FAFC] truncate">
                    {index + 1}. {node.name}
                  </span>
                </div>
                {state === 'active' ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#38BDF8] animate-spin shrink-0" />
                ) : state === 'paused' ? (
                  <PauseCircle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                ) : state === 'done' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                ) : null}
              </div>
              <div className="text-[11px] text-[#94A3B8] truncate">{node.role}</div>
              <div className="mt-2 font-mono text-[11px] tabular-nums text-[#64748B] truncate">
                {state === 'active'
                  ? 'Running...'
                  : state === 'paused'
                    ? 'Awaiting QA'
                    : state === 'bypassed'
                      ? currentRun?.triageVerdict?.classification === 'PRODUCT_DEFECT'
                        ? 'Blocked (Bug)'
                        : 'Skipped'
                      : span
                        ? `${(span.durationMs / 1000).toFixed(2)}s`
                        : 'Standby'}
              </div>
            </div>
          );
        })}
      </section>

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (5 cols): Live Orchestrator Stream & MCP Trace */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                State Graph Execution Log
              </h2>
              <span className="font-mono text-xs tabular-nums text-[#64748B]">
                {currentRun?.orchestratorLog.length ?? 0} events
              </span>
            </div>

            {isRunning && activeStepLabel && (
              <div className="px-4 py-2.5 bg-[#151E32] border-b border-[#1E293B] flex items-center gap-2 text-xs text-[#38BDF8]">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span className="truncate">{activeStepLabel}</span>
              </div>
            )}

            <div className="divide-y divide-[#1E293B] max-h-[410px] overflow-y-auto">
              {!currentRun || currentRun.orchestratorLog.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm text-[#94A3B8]">
                    Select a Jira story (or switch to Sprint Queue) to run all 7 bounded agents:
                    Planner, Safe POM Merge Generator, Triage Classifier, POM-Only DOM Healer,
                    Reviewer Guardrail Gate, and Learner.
                  </p>
                  <button
                    type="button"
                    onClick={onRunPipeline}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors"
                  >
                    <span>Automate Into Universal Repo</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                currentRun.orchestratorLog.map((entry) => (
                  <div key={entry.id} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-mono capitalize ${
                          entry.status === 'warning' ? 'text-[#F59E0B]' : 'text-[#38BDF8]'
                        }`}
                      >
                        {entry.agent}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                        {entry.durationMs ? `${entry.durationMs}ms` : ''}
                      </span>
                    </div>
                    <div className="text-[13px] font-medium text-[#F1F5F9]">{entry.title}</div>
                    <p className="text-xs text-[#94A3B8] leading-relaxed">{entry.detail}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* MCP Tool Call Trace */}
          <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                Jira &amp; Playwright MCP Trace
              </h2>
              <span className="font-mono text-xs tabular-nums text-[#64748B]">
                {currentRun?.mcpTrace.length ?? 0} calls
              </span>
            </div>
            <div className="divide-y divide-[#1E293B]">
              {!currentRun?.mcpTrace.length ? (
                <div className="p-4 text-xs text-[#64748B]">
                  MCP tool invocations (`getJiraIssue`, `browser_navigate`, `browser_snapshot`) will
                  stream here during execution.
                </div>
              ) : (
                currentRun.mcpTrace.map((trace) => (
                  <div key={trace.id} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-[#E2E8F0]">
                        {trace.server} · {trace.tool}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                        {trace.durationMs}ms
                      </span>
                    </div>
                    <p className="text-xs text-[#94A3B8]">{trace.resultSummary}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right Column (7 cols): 5 Tabbed Bounded-Agent Outputs */}
        <div className="lg:col-span-7 bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'plan', label: isPausedForReview ? 'Edit Plan (Paused)' : 'Test Plan' },
                  { id: 'triage', label: 'Triage' },
                  { id: 'dom_healer', label: 'DOM/Visual Healer' },
                  { id: 'reviewer', label: 'Reviewer Gate' },
                  { id: 'learner_spans', label: 'Learner & Spans' },
                  { id: 'rag', label: 'Hybrid RAG' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOutputTab(tab.id)}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    outputTab === tab.id
                      ? 'bg-[#151E32] text-[#38BDF8]'
                      : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {currentRun &&
              currentRun.status !== 'running' &&
              currentRun.status !== 'awaiting_plan_review' && (
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={onOpenFramework}
                    className="text-[#38BDF8] hover:underline whitespace-nowrap"
                  >
                    Open Universal Repo
                  </button>
                  <span className="text-[#334155]" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={onOpenReports}
                    className="text-[#38BDF8] hover:underline whitespace-nowrap"
                  >
                    Report &amp; Spans
                  </button>
                </div>
              )}
          </div>

          <div className="p-5 min-h-[480px]">
            {/* Tab 1: Test Plan & Inline QA Editor */}
            {outputTab === 'plan' && (
              <div className="space-y-4">
                {isPausedForReview && editablePlan && currentRun.checkpointId ? (
                  <div className="space-y-4">
                    <div className="bg-[#1A1610] border border-[#F59E0B]/40 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#FCD34D]">
                          Human-in-the-Loop QA Review Gate — Edit Test Plan Before Code Generation
                        </div>
                        <div className="text-xs text-[#CBD5E1]">
                          Add, edit, or delete test cases below. Generator will implement your exact
                          approved plan into the Universal Repository.
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleAddCase}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#151E32] hover:bg-[#1B2640] border border-[#1E293B] text-xs text-[#E2E8F0] whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Test Case</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onResumeFromPlan(currentRun.checkpointId!, editablePlan)
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Approve Plan &amp; Generate Code</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {editablePlan.testCases.map((tc, idx) => (
                        <div
                          key={`${tc.id}-${idx}`}
                          className="bg-[#0B1120] border border-[#1E293B] rounded-md p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-[#38BDF8] shrink-0">
                              {tc.id}
                            </span>
                            <input
                              type="text"
                              value={tc.title}
                              onChange={(e) => handleUpdateCase(idx, { title: e.target.value })}
                              className="flex-1 h-8 px-2.5 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
                            />
                            <select
                              value={tc.persona}
                              onChange={(e) =>
                                handleUpdateCase(idx, {
                                  persona: e.target.value as SalesforcePersona,
                                })
                              }
                              className="h-8 px-2 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
                            >
                              {ALL_PERSONAS.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleDeleteCase(idx)}
                              disabled={editablePlan.testCases.length <= 1}
                              className="p-1.5 rounded text-[#64748B] hover:text-[#EF4444] disabled:opacity-30"
                              title="Remove test case"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={(tc.tags ?? []).join(' ')}
                              onChange={(e) =>
                                handleUpdateCase(idx, {
                                  tags: e.target.value
                                    .split(/\s+/)
                                    .map((t) => t.trim())
                                    .filter(Boolean),
                                })
                              }
                              placeholder="Tags (e.g. @smoke @regression @rbac)"
                              className="h-8 px-2.5 rounded bg-[#151E32] border border-[#1E293B] font-mono text-xs text-[#38BDF8]"
                            />
                            <input
                              type="text"
                              value={tc.expectedResult}
                              onChange={(e) =>
                                handleUpdateCase(idx, { expectedResult: e.target.value })
                              }
                              placeholder="Expected Result"
                              className="h-8 px-2.5 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#CBD5E1]"
                            />
                          </div>

                          <textarea
                            rows={2}
                            value={tc.steps.join('\n')}
                            onChange={(e) =>
                              handleUpdateCase(idx, {
                                steps: e.target.value.split('\n').filter(Boolean),
                              })
                            }
                            className="w-full p-2 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#94A3B8]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {currentRun?.recalledPreventionRules.length ? (
                      <div className="bg-[#151E32] border border-[#1E293B] rounded-md p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#22C55E] flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4" />
                            <span>
                              {currentRun.recalledPreventionRules.length} Learner Prevention Rules
                              Recalled Before Planning
                            </span>
                          </span>
                          <span className="font-mono text-[#64748B]">Proactive Guard</span>
                        </div>
                        <ul className="space-y-1 text-xs text-[#CBD5E1]">
                          {currentRun.recalledPreventionRules.map((rule) => (
                            <li key={rule.id} className="flex items-baseline gap-2">
                              <span className="font-mono text-[#38BDF8] shrink-0">{rule.id}</span>
                              <span>
                                {rule.title}{' '}
                                <span className="text-[#64748B]">({rule.releaseCaptured})</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {!currentRun?.testPlan ? (
                      <div className="py-16 text-center text-sm text-[#64748B]">
                        {isRunning
                          ? 'Planner Agent is synthesizing specs/<story>-plan.md with native Playwright tags and preventive guardrails...'
                          : 'Enable "Pause After Planner" if you want to edit/add/remove test cases before code generation.'}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="space-y-1">
                          <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                            {currentRun.testPlan.storyKey} Test Plan
                          </h3>
                          <p className="text-xs text-[#94A3B8] leading-relaxed">
                            {currentRun.testPlan.objective}
                          </p>
                        </div>

                        <div className="border border-[#1E293B] rounded-md divide-y divide-[#1E293B]">
                          {currentRun.testPlan.testCases.map((tc) => (
                            <div key={tc.id} className="p-3.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-[13px] font-medium text-[#F1F5F9]">
                                  <span className="font-mono text-[#38BDF8] mr-2">{tc.id}</span>
                                  {tc.title}
                                </div>
                                <span
                                  className={`font-mono text-[11px] whitespace-nowrap ${
                                    tc.status === 'passed'
                                      ? 'text-[#22C55E]'
                                      : tc.status === 'healed'
                                        ? 'text-[#38BDF8]'
                                        : tc.status === 'blocked_by_bug'
                                          ? 'text-[#EF4444]'
                                          : 'text-[#94A3B8]'
                                  }`}
                                >
                                  {tc.status ? tc.status.replace('_', ' ') : tc.type}
                                </span>
                              </div>
                              <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-2">
                                <span>{tc.persona}</span>
                                <span>·</span>
                                <span className="font-mono text-[#38BDF8]">
                                  {(tc.tags ?? []).join(' ')}
                                </span>
                                {tc.preventionRuleId && (
                                  <>
                                    <span>·</span>
                                    <span className="text-[#22C55E] font-mono">
                                      Guard {tc.preventionRuleId}
                                    </span>
                                  </>
                                )}
                              </div>
                              <p className="text-xs text-[#94A3B8]">
                                Expected: {tc.expectedResult}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Tab 2: Dedicated Triage / Failure Classifier Tab */}
            {outputTab === 'triage' && (
              <div className="space-y-4">
                {!currentRun?.triageVerdict ? (
                  <div className="py-16 text-center text-sm text-[#64748B]">
                    {isRunning
                      ? 'Triage / Failure Classifier Agent is separating real Salesforce defects from test fragility...'
                      : 'Run the pipeline to inspect the Triage classification verdict, confidence score, and Do-Not-Mask-Bugs enforcement.'}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div
                      className={`border rounded-md p-4 space-y-2.5 ${
                        currentRun.triageVerdict.classification === 'PRODUCT_DEFECT'
                          ? 'bg-[#1A1014] border-[#EF4444]/40'
                          : 'bg-[#151E32] border-[#1E293B]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                          {currentRun.triageVerdict.classification === 'PRODUCT_DEFECT' ? (
                            <AlertOctagon className="w-4 h-4 text-[#EF4444]" />
                          ) : (
                            <Scale className="w-4 h-4 text-[#38BDF8]" />
                          )}
                          <span>
                            Classification:{' '}
                            <span
                              className={`font-mono ${
                                currentRun.triageVerdict.classification === 'PRODUCT_DEFECT'
                                  ? 'text-[#EF4444]'
                                  : currentRun.triageVerdict.classification === 'CLEAN_PASS'
                                    ? 'text-[#22C55E]'
                                    : 'text-[#38BDF8]'
                              }`}
                            >
                              {currentRun.triageVerdict.classification}
                            </span>
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-[#94A3B8]">
                          Confidence {Math.round(currentRun.triageVerdict.confidence * 100)}% ·{' '}
                          {(currentRun.triageVerdict.durationMs / 1000).toFixed(2)}s
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs font-mono">
                        <div className="bg-[#0B1120] border border-[#1E293B] rounded px-3 py-2">
                          <div className="text-[11px] text-[#64748B]">Failing Target</div>
                          <div className="text-[#E2E8F0] mt-0.5">
                            {currentRun.triageVerdict.failingTarget}
                          </div>
                        </div>
                        <div className="bg-[#0B1120] border border-[#1E293B] rounded px-3 py-2">
                          <div className="text-[11px] text-[#64748B]">Healer Gate</div>
                          <div
                            className={`mt-0.5 ${
                              currentRun.triageVerdict.allowHealing
                                ? 'text-[#22C55E]'
                                : currentRun.triageVerdict.classification === 'PRODUCT_DEFECT'
                                  ? 'text-[#EF4444]'
                                  : 'text-[#94A3B8]'
                            }`}
                          >
                            {currentRun.triageVerdict.allowHealing
                              ? 'Authorized (POM Only)'
                              : currentRun.triageVerdict.classification === 'PRODUCT_DEFECT'
                                ? 'Blocked (Real Bug)'
                                : 'Not Needed'}
                          </div>
                        </div>
                        <div className="bg-[#0B1120] border border-[#1E293B] rounded px-3 py-2">
                          <div className="text-[11px] text-[#64748B]">Do-Not-Mask Policy</div>
                          <div className="text-[#22C55E] mt-0.5">Enforced</div>
                        </div>
                      </div>

                      <p className="text-xs text-[#CBD5E1] leading-relaxed">
                        {currentRun.triageVerdict.rationale}
                      </p>
                    </div>

                    <div className="bg-[#0B1120] border border-[#1E293B] rounded-md p-3.5 space-y-1.5">
                      <div className="text-[11px] font-medium text-[#94A3B8]">
                        Execution &amp; MCP Evidence Evaluated by Triage
                      </div>
                      <pre className="text-xs font-mono text-[#CBD5E1] whitespace-pre-wrap overflow-x-auto">
                        {currentRun.triageVerdict.evidence}
                      </pre>
                    </div>

                    {currentRun.triageVerdict.allowHealing && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setOutputTab('dom_healer')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#151E32] hover:bg-[#1B2640] border border-[#38BDF8]/40 text-xs text-[#38BDF8]"
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                          <span>Inspect DOM/Visual Healer Snapshots &amp; Fix Logic</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Dedicated DOM/Visual POM-Scoped Healer Activity Visualizer */}
            {outputTab === 'dom_healer' && (
              <div className="space-y-5">
                {!currentRun?.healingAttempts.length ? (
                  <div className="py-16 text-center space-y-2">
                    <Crosshair className="w-6 h-6 text-[#64748B] mx-auto" />
                    <div className="text-sm font-medium text-[#E2E8F0]">
                      {currentRun?.triageVerdict?.classification === 'CLEAN_PASS'
                        ? 'Zero Healing Required — Clean First Pass'
                        : 'DOM/Visual POM-Scoped Healer Standby'}
                    </div>
                    <p className="text-xs text-[#64748B] max-w-md mx-auto">
                      {currentRun?.triageVerdict?.classification === 'CLEAN_PASS'
                        ? 'BaseSalesforcePage and proactive Learner guardrails prevented locator drift on the first run.'
                        : 'Run the pipeline with an LWC Strict-Mode Collision or Teleported Combobox drill to inspect before/after element DOM & ARIA snapshots and locator fix reasoning.'}
                    </p>
                  </div>
                ) : (
                  currentRun.healingAttempts.map((attempt) => {
                    const { before, after, logic } = deriveFallbackSnapshots(attempt);
                    const isBlockedDefect = attempt.status === 'product_defect';

                    return (
                      <div key={attempt.attemptNumber} className="space-y-4">
                        {/* Scope & Target Banner */}
                        <div
                          className={`border rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
                            isBlockedDefect
                              ? 'bg-[#1A1014] border-[#EF4444]/40'
                              : 'bg-[#151E32] border-[#1E293B]'
                          }`}
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Wrench
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isBlockedDefect ? 'text-[#EF4444]' : 'text-[#38BDF8]'
                                }`}
                              />
                              <span className="font-semibold text-[#F8FAFC]">
                                {isBlockedDefect
                                  ? 'Healer Bypassed — Real Application Defect'
                                  : `POM-Scoped Patch #${attempt.attemptNumber}`}
                              </span>
                              <span className="font-mono text-[#38BDF8] truncate">
                                {attempt.targetFile}
                              </span>
                            </div>
                            <div className="text-[#94A3B8]">
                              {attempt.failingTestId} · {attempt.failingTestTitle}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                            <span
                              className={
                                isBlockedDefect ? 'text-[#EF4444]' : 'text-[#22C55E]'
                              }
                            >
                              {isBlockedDefect
                                ? 'Spec Assertion Protected'
                                : 'Spec Assertions Untouched'}
                            </span>
                            {attempt.durationMs > 0 && (
                              <span className="tabular-nums text-[#64748B]">
                                {(attempt.durationMs / 1000).toFixed(2)}s
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Before / After Element Snapshots (DOM + ARIA + Bounding Box) */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-display font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                              <GitCompare className="w-3.5 h-3.5 text-[#38BDF8]" />
                              <span>Before / After Element Snapshots (DOM, ARIA &amp; Geometry)</span>
                            </span>
                            <span className="font-mono text-[11px] text-[#64748B]">
                              ariaSnapshot(&#123; boxes: true &#125;)
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {/* BEFORE SNAPSHOT */}
                            <div className="bg-[#0B1120] border border-[#EF4444]/35 rounded-md overflow-hidden flex flex-col">
                              <div className="px-3 py-2 bg-[#1A1014] border-b border-[#EF4444]/25 flex items-center justify-between gap-2 text-[11px] font-mono">
                                <span className="text-[#FCA5A5] font-semibold">
                                  BEFORE · {before.status.replace('_', ' ').toUpperCase()}
                                </span>
                                <span className="tabular-nums text-[#FCA5A5]">
                                  {before.matchCount} match{before.matchCount === 1 ? '' : 'es'}
                                </span>
                              </div>
                              <div className="p-3 space-y-2.5 text-xs flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-medium text-[#F8FAFC]">{before.label}</span>
                                  <span className="font-mono text-[11px] text-[#94A3B8]">
                                    role=&quot;{before.role}&quot; · {before.lwcTag}
                                  </span>
                                </div>
                                <div className="bg-[#131929] border border-dashed border-[#EF4444]/40 rounded px-2.5 py-1.5 font-mono text-[11px] text-[#FCA5A5] break-words">
                                  Geometry: {before.boundingBox}
                                </div>
                                <div>
                                  <div className="text-[11px] text-[#64748B] mb-1">DOM Element</div>
                                  <pre className="bg-[#0F172A] border border-[#1E293B] rounded p-2 text-[11px] font-mono text-[#FECACA] whitespace-pre-wrap overflow-x-auto">
                                    {before.domSnippet}
                                  </pre>
                                </div>
                                <div>
                                  <div className="text-[11px] text-[#64748B] mb-1">ARIA Snapshot</div>
                                  <pre className="bg-[#0F172A] border border-[#1E293B] rounded p-2 text-[11px] font-mono text-[#CBD5E1] whitespace-pre-wrap overflow-x-auto">
                                    {before.ariaSnippet}
                                  </pre>
                                </div>
                              </div>
                            </div>

                            {/* AFTER SNAPSHOT */}
                            <div
                              className={`bg-[#0B1120] border rounded-md overflow-hidden flex flex-col ${
                                isBlockedDefect ? 'border-[#F59E0B]/40' : 'border-[#22C55E]/35'
                              }`}
                            >
                              <div
                                className={`px-3 py-2 border-b flex items-center justify-between gap-2 text-[11px] font-mono ${
                                  isBlockedDefect
                                    ? 'bg-[#1A1610] border-[#F59E0B]/25 text-[#FCD34D]'
                                    : 'bg-[#0E1E19] border-[#22C55E]/25 text-[#86EFAC]'
                                }`}
                              >
                                <span className="font-semibold">
                                  AFTER ·{' '}
                                  {isBlockedDefect
                                    ? 'ASSERTION PRESERVED'
                                    : after.status.replace('_', ' ').toUpperCase()}
                                </span>
                                <span className="tabular-nums">
                                  {after.matchCount} match{after.matchCount === 1 ? '' : 'es'}
                                </span>
                              </div>
                              <div className="p-3 space-y-2.5 text-xs flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-medium text-[#F8FAFC]">{after.label}</span>
                                  <span className="font-mono text-[11px] text-[#94A3B8]">
                                    role=&quot;{after.role}&quot; · {after.lwcTag}
                                  </span>
                                </div>
                                <div
                                  className={`bg-[#131929] border rounded px-2.5 py-1.5 font-mono text-[11px] break-words ${
                                    isBlockedDefect
                                      ? 'border-[#F59E0B]/40 text-[#FCD34D]'
                                      : 'border-[#22C55E]/40 text-[#86EFAC]'
                                  }`}
                                >
                                  Geometry: {after.boundingBox}
                                </div>
                                <div>
                                  <div className="text-[11px] text-[#64748B] mb-1">
                                    Resolved Target / Guardrail
                                  </div>
                                  <pre className="bg-[#0F172A] border border-[#1E293B] rounded p-2 text-[11px] font-mono text-[#DCFCE7] whitespace-pre-wrap overflow-x-auto">
                                    {after.domSnippet}
                                  </pre>
                                </div>
                                <div>
                                  <div className="text-[11px] text-[#64748B] mb-1">
                                    Verified ARIA Node
                                  </div>
                                  <pre className="bg-[#0F172A] border border-[#1E293B] rounded p-2 text-[11px] font-mono text-[#CBD5E1] whitespace-pre-wrap overflow-x-auto">
                                    {after.ariaSnippet}
                                  </pre>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Locator Fix Decision Logic Pipeline */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-display font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                              <Crosshair className="w-3.5 h-3.5 text-[#38BDF8]" />
                              <span>Locator Fix Decision Logic ({logic.length} Steps)</span>
                            </span>
                            <span className="font-mono text-[11px] text-[#64748B]">
                              Multi-Signal Resolution
                            </span>
                          </div>

                          <div className="border border-[#1E293B] rounded-md divide-y divide-[#1E293B] bg-[#0B1120]">
                            {logic.map((item) => {
                              const meta = SIGNAL_LABELS[item.signal] ?? SIGNAL_LABELS.aria_tree;
                              return (
                                <div key={item.step} className="p-3 space-y-1 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono font-medium text-[#F8FAFC]">
                                      Step {item.step}
                                    </span>
                                    <span className={`font-mono text-[11px] ${meta.color}`}>
                                      {meta.label}
                                    </span>
                                  </div>
                                  <p className="text-[#CBD5E1] leading-relaxed">{item.reasoning}</p>
                                  <div className="text-[11px] font-mono text-[#38BDF8]">
                                    → {item.outcome}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* POM-Scoped Code Diff */}
                        <div className="space-y-2">
                          <div className="text-xs font-display font-semibold text-[#F8FAFC]">
                            Page Object Patch Diff ({attempt.targetFile})
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="bg-[#1A1014] border border-[#EF4444]/30 rounded-md p-3">
                              <div className="text-[11px] font-mono text-[#FCA5A5] mb-1.5">
                                - Before (Failing Locator)
                              </div>
                              <pre className="text-xs font-mono text-[#FECACA] whitespace-pre-wrap overflow-x-auto">
                                {attempt.brokenSnippet}
                              </pre>
                            </div>
                            <div className="bg-[#0E1E19] border border-[#22C55E]/30 rounded-md p-3">
                              <div className="text-[11px] font-mono text-[#86EFAC] mb-1.5">
                                + After (Resilient POM Locator)
                              </div>
                              <pre className="text-xs font-mono text-[#DCFCE7] whitespace-pre-wrap overflow-x-auto">
                                {attempt.healedSnippet}
                              </pre>
                            </div>
                          </div>
                        </div>

                        {attempt.ragMemoryUsed.length > 0 && (
                          <div className="text-xs text-[#94A3B8] bg-[#0B1120] border border-[#1E293B] rounded px-3 py-2">
                            <span className="text-[#64748B] mr-2">RAG Failure Memory Consulted:</span>
                            <span className="font-mono text-[#CBD5E1]">
                              {attempt.ragMemoryUsed.join(' · ')}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Tab 3: Reviewer / Guardrail Agent Verdict */}
            {outputTab === 'reviewer' && (
              <div className="space-y-4">
                {!currentRun?.reviewerVerdict ? (
                  <div className="py-16 text-center text-sm text-[#64748B]">
                    Reviewer / Guardrail Agent audits every generated POM, spec, and Healer patch
                    before committing to the Universal Repository.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="bg-[#151E32] border border-[#1E293B] rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#F8FAFC]">
                          PR Guardrail Decision:{' '}
                          <span
                            className={`font-mono ${
                              currentRun.reviewerVerdict.decision === 'APPROVED'
                                ? 'text-[#22C55E]'
                                : 'text-[#F59E0B]'
                            }`}
                          >
                            {currentRun.reviewerVerdict.decision}
                          </span>
                        </div>
                        <p className="text-xs text-[#CBD5E1]">
                          {currentRun.reviewerVerdict.summary}
                        </p>
                      </div>
                      {currentRun.reviewerVerdict.revisionApplied && (
                        <span className="font-mono text-xs text-[#38BDF8]">
                          1-Pass Auto-Revision Applied
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {[
                        {
                          label: 'Non-Destructive Assertions',
                          desc: 'No deleted/weakened expect(), no test.skip(), no waitForTimeout()',
                          ok: currentRun.reviewerVerdict.nonDestructiveCheck,
                        },
                        {
                          label: 'Strict POM Encapsulation',
                          desc: 'Zero raw page.locator/getByRole inside tests/<object>/*.spec',
                          ok: currentRun.reviewerVerdict.pomEncapsulationCheck,
                        },
                        {
                          label: 'Healer Scope Safety',
                          desc: 'Self-healing edits restricted strictly to shared Page Object',
                          ok: currentRun.reviewerVerdict.scopeSafetyCheck,
                        },
                        {
                          label: 'Syntax & Assertions Preserved',
                          desc: 'Clean TypeScript/JS compilation and business checks intact',
                          ok:
                            currentRun.reviewerVerdict.syntaxCheck &&
                            currentRun.reviewerVerdict.assertionsPreserved,
                        },
                      ].map((check) => (
                        <div
                          key={check.label}
                          className="bg-[#0B1120] border border-[#1E293B] rounded-md p-3.5 space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[#F8FAFC]">{check.label}</span>
                            <span
                              className={`font-mono ${
                                check.ok ? 'text-[#22C55E]' : 'text-[#EF4444]'
                              }`}
                            >
                              {check.ok ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                          <p className="text-[#64748B]">{check.desc}</p>
                        </div>
                      ))}
                    </div>

                    {currentRun.reviewerVerdict.findings.length > 0 && (
                      <div className="border border-[#1E293B] rounded-md divide-y divide-[#1E293B]">
                        {currentRun.reviewerVerdict.findings.map((f, idx) => (
                          <div key={idx} className="p-3 text-xs space-y-0.5">
                            <div className="flex items-center justify-between font-mono">
                              <span
                                className={
                                  f.severity === 'blocker' ? 'text-[#EF4444]' : 'text-[#F59E0B]'
                                }
                              >
                                [{f.severity.toUpperCase()}] {f.rule}
                              </span>
                              <span className="text-[#64748B]">{f.file}</span>
                            </div>
                            <div className="text-[#CBD5E1]">{f.message}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Learner Prevention Rules & Trace Spans */}
            {outputTab === 'learner_spans' && (
              <div className="space-y-5">
                {currentRun?.learnedRules.length ? (
                  <div className="space-y-3">
                    {currentRun.learnedRules.map((rule) => (
                      <div
                        key={rule.id}
                        className="bg-[#151E32] border border-[#1E293B] rounded-lg p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                            <span className="font-mono text-[#38BDF8] mr-2">{rule.id}</span>
                            {rule.title}
                          </h3>
                          <span className="font-mono text-xs text-[#22C55E]">
                            Synced to Repo &amp; RAG
                          </span>
                        </div>
                        <p className="text-xs text-[#CBD5E1]">{rule.summary}</p>
                        <code className="block bg-[#0B1120] border border-[#1E293B] rounded p-2.5 text-xs font-mono text-[#38BDF8]">
                          {rule.locatorGuardrail}
                        </code>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-[#64748B] bg-[#0B1120] border border-[#1E293B] rounded p-3.5">
                    When Triage/Healer resolves a drift or detects a defect, Learner automatically
                    mints a permanent Prevention Rule and updates{' '}
                    <span className="font-mono text-[#CBD5E1]">skills/salesforce-locator-skill.md</span>.
                  </div>
                )}

                {currentRun?.traceSpans?.length ? (
                  <div className="border border-[#1E293B] rounded-md overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-[#151E32] border-b border-[#1E293B] flex items-center justify-between text-xs">
                      <span className="font-medium text-[#F8FAFC]">
                        Langfuse-Compatible Trace Spans
                      </span>
                      <span className="font-mono text-[#64748B]">{currentRun.traceId}</span>
                    </div>
                    <div className="divide-y divide-[#1E293B]">
                      {currentRun.traceSpans.map((sp) => (
                        <div
                          key={sp.spanId}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs font-mono"
                        >
                          <span className="text-[#E2E8F0] capitalize w-28 shrink-0">
                            {sp.agent}
                          </span>
                          <span
                            className={`uppercase text-[11px] w-20 shrink-0 ${
                              sp.status === 'ok'
                                ? 'text-[#22C55E]'
                                : sp.status === 'blocked' || sp.status === 'rejected'
                                  ? 'text-[#F59E0B]'
                                  : 'text-[#94A3B8]'
                            }`}
                          >
                            {sp.status}
                          </span>
                          <span className="text-[#64748B] truncate flex-1">
                            {Object.entries(sp.metadata)
                              .slice(0, 3)
                              .map(([k, v]) => `${k}=${String(v)}`)
                              .join(' · ')}
                          </span>
                          <span className="tabular-nums text-[#94A3B8] shrink-0">
                            {(sp.durationMs / 1000).toFixed(2)}s
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {/* Tab 5: Hybrid RAG Citations */}
            {outputTab === 'rag' && (
              <div className="space-y-3">
                {!currentRun?.ragCitations.length ? (
                  <div className="py-16 text-center text-sm text-[#64748B]">
                    Run the pipeline to inspect retrieved Salesforce RAG chunks with
                    gemini-embedding-2, BM25, RRF, and Gemini Re-Ranker scores.
                  </div>
                ) : (
                  currentRun.ragCitations.map((hit) => (
                    <div
                      key={hit.document.id}
                      className="bg-[#151E32] border border-[#1E293B] rounded-md p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-[13px] font-medium text-[#F1F5F9]">
                          {hit.document.title}
                        </div>
                        <div className="font-mono text-[11px] tabular-nums text-[#38BDF8] whitespace-nowrap">
                          {hit.rerankScore !== undefined
                            ? `Rerank ${hit.rerankScore}/100`
                            : `RRF ${hit.rrfScore.toFixed(4)}`}
                        </div>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#64748B] flex flex-wrap gap-2">
                        <span>{hit.document.category}</span>
                        <span>·</span>
                        <span>Vec {hit.vectorScore.toFixed(3)}</span>
                        <span>·</span>
                        <span>BM25 {hit.bm25Score.toFixed(3)}</span>
                        <span>·</span>
                        <span>RRF {hit.rrfScore.toFixed(4)}</span>
                      </div>
                      {hit.rerankRationale && (
                        <p className="text-xs text-[#CBD5E1]">{hit.rerankRationale}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
