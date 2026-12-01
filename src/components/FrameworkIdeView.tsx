import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FolderGit2,
  Layers,
  Play,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  GeneratedFile,
  LintAudit,
  SfEnvProfile,
  TargetLanguage,
  UniversalRepoState,
} from '../types/forcegrid';

interface FrameworkIdeViewProps {
  universalRepo: UniversalRepoState;
  files: GeneratedFile[];
  lintAudit?: LintAudit;
  onExportZip: () => void;
  onRunPipeline: () => void;
  onUpdateRepoSettings: (settings: {
    language?: TargetLanguage;
    activeEnvProfile?: SfEnvProfile;
  }) => void;
  onRemoveStory: (storyKey: string) => void;
}

const CORE_GROUPS: Array<{ key: GeneratedFile['category']; label: string }> = [
  { key: 'pom', label: 'Base POM & LWC Helpers' },
  { key: 'fixture', label: 'Custom Playwright Fixtures' },
  { key: 'spec', label: 'Official Seed Test' },
  { key: 'auth', label: 'Multi-Env ECA JWT Auth' },
  { key: 'api', label: 'SObject REST Data Factory' },
  { key: 'config', label: 'Playwright, Env & ReportingLabs' },
  { key: 'agent', label: '7-Agent State Graph & CLI' },
  { key: 'skill', label: 'Skills & Playbook Docs' },
  { key: 'ci', label: 'CI/CD Dispatch & Sharding' },
];

const TAG_FILTERS = ['all', '@smoke', '@regression', '@rbac', '@preventive', '@validation'] as const;

export function FrameworkIdeView({
  universalRepo,
  files,
  lintAudit,
  onExportZip,
  onRunPipeline,
  onUpdateRepoSettings,
  onRemoveStory,
}: FrameworkIdeViewProps) {
  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path ?? '');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (files.length && !files.some((f) => f.path === selectedPath)) {
      setSelectedPath(files[0].path);
    }
  }, [files, selectedPath]);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];
  const automatedStories = Object.values(universalRepo.automatedStories).sort((a, b) =>
    a.storyKey.localeCompare(b.storyKey)
  );
  const sharedPoms = Object.values(universalRepo.sharedPageObjects).sort((a, b) =>
    a.className.localeCompare(b.className)
  );

  const sprintFiles = files.filter((f) => f.scope === 'sprint_artifact');
  const coreFiles = files.filter((f) => f.scope === 'core');

  const filteredSprintSpecs = sprintFiles.filter((f) => {
    if (f.category !== 'spec') return false;
    if (tagFilter === 'all') return true;
    return f.tags?.includes(tagFilter);
  });
  const sprintPlans = sprintFiles.filter((f) => f.category === 'skill');
  const sprintPoms = sprintFiles.filter((f) => f.category === 'pom');

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const codeLines = activeFile ? activeFile.content.split('\n') : [];

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-5">
      {/* Universal Repo Overview & Quality Gate Bar */}
      <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-[#38BDF8]" />
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                ForceGrid Universal Persistent Repository
              </h2>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Download once into Git. Every new Jira story safely auto-merges into shared SObject
              Page Objects, updates custom Playwright fixtures, and appends tagged specs under{' '}
              <span className="font-mono text-[#CBD5E1]">tests/&lt;object&gt;/</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Language Toggle */}
            <div className="inline-flex rounded-md bg-[#151E32] border border-[#1E293B] p-0.5">
              {(['ts', 'js'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onUpdateRepoSettings({ language: lang })}
                  className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                    universalRepo.language === lang
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {lang.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Default Env Profile */}
            <div className="inline-flex rounded-md bg-[#151E32] border border-[#1E293B] p-0.5">
              {(['dev', 'qa', 'uat'] as const).map((env) => (
                <button
                  key={env}
                  type="button"
                  onClick={() => onUpdateRepoSettings({ activeEnvProfile: env })}
                  className={`px-2.5 py-1 text-xs font-mono uppercase rounded transition-colors ${
                    universalRepo.activeEnvProfile === env
                      ? 'bg-[#1E293B] text-[#38BDF8]'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {env}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onExportZip}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Repo ZIP ({files.length} files)</span>
            </button>
          </div>
        </div>

        {/* Cross-Suite POM & Locator Quality Gate Strip */}
        {lintAudit && (
          <div className="pt-3 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              {lintAudit.passed && lintAudit.pomCompliancePassed ? (
                <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
              )}
              <span className="font-medium text-[#F8FAFC]">
                POM &amp; Locator Gate:{' '}
                <span
                  className={
                    lintAudit.passed && lintAudit.pomCompliancePassed
                      ? 'text-[#22C55E]'
                      : 'text-[#F59E0B]'
                  }
                >
                  {lintAudit.passed && lintAudit.pomCompliancePassed
                    ? 'Strict POM Verified'
                    : 'Findings Flagged'}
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
                {sharedPoms.length} Shared POMs
              </span>
              <span className="text-[#334155]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-[#94A3B8]">
                {automatedStories.length} Automated Stories
              </span>
              <span className="text-[#334155]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-[#94A3B8]">
                {universalRepo.locatorCache.length} Cached Locators
              </span>
            </div>

            <div className="font-mono text-[11px] text-[#64748B]">
              SF_ENV={universalRepo.activeEnvProfile} · npx playwright test --grep @smoke
            </div>
          </div>
        )}
      </section>

      {/* Automated Stories Registry Strip */}
      <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
            <Layers className="w-4 h-4 text-[#38BDF8]" />
            <span>Accumulated Sprint Stories in This Repository ({automatedStories.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {TAG_FILTERS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setTagFilter(tag)}
                className={`px-2 py-1 rounded text-[11px] font-mono transition-colors ${
                  tagFilter === tag
                    ? 'bg-[#151E32] text-[#38BDF8] border border-[#38BDF8]/40'
                    : 'text-[#64748B] hover:text-[#CBD5E1] border border-transparent'
                }`}
              >
                {tag === 'all' ? 'All Tags' : tag}
              </button>
            ))}
          </div>
        </div>

        {automatedStories.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0B1120] border border-[#1E293B] rounded-md px-4 py-3 text-xs text-[#94A3B8]">
            <span>
              Core framework, BaseSalesforcePage, custom fixtures, and seeded LeadPage /
              OpportunityPage are ready. Automate your first Jira story to append specs into{' '}
              <code className="text-[#38BDF8]">tests/&lt;object&gt;/</code>.
            </span>
            <button
              type="button"
              onClick={onRunPipeline}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap"
            >
              <Play className="w-3 h-3" />
              <span>Automate First Story</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {automatedStories.map((st) => (
              <div
                key={st.storyKey}
                className="bg-[#0B1120] border border-[#1E293B] rounded-md p-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedPath(st.specPath)}
                      className="font-mono text-[#38BDF8] hover:underline font-medium"
                    >
                      {st.storyKey}
                    </button>
                    <span className="font-mono text-[11px] text-[#64748B] uppercase">
                      {st.envProfile}
                    </span>
                    <span
                      className={`font-mono text-[11px] ${
                        st.status === 'defect_detected'
                          ? 'text-[#EF4444]'
                          : st.status === 'healed_pass'
                            ? 'text-[#38BDF8]'
                            : 'text-[#22C55E]'
                      }`}
                    >
                      {st.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-[#E2E8F0] truncate">{st.summary}</div>
                  <div className="font-mono text-[11px] text-[#64748B] truncate">
                    {st.specPath} → {st.pageObjectClass}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveStory(st.storyKey)}
                  title={`Remove ${st.storyKey} spec from repository`}
                  aria-label={`Remove ${st.storyKey} spec from repository`}
                  className="p-1.5 rounded text-[#64748B] hover:text-[#EF4444] hover:bg-[#151E32] shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {lintAudit && lintAudit.issues.length > 0 && (
        <section className="bg-[#1A1610] border border-[#F59E0B]/30 rounded-lg p-4 space-y-2">
          <div className="text-xs font-semibold text-[#FCD34D]">
            POM &amp; Locator Linter Findings ({lintAudit.issues.length})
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
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#1E293B] rounded-lg overflow-hidden bg-[#0F172A] min-h-[600px]">
        {/* Dual-Section File Explorer */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#1E293B] bg-[#0B1120] p-3 space-y-5 overflow-y-auto max-h-[680px]">
          {/* Section 1: Accumulated Sprint Suite */}
          <div className="space-y-3">
            <div className="px-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#38BDF8]">
              <span>Sprint Suite &amp; POMs</span>
              <span className="font-mono tabular-nums">{sprintFiles.length}</span>
            </div>

            {filteredSprintSpecs.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 text-[11px] font-medium text-[#64748B]">
                  Object-Foldered Specs ({filteredSprintSpecs.length})
                </div>
                {filteredSprintSpecs.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono truncate transition-colors ${
                      file.path === activeFile?.path
                        ? 'bg-[#151E32] text-[#38BDF8]'
                        : 'text-[#CBD5E1] hover:text-white hover:bg-[#11192C]'
                    }`}
                    title={file.path}
                  >
                    {file.path}
                  </button>
                ))}
              </div>
            )}

            {sprintPoms.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 text-[11px] font-medium text-[#64748B]">
                  Shared SObject Page Objects ({sprintPoms.length})
                </div>
                {sprintPoms.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono truncate transition-colors ${
                      file.path === activeFile?.path
                        ? 'bg-[#151E32] text-[#38BDF8]'
                        : 'text-[#CBD5E1] hover:text-white hover:bg-[#11192C]'
                    }`}
                    title={file.path}
                  >
                    {file.path}
                  </button>
                ))}
              </div>
            )}

            {sprintPlans.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 text-[11px] font-medium text-[#64748B]">
                  Editable Test Plans ({sprintPlans.length})
                </div>
                {sprintPlans.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono truncate transition-colors ${
                      file.path === activeFile?.path
                        ? 'bg-[#151E32] text-[#38BDF8]'
                        : 'text-[#CBD5E1] hover:text-white hover:bg-[#11192C]'
                    }`}
                    title={file.path}
                  >
                    {file.path}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: Permanent Core Framework */}
          <div className="pt-4 border-t border-[#1E293B] space-y-3">
            <div className="px-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              <span>Permanent Core</span>
              <span className="font-mono tabular-nums">{coreFiles.length}</span>
            </div>

            {CORE_GROUPS.map((group) => {
              const groupFiles = coreFiles.filter((f) => f.category === group.key);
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
          </div>
        </aside>

        {/* Code Viewport */}
        <div className="lg:col-span-9 flex flex-col min-w-0">
          {activeFile && (
            <>
              <div className="px-4 py-3 border-b border-[#1E293B] bg-[#151E32] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-[#F8FAFC] truncate">
                      {activeFile.path}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {activeFile.scope === 'core' ? 'Core Framework' : 'Sprint Artifact'}
                    </span>
                    {activeFile.storyKeys?.length ? (
                      <span className="font-mono text-[11px] text-[#38BDF8]">
                        [{activeFile.storyKeys.join(', ')}]
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-[#94A3B8] truncate">
                    {activeFile.description}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {activeFile.tags?.length ? (
                    <span className="hidden md:inline font-mono text-[11px] text-[#94A3B8]">
                      {activeFile.tags.slice(0, 4).join(' ')}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0F172A] hover:bg-[#1B2640] border border-[#1E293B] text-xs text-[#E2E8F0] whitespace-nowrap"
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

      {/* Verified Locator Cache Readout */}
      <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F8FAFC]">
            <ShieldCheck className="w-4 h-4 text-[#22C55E]" />
            <span>Orchestrator Locator Cache ({universalRepo.locatorCache.length} verified entries)</span>
          </div>
          <span className="text-xs text-[#64748B]">
            Shared across Generator &amp; DOM/Visual Healer runs
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] bg-[#151E32] text-[#94A3B8]">
                <th className="py-2 px-4 font-medium">Page Object</th>
                <th className="py-2 px-4 font-medium">Element</th>
                <th className="py-2 px-4 font-medium">Resilient Role / Label Locator</th>
                <th className="py-2 px-4 font-medium">Visual Box Hint</th>
                <th className="py-2 px-4 font-medium text-right">Hits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {universalRepo.locatorCache.map((c) => (
                <tr key={c.id} className="hover:bg-[#11192C]">
                  <td className="py-2.5 px-4 font-mono text-[#38BDF8] whitespace-nowrap">
                    {c.pageObjectClass}
                  </td>
                  <td className="py-2.5 px-4 text-[#F1F5F9] whitespace-nowrap">{c.elementName}</td>
                  <td className="py-2.5 px-4 font-mono text-[#CBD5E1]">{c.resilientLocator}</td>
                  <td className="py-2.5 px-4 font-mono text-[#64748B] whitespace-nowrap">
                    {c.boundingBoxHint || '—'}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-[#94A3B8]">
                    {c.hitCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
