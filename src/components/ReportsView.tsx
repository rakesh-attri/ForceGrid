import { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Check,
  Copy,
  Download,
  FileBarChart2,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { AgentRun } from '../types/forcegrid';

interface ReportsViewProps {
  runs: AgentRun[];
  selectedRunId: string | null;
  langfuseConfigured: boolean;
  onSelectRunId: (id: string) => void;
  onRunPipeline: () => void;
}

export function ReportsView({
  runs,
  selectedRunId,
  langfuseConfigured,
  onSelectRunId,
  onRunPipeline,
}: ReportsViewProps) {
  const [copiedBug, setCopiedBug] = useState(false);

  const completedRuns = runs.filter((r) => Boolean(r.report));
  const activeRun =
    completedRuns.find((r) => r.id === selectedRunId) ?? completedRuns[0];

  const handleExport = (format: 'html' | 'json' | 'junit') => {
    if (!activeRun) return;
    window.location.href = `/api/reports/${activeRun.id}/export?format=${format}`;
  };

  const handleCopyBugPayload = async () => {
    if (!activeRun?.report?.jiraBugDraft) return;
    await navigator.clipboard.writeText(
      JSON.stringify(activeRun.report.jiraBugDraft, null, 2)
    );
    setCopiedBug(true);
    setTimeout(() => setCopiedBug(false), 1800);
  };

  if (!activeRun || !activeRun.report) {
    return (
      <div className="p-6 max-w-[1440px] mx-auto">
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-12 text-center space-y-4">
          <FileBarChart2 className="w-8 h-8 text-[#38BDF8] mx-auto" />
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              No Execution Reports Recorded Yet
            </h2>
            <p className="text-sm text-[#94A3B8] max-w-lg mx-auto">
              Execute the 7-Agent pipeline to inspect ReportingLabs execution metrics, Jira
              Requirement Traceability, Triage &amp; Reviewer Guardrail verdicts, and Langfuse-compatible
              agent trace spans.
            </p>
          </div>
          <button
            type="button"
            onClick={onRunPipeline}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run First Test Suite</span>
          </button>
        </div>
      </div>
    );
  }

  const report = activeRun.report;
  const cases = activeRun.testPlan?.testCases ?? [];
  const spans = activeRun.traceSpans ?? [];
  const totalSpanMs = Math.max(
    1,
    spans.reduce((acc, s) => acc + Math.max(10, s.durationMs), 0)
  );

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Run Selector & ReportingLabs Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label htmlFor="run-history-select" className="text-xs text-[#94A3B8]">
            Execution Run:
          </label>
          <select
            id="run-history-select"
            value={activeRun.id}
            onChange={(e) => onSelectRunId(e.target.value)}
            className="h-9 px-3 rounded-md bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
          >
            {completedRuns.map((r) => (
              <option key={r.id} value={r.id}>
                {r.storyKey} [{(r.envProfile || 'qa').toUpperCase()} · {r.targetRelease}] —{' '}
                {r.status.replace('_', ' ')} — {new Date(r.startedAt).toLocaleTimeString()}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('html')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ReportingLabs HTML</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('junit')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#151E32] hover:bg-[#1B2640] border border-[#1E293B] text-xs text-[#E2E8F0] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JUnit XML</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#151E32] hover:bg-[#1B2640] border border-[#1E293B] text-xs text-[#E2E8F0] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON + Spans</span>
          </button>
        </div>
      </div>

      {/* 4-Column Tabular Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4">
          <div className="text-xs text-[#94A3B8]">Passed</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#22C55E]">
            {report.passedCount}
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            Out of {report.totalTests} specs ({(report.envProfile || 'qa').toUpperCase()})
          </div>
        </div>
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4">
          <div className="text-xs text-[#94A3B8]">POM Self-Healed</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#38BDF8]">
            {report.healedCount}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            Triage: {activeRun.triageVerdict?.classification || 'N/A'}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4">
          <div className="text-xs text-[#94A3B8]">Failed / Product Defect</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              report.failedCount > 0 ? 'text-[#EF4444]' : 'text-[#94A3B8]'
            }`}
          >
            {report.failedCount}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            {report.jiraBugDraft ? 'Healer blocked · Jira bug drafted' : 'Zero unmasked defects'}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4">
          <div className="text-xs text-[#94A3B8]">Reviewer Guardrail Gate</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${
              activeRun.reviewerVerdict?.decision === 'REJECTED'
                ? 'text-[#F59E0B]'
                : 'text-[#22C55E]'
            }`}
          >
            {activeRun.reviewerVerdict?.decision || 'APPROVED'}
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            {report.preventiveGuardsInjected} preventive guards · {(report.totalDurationMs / 1000).toFixed(2)}s
          </div>
        </div>
      </section>

      {/* Product Defect Triage Card */}
      {report.jiraBugDraft && (
        <section className="bg-[#1A1014] border border-[#EF4444]/40 rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-[#EF4444]" />
              <h2 className="font-display text-sm font-semibold text-[#FEE2E2]">
                Salesforce Product Defect Triaged (Do-Not-Mask-Bugs Enforced)
              </h2>
            </div>
            <button
              type="button"
              onClick={handleCopyBugPayload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#EF4444]/20 hover:bg-[#EF4444]/30 text-xs font-medium text-[#FEE2E2] whitespace-nowrap"
            >
              {copiedBug ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedBug ? 'Copied Jira MCP Payload' : 'Copy Jira Bug Payload'}</span>
            </button>
          </div>
          <div className="text-sm font-medium text-[#F8FAFC]">
            {report.jiraBugDraft.summary}
          </div>
          <div className="text-xs text-[#FCA5A5] flex flex-wrap gap-2">
            <span>Priority: {report.jiraBugDraft.priority}</span>
            <span>·</span>
            <span>Linked Story: {report.jiraBugDraft.linkedStoryKey}</span>
            <span>·</span>
            <span>Environment: {report.jiraBugDraft.environment}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 text-xs">
            <div className="bg-[#0B1120] border border-[#1E293B] rounded p-3">
              <div className="text-[#94A3B8] mb-1">Expected Behavior</div>
              <div className="text-[#E2E8F0]">{report.jiraBugDraft.expectedBehavior}</div>
            </div>
            <div className="bg-[#0B1120] border border-[#1E293B] rounded p-3">
              <div className="text-[#94A3B8] mb-1">Actual Behavior (MCP Snapshot)</div>
              <div className="text-[#FCA5A5]">{report.jiraBugDraft.actualBehavior}</div>
            </div>
          </div>
        </section>
      )}

      {/* 7-Agent Trace & Span Waterfall (Langfuse-Compatible Telemetry) */}
      {spans.length > 0 && (
        <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#38BDF8]" />
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                7-Agent State Graph Trace Waterfall
              </h2>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px] text-[#64748B]">
              <span>Trace: {activeRun.traceId || activeRun.id}</span>
              <span>·</span>
              <span className={langfuseConfigured ? 'text-[#22C55E]' : 'text-[#94A3B8]'}>
                {langfuseConfigured ? 'Langfuse Export Active' : 'Built-In Telemetry Spans'}
              </span>
            </div>
          </div>
          <div className="divide-y divide-[#1E293B]">
            {spans.map((span) => {
              const widthPct = Math.max(4, Math.round((Math.max(10, span.durationMs) / totalSpanMs) * 100));
              const statusColor =
                span.status === 'ok'
                  ? 'text-[#22C55E]'
                  : span.status === 'blocked' || span.status === 'rejected'
                    ? 'text-[#F59E0B]'
                    : span.status === 'skipped'
                      ? 'text-[#94A3B8]'
                      : 'text-[#EF4444]';
              const barColor =
                span.status === 'ok'
                  ? 'bg-[#2563EB]'
                  : span.status === 'blocked' || span.status === 'rejected'
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#334155]';

              return (
                <div
                  key={span.spanId}
                  className="px-4 py-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-center text-xs"
                >
                  <div className="md:col-span-2 font-mono text-[#F8FAFC] capitalize">
                    {span.agent}
                  </div>
                  <div className={`md:col-span-1 font-mono uppercase text-[11px] ${statusColor}`}>
                    {span.status}
                  </div>
                  <div className="md:col-span-4 flex items-center gap-3">
                    <div className="flex-1 h-2 bg-[#0B1120] rounded overflow-hidden">
                      <div className={`h-full ${barColor}`} style={{ width: `${widthPct}%` }} />
                    </div>
                    <span className="font-mono tabular-nums text-[#94A3B8] w-16 text-right shrink-0">
                      {(span.durationMs / 1000).toFixed(2)}s
                    </span>
                  </div>
                  <div className="md:col-span-5 font-mono text-[11px] text-[#64748B] truncate">
                    {Object.entries(span.metadata)
                      .map(([k, v]) => `${k}=${String(v)}`)
                      .join(' · ')}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Reviewer Guardrail Verification Card */}
      {activeRun.reviewerVerdict && (
        <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
              <ShieldCheck className="w-4 h-4 text-[#22C55E]" />
              <span>Reviewer / Guardrail Audit Checklist</span>
            </div>
            <span className="font-mono text-xs text-[#94A3B8]">
              {activeRun.reviewerVerdict.decision}
              {activeRun.reviewerVerdict.revisionApplied ? ' (Auto-Revised)' : ''}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
            {[
              { label: 'Non-Destructive', ok: activeRun.reviewerVerdict.nonDestructiveCheck },
              { label: 'POM Encapsulation', ok: activeRun.reviewerVerdict.pomEncapsulationCheck },
              { label: 'Scope Safety', ok: activeRun.reviewerVerdict.scopeSafetyCheck },
              { label: 'Syntax Valid', ok: activeRun.reviewerVerdict.syntaxCheck },
              { label: 'Assertions Kept', ok: activeRun.reviewerVerdict.assertionsPreserved },
            ].map((item) => (
              <div
                key={item.label}
                className="bg-[#0B1120] border border-[#1E293B] rounded px-3 py-2 flex items-center justify-between"
              >
                <span className="text-[#94A3B8]">{item.label}</span>
                <span className={item.ok ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                  {item.ok ? 'PASS' : 'FAIL'}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-[#CBD5E1]">{activeRun.reviewerVerdict.summary}</p>
        </section>
      )}

      {/* Requirement Traceability Matrix */}
      <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
            Requirement Traceability Matrix ({activeRun.storyKey})
          </h2>
          <span className="text-xs text-[#64748B]">
            Jira AC → POM-Backed Playwright Spec → Learner Prevention Guard
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#151E32] text-[#94A3B8]">
                <th className="py-2.5 px-4 font-medium">Jira Acceptance Criterion</th>
                <th className="py-2.5 px-4 font-medium whitespace-nowrap">Test Cases</th>
                <th className="py-2.5 px-4 font-medium whitespace-nowrap">Prevention Guard</th>
                <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {report.traceabilityMatrix.map((row, idx) => (
                <tr key={idx} className="hover:bg-[#11192C]">
                  <td className="py-3 px-4 text-[#E2E8F0]">{row.criterion}</td>
                  <td className="py-3 px-4 font-mono text-[#38BDF8] whitespace-nowrap">
                    {row.testCaseIds.join(', ')}
                  </td>
                  <td className="py-3 px-4 font-mono text-[#94A3B8] whitespace-nowrap">
                    {row.preventionRuleIds.length ? row.preventionRuleIds.join(', ') : '—'}
                  </td>
                  <td
                    className={`py-3 px-4 font-mono text-right whitespace-nowrap ${
                      row.status === 'passed'
                        ? 'text-[#22C55E]'
                        : row.status === 'healed'
                          ? 'text-[#38BDF8]'
                          : 'text-[#EF4444]'
                    }`}
                  >
                    {row.status.replace('_', ' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Test Execution Table */}
      <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
            Playwright Test Execution Results
          </h2>
          <span className="text-xs text-[#64748B]">
            ReportingLabs format · .auth/{(activeRun.envProfile || 'qa').toLowerCase()}/ ECA JWT
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#151E32] text-[#94A3B8]">
                <th className="py-2.5 px-4 font-medium">ID</th>
                <th className="py-2.5 px-4 font-medium">Scenario</th>
                <th className="py-2.5 px-4 font-medium">Tags</th>
                <th className="py-2.5 px-4 font-medium">Persona</th>
                <th className="py-2.5 px-4 font-medium text-right">Duration</th>
                <th className="py-2.5 px-4 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {cases.map((tc) => (
                <tr key={tc.id} className="hover:bg-[#11192C]">
                  <td className="py-3 px-4 font-mono text-[#38BDF8] whitespace-nowrap">{tc.id}</td>
                  <td className="py-3 px-4 text-[#F1F5F9]">{tc.title}</td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[#94A3B8]">
                    {(tc.tags ?? []).slice(0, 3).join(' ')}
                  </td>
                  <td className="py-3 px-4 text-[#94A3B8] whitespace-nowrap">{tc.persona}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-right text-[#94A3B8] whitespace-nowrap">
                    {((tc.durationMs ?? 1200) / 1000).toFixed(2)}s
                  </td>
                  <td
                    className={`py-3 px-4 font-mono text-right whitespace-nowrap ${
                      tc.status === 'passed'
                        ? 'text-[#22C55E]'
                        : tc.status === 'healed'
                          ? 'text-[#38BDF8]'
                          : 'text-[#EF4444]'
                    }`}
                  >
                    {(tc.status ?? 'passed').replace('_', ' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* POM-Scoped Healer Side-by-Side Diff Archive */}
      {activeRun.healingAttempts.length > 0 && (
        <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
            Triage &amp; POM-Scoped Healing Archive ({activeRun.healingAttempts.length})
          </h2>
          {activeRun.healingAttempts.map((h) => (
            <div key={h.attemptNumber} className="space-y-2.5">
              <div className="text-xs text-[#CBD5E1]">
                <span className="font-mono text-[#38BDF8] mr-2">{h.targetFile}</span>
                {h.rootCauseAnalysis}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <pre className="bg-[#1A1014] border border-[#EF4444]/30 rounded p-3 text-xs font-mono text-[#FECACA] whitespace-pre-wrap overflow-x-auto">
                  {h.brokenSnippet}
                </pre>
                <pre className="bg-[#0E1E19] border border-[#22C55E]/30 rounded p-3 text-xs font-mono text-[#DCFCE7] whitespace-pre-wrap overflow-x-auto">
                  {h.healedSnippet}
                </pre>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
