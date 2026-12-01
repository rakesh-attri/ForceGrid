import { useState } from 'react';
import {
  AlertOctagon,
  Check,
  Copy,
  Download,
  FileBarChart2,
  Play,
} from 'lucide-react';
import { AgentRun } from '../types/forcegrid';

interface ReportsViewProps {
  runs: AgentRun[];
  selectedRunId: string | null;
  onSelectRunId: (id: string) => void;
  onRunPipeline: () => void;
}

export function ReportsView({
  runs,
  selectedRunId,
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
              Execute an Orchestrator run to inspect ReportingLabs-compatible test execution metrics,
              Jira Requirement Traceability, Healer diffs, and Product Defect triage.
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
                {r.storyKey} ({r.targetRelease}) — {r.status.replace('_', ' ')} —{' '}
                {new Date(r.startedAt).toLocaleTimeString()}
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
            <span>JSON</span>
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
            Out of {report.totalTests} specs
          </div>
        </div>
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4">
          <div className="text-xs text-[#94A3B8]">Self-Healed</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#38BDF8]">
            {report.healedCount}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">Patched &amp; verified green</div>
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
            {report.jiraBugDraft ? 'Jira bug ticket drafted' : 'Zero unmasked defects'}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4">
          <div className="text-xs text-[#94A3B8]">Preventive Guards Active</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F8FAFC]">
            {report.preventiveGuardsInjected}
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            Run duration {(report.totalDurationMs / 1000).toFixed(2)}s
          </div>
        </div>
      </section>

      {/* Product Defect Triage Card (if Healer detected real Salesforce bug) */}
      {report.jiraBugDraft && (
        <section className="bg-[#1A1014] border border-[#EF4444]/40 rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-[#EF4444]" />
              <h2 className="font-display text-sm font-semibold text-[#FEE2E2]">
                Salesforce Product Defect Triaged (Healer Blocked Masking)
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

      {/* Requirement Traceability Matrix */}
      <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
            Requirement Traceability Matrix ({activeRun.storyKey})
          </h2>
          <span className="text-xs text-[#64748B]">
            Jira AC → Playwright Spec → Learner Prevention Guard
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
            ReportingLabs format · ECA JWT storageState
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#151E32] text-[#94A3B8]">
                <th className="py-2.5 px-4 font-medium">ID</th>
                <th className="py-2.5 px-4 font-medium">Scenario</th>
                <th className="py-2.5 px-4 font-medium">Persona</th>
                <th className="py-2.5 px-4 font-medium">Type</th>
                <th className="py-2.5 px-4 font-medium text-right">Duration</th>
                <th className="py-2.5 px-4 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {cases.map((tc) => (
                <tr key={tc.id} className="hover:bg-[#11192C]">
                  <td className="py-3 px-4 font-mono text-[#38BDF8] whitespace-nowrap">{tc.id}</td>
                  <td className="py-3 px-4 text-[#F1F5F9]">{tc.title}</td>
                  <td className="py-3 px-4 text-[#94A3B8] whitespace-nowrap">{tc.persona}</td>
                  <td className="py-3 px-4 text-[#94A3B8] whitespace-nowrap">
                    {tc.type.replace('_', ' ')}
                  </td>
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

      {/* Healer Side-by-Side Diff Archive */}
      {activeRun.healingAttempts.length > 0 && (
        <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
            Self-Healing Patch History ({activeRun.healingAttempts.length})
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
