import { Download, Loader2, Play } from 'lucide-react';
import { SfEnvProfile, TargetLanguage } from '../types/forcegrid';
import { WorkspaceTab } from './Sidebar';

interface TopBarProps {
  activeTab: WorkspaceTab;
  selectedStoryKey: string;
  targetRelease: string;
  envProfile: SfEnvProfile;
  language: TargetLanguage;
  automatedCount: number;
  totalStoriesCount: number;
  isRunning: boolean;
  canExportZip: boolean;
  onRunPipeline: () => void;
  onExportZip: () => void;
}

const TAB_TITLES: Record<WorkspaceTab, string> = {
  orchestrator: '7-Agent Orchestrator Pipeline',
  framework: 'Universal Repository',
  mcp: 'Jira & MCP Explorer',
  rag: 'Self-Learning & RAG',
  reports: 'Execution Reports & Trace Spans',
  walkthrough: 'Walkthrough & Setup',
};

export function TopBar({
  activeTab,
  selectedStoryKey,
  targetRelease,
  envProfile,
  language,
  automatedCount,
  totalStoriesCount,
  isRunning,
  canExportZip,
  onRunPipeline,
  onExportZip,
}: TopBarProps) {
  const showExportPrimary =
    (activeTab === 'framework' || activeTab === 'walkthrough') && canExportZip;

  return (
    <header className="h-14 shrink-0 bg-[#0B1120] border-b border-[#1E293B] px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Contextual Breadcrumb */}
      <div className="flex items-center gap-2 text-sm min-w-0">
        <span className="text-[#64748B] whitespace-nowrap shrink-0">ForceGrid</span>
        <span className="text-[#334155]" aria-hidden="true">
          /
        </span>
        <h1 className="font-display text-sm font-semibold text-[#F8FAFC] truncate whitespace-nowrap">
          {TAB_TITLES[activeTab]}
        </h1>
      </div>

      {/* Zone 2: Quiet Unboxed Run Metadata */}
      <div className="hidden lg:flex items-center gap-2.5 text-xs text-[#94A3B8] whitespace-nowrap">
        <span className="font-mono text-[#E2E8F0]">{selectedStoryKey}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono uppercase text-[#38BDF8]">{envProfile}</span>
        <span aria-hidden="true">·</span>
        <span>{targetRelease}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono">{language === 'ts' ? 'TypeScript' : 'JavaScript'}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">
          {automatedCount}/{totalStoriesCount} Automated
        </span>
      </div>

      {/* Zone 3: Single Primary Action */}
      <div className="flex items-center shrink-0">
        {showExportPrimary ? (
          <button
            type="button"
            onClick={onExportZip}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Universal Repo ZIP</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRunPipeline}
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed text-white transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Running 7-Agent Graph...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Automate Into Repo</span>
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
