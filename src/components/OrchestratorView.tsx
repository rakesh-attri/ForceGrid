import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Code2,
  Cpu,
  FileSearch,
  Loader2,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  AgentRole,
  AgentRun,
  FailureDrillMode,
  JiraStory,
  SalesforceEnv,
  SalesforcePersona,
  TargetLanguage,
} from '../types/forcegrid';

interface OrchestratorViewProps {
  stories: JiraStory[];
  selectedStoryKey: string;
  onSelectStoryKey: (key: string) => void;
  targetRelease: string;
  onChangeTargetRelease: (release: string) => void;
  sfEnv: SalesforceEnv;
  onChangeSfEnv: (env: SalesforceEnv) => void;
  language: TargetLanguage;
  onChangeLanguage: (lang: TargetLanguage) => void;
  personas: SalesforcePersona[];
  onTogglePersona: (persona: SalesforcePersona) => void;
  useReranker: boolean;
  onToggleReranker: () => void;
  failureDrill: FailureDrillMode;
  onChangeFailureDrill: (mode: FailureDrillMode) => void;
  isRunning: boolean;
  activeAgent: AgentRole | null;
  activeStepLabel: string;
  currentRun: AgentRun | null;
  errorMessage: string | null;
  onRunPipeline: () => void;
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
  { id: 'orchestrator', name: 'Orchestrator', role: 'MCP + Hybrid RAG', icon: Cpu },
  { id: 'planner', name: 'Planner', role: 'specs/*.md + Guards', icon: FileSearch },
  { id: 'generator', name: 'Generator', role: 'POM + ECA JWT + Lint', icon: Code2 },
  { id: 'healer', name: 'Healer', role: 'Verify + Diff + Triage', icon: Wrench },
  { id: 'learner', name: 'Learner', role: 'Next-Release Rules', icon: Brain },
];

type OutputTab = 'plan' | 'healer' | 'learner' | 'rag';

export function OrchestratorView({
  stories,
  selectedStoryKey,
  onSelectStoryKey,
  targetRelease,
  onChangeTargetRelease,
  sfEnv,
  onChangeSfEnv,
  language,
  onChangeLanguage,
  personas,
  onTogglePersona,
  useReranker,
  onToggleReranker,
  failureDrill,
  onChangeFailureDrill,
  isRunning,
  activeAgent,
  activeStepLabel,
  currentRun,
  errorMessage,
  onRunPipeline,
  onOpenFramework,
  onOpenReports,
}: OrchestratorViewProps) {
  const [outputTab, setOutputTab] = useState<OutputTab>('plan');
  const selectedStory = stories.find((s) => s.key === selectedStoryKey) ?? stories[0];

  const getAgentState = (agentId: AgentRole): 'idle' | 'active' | 'done' => {
    if (isRunning && activeAgent === agentId) return 'active';
    const hasLog = currentRun?.orchestratorLog.some((l) => l.agent === agentId);
    if (hasLog) return 'done';
    return 'idle';
  };

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Run Configuration Bar */}
      <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 flex-1 min-w-[300px]">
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
                    {s.key} — {s.summary}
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
                Healer Verification Drill
              </label>
              <select
                id="drill-select"
                value={failureDrill}
                onChange={(e) => onChangeFailureDrill(e.target.value as FailureDrillMode)}
                disabled={isRunning}
                className="w-full h-9 px-3 rounded-md bg-[#151E32] border border-[#1E293B] text-[13px] text-[#F1F5F9] focus:outline-none focus:border-[#38BDF8]"
              >
                <option value="auto_lwc_strict_mode">
                  LWC Strict-Mode Save Collision (Self-Heal)
                </option>
                <option value="auto_combobox_timing">
                  Teleported Lightning Combobox Portal (Self-Heal)
                </option>
                <option value="product_defect_triage">
                  Validation Rule Regression (Product Bug Triage)
                </option>
                <option value="clean_pass">Clean First-Pass Verification</option>
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Output &amp; ECA Auth Target
              </span>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-md bg-[#151E32] border border-[#1E293B] p-0.5">
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => onChangeLanguage('ts')}
                    className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                      language === 'ts'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    TS
                  </button>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => onChangeLanguage('js')}
                    className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                      language === 'js'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    JS
                  </button>
                </div>

                <div className="inline-flex rounded-md bg-[#151E32] border border-[#1E293B] p-0.5">
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => onChangeSfEnv('sandbox')}
                    className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                      sfEnv === 'sandbox'
                        ? 'bg-[#1E293B] text-[#38BDF8]'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    Sandbox
                  </button>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => onChangeSfEnv('production')}
                    className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                      sfEnv === 'production'
                        ? 'bg-[#1E293B] text-[#38BDF8]'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    Prod
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Second row: Multi-Persona RBAC checkboxes + Hybrid RAG Re-Ranker Toggle */}
        <div className="pt-3 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-[#94A3B8]">ECA JWT Personas:</span>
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

          <div className="flex items-center gap-4">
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
              Gemini Re-Ranker: {useReranker ? 'On' : 'Off (BM25 + Vector RRF)'}
            </button>
          </div>
        </div>

        {selectedStory && (
          <div className="pt-3 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A3B8]">
            <p className="max-w-4xl leading-relaxed">
              <span className="font-mono text-[#E2E8F0] mr-2">{selectedStory.key}</span>
              {selectedStory.description}
            </p>
            <span className="font-mono text-[#64748B] whitespace-nowrap">
              {selectedStory.salesforceObject} · {selectedStory.acceptanceCriteria.length} ACs
            </span>
          </div>
        )}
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

      {/* 5-Agent Topology Strip */}
      <section aria-label="Multi-agent topology" className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        {AGENT_NODES.map((node, index) => {
          const Icon = node.icon;
          const state = getAgentState(node.id);
          const lastLog = [...(currentRun?.orchestratorLog ?? [])]
            .reverse()
            .find((l) => l.agent === node.id);

          return (
            <div
              key={node.id}
              className={`relative bg-[#0F172A] border rounded-lg p-4 transition-colors duration-150 ${
                state === 'active'
                  ? 'border-[#38BDF8] bg-[#131F38]'
                  : state === 'done'
                    ? 'border-[#22C55E]/40'
                    : 'border-[#1E293B]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Icon
                    className={`w-4 h-4 ${
                      state === 'active'
                        ? 'text-[#38BDF8]'
                        : state === 'done'
                          ? 'text-[#22C55E]'
                          : 'text-[#64748B]'
                    }`}
                  />
                  <span className="font-display text-[13px] font-semibold text-[#F8FAFC]">
                    {index + 1}. {node.name}
                  </span>
                </div>
                {state === 'active' ? (
                  <Loader2 className="w-3.5 h-3.5 text-[#38BDF8] animate-spin" />
                ) : state === 'done' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" />
                ) : null}
              </div>
              <div className="text-xs text-[#94A3B8]">{node.role}</div>
              <div className="mt-2 font-mono text-[11px] tabular-nums text-[#64748B]">
                {state === 'active'
                  ? 'Executing...'
                  : lastLog?.durationMs
                    ? `${(lastLog.durationMs / 1000).toFixed(2)}s`
                    : 'Standby'}
              </div>
            </div>
          );
        })}
      </section>

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (5 cols): Live Orchestrator Stream & MCP/Prevention Recall */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                Orchestrator Execution Log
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

            <div className="divide-y divide-[#1E293B] max-h-[380px] overflow-y-auto">
              {!currentRun || currentRun.orchestratorLog.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm text-[#94A3B8]">
                    Select a Salesforce Jira story and launch the 5-agent pipeline to inspect live
                    MCP calls, 3-stage Hybrid RAG recall, code generation, healing diffs, and newly
                    learned prevention rules.
                  </p>
                  <button
                    type="button"
                    onClick={onRunPipeline}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors"
                  >
                    <span>Start First Orchestrator Run</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                currentRun.orchestratorLog.map((entry) => (
                  <div key={entry.id} className="px-4 py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[#38BDF8] capitalize">
                        {entry.agent}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                        {entry.durationMs ? `${entry.durationMs}ms` : ''}
                      </span>
                    </div>
                    <div className="text-[13px] font-medium text-[#F1F5F9]">
                      {entry.title}
                    </div>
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

        {/* Right Column (7 cols): Tabbed Agent Outputs */}
        <div className="lg:col-span-7 bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'plan', label: 'Test Plan & Guards' },
                  { id: 'healer', label: 'Healer Diff & Triage' },
                  { id: 'learner', label: 'Learned Prevention' },
                  { id: 'rag', label: 'Hybrid RAG Citations' },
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

            {currentRun && currentRun.status !== 'running' && (
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={onOpenFramework}
                  className="text-[#38BDF8] hover:underline whitespace-nowrap"
                >
                  Inspect Code &amp; ZIP
                </button>
                <span className="text-[#334155]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={onOpenReports}
                  className="text-[#38BDF8] hover:underline whitespace-nowrap"
                >
                  Open Report
                </button>
              </div>
            )}
          </div>

          <div className="p-5 min-h-[460px]">
            {/* Tab 1: Test Plan & Auto-Injected Preventive Guards */}
            {outputTab === 'plan' && (
              <div className="space-y-4">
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
                      ? 'Planner Agent is synthesizing specs/*.md test scenarios and injecting preventive guardrails...'
                      : 'Run the pipeline to generate a structured Playwright Test Plan with RBAC persona and preventive regression cases.'}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                        {currentRun.testPlan.storyKey} Test Objective
                      </h3>
                      <p className="text-xs text-[#94A3B8] leading-relaxed">
                        {currentRun.testPlan.objective}
                      </p>
                      <div className="pt-1 text-xs text-[#64748B] flex flex-wrap gap-2">
                        <span>Auth: {currentRun.testPlan.ecaAuthStrategy}</span>
                        <span>·</span>
                        <span>
                          Data Factory: {currentRun.testPlan.dataFactoryEntities.join(', ')}
                        </span>
                      </div>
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
                            <span>{tc.type.replace('_', ' ')}</span>
                            <span>·</span>
                            <span>{tc.acceptanceCriterionRef}</span>
                            {tc.preventionRuleId && (
                              <>
                                <span>·</span>
                                <span className="text-[#22C55E] font-mono">
                                  Guarded by {tc.preventionRuleId}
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
              </div>
            )}

            {/* Tab 2: Healer Diff & Triage */}
            {outputTab === 'healer' && (
              <div className="space-y-4">
                {!currentRun?.healingAttempts.length ? (
                  <div className="py-16 text-center text-sm text-[#64748B]">
                    {isRunning
                      ? 'Healer Agent is awaiting generated code to run verification & triage...'
                      : currentRun?.status === 'passed'
                        ? 'Zero healing attempts needed — all generated tests passed cleanly on the first pass.'
                        : 'Run the pipeline with a failure drill to observe live Healer diagnosis, Locator Drift patches, or Product Defect triage.'}
                  </div>
                ) : (
                  currentRun.healingAttempts.map((attempt) => (
                    <div key={attempt.attemptNumber} className="space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F8FAFC]">
                          Attempt #{attempt.attemptNumber} · {attempt.failingTestId} (
                          {attempt.targetFile})
                        </span>
                        <span
                          className={`font-mono ${
                            attempt.status === 'product_defect'
                              ? 'text-[#EF4444]'
                              : 'text-[#22C55E]'
                          }`}
                        >
                          {attempt.status === 'product_defect'
                            ? 'Product Defect (Not Masked)'
                            : `Self-Healed (${attempt.classification})`}
                        </span>
                      </div>

                      <div className="bg-[#0B1120] border border-[#1E293B] rounded-md p-3">
                        <div className="text-[11px] font-medium text-[#94A3B8] mb-1">
                          Failure Trace
                        </div>
                        <pre className="text-xs font-mono text-[#FCA5A5] whitespace-pre-wrap overflow-x-auto">
                          {attempt.errorTrace}
                        </pre>
                      </div>

                      <p className="text-xs text-[#CBD5E1] leading-relaxed">
                        <span className="font-medium text-[#F8FAFC]">Root Cause Analysis: </span>
                        {attempt.rootCauseAnalysis}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="bg-[#1A1014] border border-[#EF4444]/30 rounded-md p-3">
                          <div className="text-[11px] font-mono text-[#FCA5A5] mb-1.5">
                            Before (Failing)
                          </div>
                          <pre className="text-xs font-mono text-[#FECACA] whitespace-pre-wrap overflow-x-auto">
                            {attempt.brokenSnippet}
                          </pre>
                        </div>
                        <div className="bg-[#0E1E19] border border-[#22C55E]/30 rounded-md p-3">
                          <div className="text-[11px] font-mono text-[#86EFAC] mb-1.5">
                            After (Healed Role-Based Guardrail)
                          </div>
                          <pre className="text-xs font-mono text-[#DCFCE7] whitespace-pre-wrap overflow-x-auto">
                            {attempt.healedSnippet}
                          </pre>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 3: Newly Learned Prevention Rule */}
            {outputTab === 'learner' && (
              <div className="space-y-4">
                {!currentRun?.learnedRules.length ? (
                  <div className="py-16 text-center text-sm text-[#64748B]">
                    {isRunning
                      ? 'Learner Agent will synthesize upcoming-release prevention rules once Healer completes...'
                      : 'When the Healer fixes a failure or captures a product defect, the Learner Agent automatically mints and embeds a reusable Prevention Rule here.'}
                  </div>
                ) : (
                  currentRun.learnedRules.map((rule) => (
                    <div
                      key={rule.id}
                      className="bg-[#151E32] border border-[#1E293B] rounded-lg p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                          <span className="font-mono text-[#38BDF8] mr-2">{rule.id}</span>
                          {rule.title}
                        </h3>
                        <span className="font-mono text-xs text-[#22C55E]">
                          Embedded in Hybrid RAG
                        </span>
                      </div>
                      <div className="text-xs text-[#94A3B8] flex flex-wrap gap-2">
                        <span>Class: {rule.rootCauseCategory}</span>
                        <span>·</span>
                        <span>Objects: {rule.affectedObjects.join(', ')}</span>
                        <span>·</span>
                        <span>Captured: {rule.releaseCaptured}</span>
                      </div>
                      <p className="text-xs text-[#CBD5E1] leading-relaxed">{rule.summary}</p>
                      <div className="bg-[#0B1120] border border-[#1E293B] rounded p-3 space-y-1.5 text-xs">
                        <div>
                          <span className="text-[#94A3B8]">Auto-Injected Next-Release Test Case: </span>
                          <span className="text-[#F1F5F9]">{rule.preventiveTestCaseTemplate}</span>
                        </div>
                        <div>
                          <span className="text-[#94A3B8]">Locator Guardrail: </span>
                          <code className="text-[#38BDF8]">{rule.locatorGuardrail}</code>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 4: 3-Stage Hybrid RAG Citations */}
            {outputTab === 'rag' && (
              <div className="space-y-3">
                {!currentRun?.ragCitations.length ? (
                  <div className="py-16 text-center text-sm text-[#64748B]">
                    Run the pipeline to inspect retrieved Salesforce RAG chunks with gemini-embedding-2,
                    BM25, RRF, and Gemini Re-Ranker scores.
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
