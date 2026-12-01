import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Play,
} from 'lucide-react';
import { GeneratedFile, LintAudit } from '../types/forcegrid';

interface FrameworkIdeViewProps {
  files: GeneratedFile[];
  lintAudit?: LintAudit;
  storyKey: string;
  onExportZip: () => void;
  onRunPipeline: () => void;
}

const CATEGORY_ORDER: Array<{ key: GeneratedFile['category']; label: string }> = [
  { key: 'spec', label: 'Tests & Official Seed' },
  { key: 'pom', label: 'Page Objects & LWC Locators' },
  { key: 'auth', label: 'ECA JWT Auth & Setup Docs' },
  { key: 'api', label: 'SObject REST Data Factory' },
  { key: 'skill', label: 'Plans & Locator Skills' },
  { key: 'config', label: 'Playwright, ReportingLabs & MCP' },
  { key: 'agent', label: 'Playwright Test Agents' },
  { key: 'ci', label: 'CI/CD Sharding' },
];

export function FrameworkIdeView({
  files,
  lintAudit,
  storyKey,
  onExportZip,
  onRunPipeline,
}: FrameworkIdeViewProps) {
  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path ?? '');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (files.length && !files.some((f) => f.path === selectedPath)) {
      setSelectedPath(files[0].path);
    }
  }, [files, selectedPath]);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (files.length === 0) {
    return (
      <div className="p-6 max-w-[1440px] mx-auto">
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-12 text-center space-y-4">
          <FileCode2 className="w-8 h-8 text-[#38BDF8] mx-auto" />
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
              No Generated Framework Yet
            </h2>
            <p className="text-sm text-[#94A3B8] max-w-lg mx-auto">
              Run the Orchestrator Pipeline for {storyKey} to assemble the complete Playwright Test
              Agents repository—including External Client App JWT login, SObject REST Data Factory,
              role-based Page Objects, ReportingLabs config, and GitHub Actions CI.
            </p>
          </div>
          <button
            type="button"
            onClick={onRunPipeline}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Generate Framework Now</span>
          </button>
        </div>
      </div>
    );
  }

  const codeLines = activeFile ? activeFile.content.split('\n') : [];

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-5">
      {/* Locator Quality Gate Summary Strip */}
      {lintAudit && (
        <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-xs">
            {lintAudit.passed ? (
              <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
            )}
            <span className="font-medium text-[#F8FAFC]">
              Salesforce Locator Quality Gate:{' '}
              <span className={lintAudit.passed ? 'text-[#22C55E]' : 'text-[#F59E0B]'}>
                {lintAudit.passed ? 'Passed' : 'Warnings Flagged'}
              </span>
            </span>
            <span className="text-[#334155]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#94A3B8]">
              Score {lintAudit.score}/100
            </span>
            <span className="text-[#334155]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#94A3B8]">
              {lintAudit.roleLocatorCount} Role / ARIA Assertions
            </span>
            <span className="text-[#334155]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#94A3B8]">
              {lintAudit.issues.length} Anti-Patterns
            </span>
          </div>

          <button
            type="button"
            onClick={onExportZip}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Complete ZIP ({files.length} files)</span>
          </button>
        </section>
      )}

      {lintAudit && lintAudit.issues.length > 0 && (
        <section className="bg-[#1A1610] border border-[#F59E0B]/30 rounded-lg p-4 space-y-2">
          <div className="text-xs font-semibold text-[#FCD34D]">
            Locator Linter Findings ({lintAudit.issues.length})
          </div>
          <div className="divide-y divide-[#F59E0B]/15">
            {lintAudit.issues.map((issue, i) => (
              <div key={i} className="py-2 text-xs space-y-0.5">
                <div className="font-mono text-[#FDE68A]">
                  {issue.ruleId} · {issue.file}:{issue.line} — {issue.message}
                </div>
                <div className="text-[#CBD5E1]">{issue.recommendation}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* IDE Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#1E293B] rounded-lg overflow-hidden bg-[#0F172A] min-h-[620px]">
        {/* File Explorer */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#1E293B] bg-[#0B1120] p-3 space-y-4 overflow-y-auto max-h-[680px]">
          {CATEGORY_ORDER.map((group) => {
            const groupFiles = files.filter((f) => f.category === group.key);
            if (!groupFiles.length) return null;
            return (
              <div key={group.key} className="space-y-1">
                <div className="px-2 text-[11px] font-medium text-[#64748B]">
                  {group.label}
                </div>
                {groupFiles.map((file) => {
                  const isSelected = file.path === activeFile?.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono truncate transition-colors ${
                        isSelected
                          ? 'bg-[#151E32] text-[#38BDF8]'
                          : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#11192C]'
                      }`}
                      title={file.path}
                    >
                      {file.path}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </aside>

        {/* Code Viewport */}
        <div className="lg:col-span-9 flex flex-col min-w-0">
          {activeFile && (
            <>
              <div className="px-4 py-3 border-b border-[#1E293B] bg-[#151E32] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-xs text-[#F8FAFC] truncate">
                    {activeFile.path}
                  </div>
                  <div className="text-xs text-[#94A3B8] truncate">
                    {activeFile.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0F172A] hover:bg-[#1B2640] border border-[#1E293B] text-xs text-[#E2E8F0] whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy File</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex-1 overflow-auto bg-[#0B1120] max-h-[610px]">
                <table className="w-full border-collapse font-mono text-xs leading-6">
                  <tbody>
                    {codeLines.map((line, idx) => (
                      <tr key={idx} className="hover:bg-[#151E32]/40">
                        <td className="w-12 px-3 text-right select-none text-[#475569] tabular-nums border-r border-[#1E293B]/60 align-top">
                          {idx + 1}
                        </td>
                        <td className="px-4 text-[#E2E8F0] whitespace-pre">
                          {line || ' '}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
