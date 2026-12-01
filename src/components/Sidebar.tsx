import {
  BookOpen,
  Compass,
  FileBarChart2,
  FolderGit2,
  GitBranch,
  TerminalSquare,
} from 'lucide-react';
import { SfEnvProfile } from '../types/forcegrid';

export type WorkspaceTab =
  | 'orchestrator'
  | 'mcp'
  | 'rag'
  | 'framework'
  | 'reports'
  | 'walkthrough';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  counts: {
    stories: number;
    automatedStories: number;
    rules: number;
    ragDocs: number;
    files: number;
    runs: number;
  };
  envProfile: SfEnvProfile;
  jiraLiveConfigured: boolean;
  langfuseConfigured: boolean;
  activeModel: string;
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof GitBranch;
}> = [
  { id: 'orchestrator', label: '7-Agent Pipeline', icon: GitBranch },
  { id: 'framework', label: 'Universal Repository', icon: FolderGit2 },
  { id: 'mcp', label: 'Jira & MCP Explorer', icon: TerminalSquare },
  { id: 'rag', label: 'Self-Learning & RAG', icon: BookOpen },
  { id: 'reports', label: 'Reports & Traces', icon: FileBarChart2 },
  { id: 'walkthrough', label: 'Walkthrough & Setup', icon: Compass },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  counts,
  envProfile,
  jiraLiveConfigured,
  langfuseConfigured,
  activeModel,
}: SidebarProps) {
  const getCount = (id: WorkspaceTab) => {
    switch (id) {
      case 'orchestrator':
        return counts.runs > 0 ? `${counts.runs}` : '';
      case 'framework':
        return `${counts.files}`;
      case 'mcp':
        return `${counts.automatedStories}/${counts.stories}`;
      case 'rag':
        return `${counts.rules + counts.ragDocs}`;
      case 'reports':
        return `${counts.runs}`;
      case 'walkthrough':
        return '';
    }
  };

  return (
    <aside className="w-[248px] shrink-0 bg-[#0B1120] border-r border-[#1E293B] flex flex-col justify-between select-none">
      <div>
        <div className="h-14 px-5 flex items-center justify-between border-b border-[#1E293B]">
          <button
            type="button"
            onClick={() => onSelectTab('orchestrator')}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
          >
            <span className="font-display text-base font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap">
              ForceGrid
            </span>
          </button>
          <span className="font-mono text-[11px] uppercase text-[#38BDF8]">
            {envProfile}
          </span>
        </div>

        <nav className="p-3 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const countText = getCount(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                  isActive
                    ? 'bg-[#151E32] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#11192C]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#38BDF8]' : 'text-[#64748B]'
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {countText && (
                  <span className="font-mono text-[11px] tabular-nums text-[#64748B] shrink-0">
                    {countText}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-[#1E293B] space-y-2 text-[12px] text-[#64748B]">
        <div className="flex items-center justify-between">
          <span>Model</span>
          <span className="font-mono text-[#94A3B8] truncate max-w-[138px]">
            {activeModel}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Jira MCP</span>
          <span className="text-[#94A3B8]">
            {jiraLiveConfigured ? 'Live Cloud' : 'Sandbox'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Telemetry</span>
          <span className="text-[#94A3B8]">
            {langfuseConfigured ? 'Langfuse' : 'Local Spans'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Auth Mode</span>
          <span className="font-mono text-[#94A3B8]">ECA JWT</span>
        </div>
      </div>
    </aside>
  );
}
