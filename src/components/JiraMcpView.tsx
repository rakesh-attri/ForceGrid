import { useState } from 'react';
import {
  MousePointerClick,
  Plus,
  RefreshCw,
  Search,
  Terminal,
  Upload,
} from 'lucide-react';
import {
  JiraStory,
  McpToolTrace,
  PlaywrightSnapshot,
} from '../types/forcegrid';

interface JiraMcpViewProps {
  stories: JiraStory[];
  snapshots: PlaywrightSnapshot[];
  selectedStoryKey: string;
  jiraLiveConfigured: boolean;
  onSelectStoryKey: (key: string) => void;
  onStoryCreated: (story: JiraStory) => void;
  onSnapshotCreated: (snapshot: PlaywrightSnapshot) => void;
  onRunWithStory: (key: string) => void;
}

export function JiraMcpView({
  stories,
  snapshots,
  selectedStoryKey,
  jiraLiveConfigured,
  onSelectStoryKey,
  onStoryCreated,
  onSnapshotCreated,
  onRunWithStory,
}: JiraMcpViewProps) {
  const [jql, setJql] = useState('project = SFQA ORDER BY priority DESC');
  const [filteredStories, setFilteredStories] = useState<JiraStory[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [mcpLog, setMcpLog] = useState<McpToolTrace[]>([]);

  // New Story composer state
  const [showNewStory, setShowNewStory] = useState(false);
  const [newKey, setNewKey] = useState('SFQA-105');
  const [newSummary, setNewSummary] = useState('');
  const [newObject, setNewObject] = useState('Opportunity');
  const [newRelease, setNewRelease] = useState("Winter '27");
  const [newDescription, setNewDescription] = useState('');
  const [newAcs, setNewAcs] = useState('');
  const [savingStory, setSavingStory] = useState(false);

  // Playwright MCP Explorer state
  const [selectedSnapshotId, setSelectedSnapshotId] = useState(
    snapshots[0]?.id ?? 'snap-lead-convert'
  );
  const [lastObservation, setLastObservation] = useState<string>(
    'Click any ARIA element below or trigger browser_snapshot to inspect live Playwright role-based locator resolution.'
  );
  const [resolvedLocator, setResolvedLocator] = useState<string>('');
  const [showSnapModal, setShowSnapModal] = useState(false);
  const [snapName, setSnapName] = useState('');
  const [snapObj, setSnapObj] = useState('Custom_Order__c');
  const [snapUrl, setSnapUrl] = useState('/lightning/r/Custom_Order__c/view');
  const [snapYaml, setSnapYaml] = useState(
    `- main "Custom Order Record" [ref=e1]:\n  - heading "Order ORD-9921" [level=1] [ref=e2]\n  - button "Submit Order" [ref=e3]\n  - combobox "Fulfillment Tier" [ref=e4]`
  );
  const [savingSnap, setSavingSnap] = useState(false);

  const visibleStories = filteredStories ?? stories;
  const activeStory =
    visibleStories.find((s) => s.key === selectedStoryKey) ?? visibleStories[0];
  const activeSnapshot =
    snapshots.find((s) => s.id === selectedSnapshotId) ?? snapshots[0];

  const handleJqlSearch = async () => {
    setSearching(true);
    try {
      const res = await fetch('/api/mcp/jira/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jql }),
      });
      const data = await res.json();
      if (res.ok) {
        setFilteredStories(data.stories);
        if (data.trace) setMcpLog((prev) => [data.trace, ...prev].slice(0, 12));
      }
    } finally {
      setSearching(false);
    }
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newSummary.trim()) return;
    setSavingStory(true);
    try {
      const res = await fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: newKey,
          summary: newSummary,
          salesforceObject: newObject,
          targetRelease: newRelease,
          description: newDescription,
          acceptanceCriteria: newAcs,
          snapshotId: selectedSnapshotId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.story) {
        onStoryCreated(data.story);
        setFilteredStories(null);
        setShowNewStory(false);
        setNewSummary('');
        setNewDescription('');
        setNewAcs('');
      }
    } finally {
      setSavingStory(false);
    }
  };

  const triggerPlaywrightMcp = async (
    tool: 'browser_navigate' | 'browser_snapshot' | 'browser_click' | 'browser_type',
    ref?: string,
    value?: string
  ) => {
    const res = await fetch('/api/mcp/playwright/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        snapshotId: activeSnapshot.id,
        tool,
        ref,
        value,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setLastObservation(data.observation);
      setResolvedLocator(data.resolvedLocator || '');
      if (data.trace) setMcpLog((prev) => [data.trace, ...prev].slice(0, 12));
    }
  };

  const handleSaveSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapName.trim() || !snapYaml.trim()) return;
    setSavingSnap(true);
    try {
      const res = await fetch('/api/snapshots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screenName: snapName,
          salesforceObject: snapObj,
          url: snapUrl,
          ariaTree: snapYaml,
        }),
      });
      const data = await res.json();
      if (res.ok && data.snapshot) {
        onSnapshotCreated(data.snapshot);
        setSelectedSnapshotId(data.snapshot.id);
        setShowSnapModal(false);
        setSnapName('');
      }
    } finally {
      setSavingSnap(false);
    }
  };

  return (
    <div className="p-6 max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 6 Cols: Jira MCP Backlog & Story Explorer */}
      <section className="lg:col-span-6 bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
              Jira MCP Backlog
            </h2>
            <p className="text-xs text-[#64748B]">
              {jiraLiveConfigured
                ? 'Connected to live Atlassian Jira Cloud REST v3'
                : 'Salesforce QA Jira MCP Sandbox · searchJiraIssuesUsingJql'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewStory((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#151E32] hover:bg-[#1B2640] border border-[#1E293B] text-[#F1F5F9] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Story</span>
          </button>
        </div>

        {/* JQL Query Bar */}
        <div className="p-4 border-b border-[#1E293B] flex gap-2">
          <input
            type="text"
            value={jql}
            onChange={(e) => setJql(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleJqlSearch()}
            placeholder="Enter JQL query (e.g. project = SFQA AND labels = rbac)"
            className="flex-1 h-9 px-3 rounded-md bg-[#151E32] border border-[#1E293B] font-mono text-xs text-[#F1F5F9] focus:outline-none focus:border-[#38BDF8]"
          />
          <button
            type="button"
            onClick={handleJqlSearch}
            disabled={searching}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{searching ? 'Fetching...' : 'Query JQL'}</span>
          </button>
        </div>

        {showNewStory && (
          <form
            onSubmit={handleCreateStory}
            className="p-4 bg-[#151E32] border-b border-[#1E293B] space-y-3"
          >
            <div className="grid grid-cols-3 gap-3">
              <input
                type="text"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="Key (SFQA-105)"
                required
                className="h-9 px-3 rounded bg-[#0F172A] border border-[#1E293B] font-mono text-xs text-[#F1F5F9]"
              />
              <input
                type="text"
                value={newObject}
                onChange={(e) => setNewObject(e.target.value)}
                placeholder="Salesforce Object"
                className="h-9 px-3 rounded bg-[#0F172A] border border-[#1E293B] text-xs text-[#F1F5F9]"
              />
              <input
                type="text"
                value={newRelease}
                onChange={(e) => setNewRelease(e.target.value)}
                placeholder="Release (Winter '27)"
                className="h-9 px-3 rounded bg-[#0F172A] border border-[#1E293B] text-xs text-[#F1F5F9]"
              />
            </div>
            <input
              type="text"
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Jira Story Summary"
              required
              className="w-full h-9 px-3 rounded bg-[#0F172A] border border-[#1E293B] text-xs text-[#F1F5F9]"
            />
            <textarea
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Story Description (Flows, Validation Rules, Personas)"
              className="w-full p-2.5 rounded bg-[#0F172A] border border-[#1E293B] text-xs text-[#F1F5F9]"
            />
            <textarea
              rows={3}
              value={newAcs}
              onChange={(e) => setNewAcs(e.target.value)}
              placeholder="Acceptance Criteria (one per line)"
              className="w-full p-2.5 rounded bg-[#0F172A] border border-[#1E293B] text-xs text-[#F1F5F9]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewStory(false)}
                className="px-3 py-1.5 rounded text-xs text-[#94A3B8] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStory}
                className="px-3.5 py-1.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white"
              >
                {savingStory ? 'Saving...' : 'Add to Jira Backlog'}
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-[#1E293B]">
          {visibleStories.map((story) => {
            const isSelected = story.key === activeStory?.key;
            return (
              <div
                key={story.key}
                onClick={() => {
                  onSelectStoryKey(story.key);
                  setSelectedSnapshotId(story.snapshotId);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onSelectStoryKey(story.key);
                    setSelectedSnapshotId(story.snapshotId);
                  }
                }}
                className={`p-4 cursor-pointer transition-colors ${
                  isSelected ? 'bg-[#151E32]' : 'hover:bg-[#11192C]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono text-xs text-[#38BDF8]">{story.key}</span>
                  <span className="text-xs text-[#64748B]">
                    {story.priority} · {story.targetRelease} · {story.salesforceObject}
                  </span>
                </div>
                <div className="text-sm font-medium text-[#F8FAFC]">{story.summary}</div>
                <p className="mt-1 text-xs text-[#94A3B8] line-clamp-2">{story.description}</p>
              </div>
            );
          })}
        </div>

        {activeStory && (
          <div className="p-4 bg-[#0B1120] border-t border-[#1E293B] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xs font-semibold text-[#F8FAFC]">
                Acceptance Criteria ({activeStory.acceptanceCriteria.length})
              </h3>
              <button
                type="button"
                onClick={() => onRunWithStory(activeStory.key)}
                className="px-3 py-1.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap"
              >
                Automate {activeStory.key}
              </button>
            </div>
            <ol className="space-y-1.5 text-xs text-[#CBD5E1] list-decimal list-inside">
              {activeStory.acceptanceCriteria.map((ac, i) => (
                <li key={i} className="leading-relaxed">
                  {ac}
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* Right 6 Cols: Playwright MCP ARIA Explorer */}
      <section className="lg:col-span-6 space-y-6">
        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                Playwright MCP Explorer (@playwright/mcp)
              </h2>
              <p className="text-xs text-[#64748B]">
                Live ARIA tree inspection &amp; role-based LWC locator resolution
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => triggerPlaywrightMcp('browser_snapshot')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#151E32] hover:bg-[#1B2640] border border-[#1E293B] text-xs text-[#F1F5F9] whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>browser_snapshot</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSnapModal((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#151E32] hover:bg-[#1B2640] border border-[#1E293B] text-xs text-[#38BDF8] whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Paste ARIA YAML</span>
              </button>
            </div>
          </div>

          {showSnapModal && (
            <form
              onSubmit={handleSaveSnapshot}
              className="p-4 bg-[#151E32] border-b border-[#1E293B] space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={snapName}
                  onChange={(e) => setSnapName(e.target.value)}
                  placeholder="Lightning Screen Name"
                  required
                  className="h-9 px-3 rounded bg-[#0F172A] border border-[#1E293B] text-xs text-[#F1F5F9]"
                />
                <input
                  type="text"
                  value={snapObj}
                  onChange={(e) => setSnapObj(e.target.value)}
                  placeholder="Salesforce Object"
                  className="h-9 px-3 rounded bg-[#0F172A] border border-[#1E293B] text-xs text-[#F1F5F9]"
                />
              </div>
              <input
                type="text"
                value={snapUrl}
                onChange={(e) => setSnapUrl(e.target.value)}
                placeholder="/lightning/r/..."
                className="w-full h-9 px-3 rounded bg-[#0F172A] border border-[#1E293B] font-mono text-xs text-[#F1F5F9]"
              />
              <textarea
                rows={5}
                value={snapYaml}
                onChange={(e) => setSnapYaml(e.target.value)}
                placeholder="Paste @playwright/mcp browser_snapshot YAML output..."
                required
                className="w-full p-2.5 rounded bg-[#0B1120] border border-[#1E293B] font-mono text-xs text-[#E2E8F0]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSnapModal(false)}
                  className="px-3 py-1.5 text-xs text-[#94A3B8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSnap}
                  className="px-3.5 py-1.5 rounded bg-[#2563EB] text-xs font-medium text-white"
                >
                  {savingSnap ? 'Parsing...' : 'Parse & Save Snapshot'}
                </button>
              </div>
            </form>
          )}

          <div className="p-4 border-b border-[#1E293B] flex items-center justify-between gap-3">
            <select
              value={activeSnapshot?.id}
              onChange={(e) => setSelectedSnapshotId(e.target.value)}
              className="flex-1 h-9 px-3 rounded-md bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
            >
              {snapshots.map((snap) => (
                <option key={snap.id} value={snap.id}>
                  {snap.screenName} ({snap.url})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => triggerPlaywrightMcp('browser_navigate')}
              className="px-3 py-2 rounded-md bg-[#151E32] hover:bg-[#1B2640] border border-[#1E293B] text-xs font-mono text-[#94A3B8] hover:text-white whitespace-nowrap"
            >
              browser_navigate
            </button>
          </div>

          {activeSnapshot && (
            <div className="p-4 space-y-4">
              <div className="bg-[#0B1120] border border-[#1E293B] rounded-md p-3">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B] mb-2">
                  <span>ARIA Accessibility Tree (Playwright toMatchAriaSnapshot)</span>
                  <span>{activeSnapshot.lwcComponents.join(' · ')}</span>
                </div>
                <pre className="text-xs font-mono text-[#CBD5E1] whitespace-pre-wrap overflow-x-auto max-h-[210px]">
                  {activeSnapshot.ariaTree}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-[#94A3B8]">
                  Interactive Semantic Refs (click to invoke Playwright MCP)
                </div>
                <div className="border border-[#1E293B] rounded-md divide-y divide-[#1E293B] max-h-[220px] overflow-y-auto">
                  {activeSnapshot.locatorMappings.map((m) => (
                    <div
                      key={m.ref}
                      className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-[#151E32]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono text-[#38BDF8]">[{m.ref}]</span>
                          <span className="text-[#F1F5F9] font-medium">
                            {m.role} &ldquo;{m.name}&rdquo;
                          </span>
                          <span className="font-mono text-[11px] text-[#64748B]">
                            {m.lwcTag}
                          </span>
                        </div>
                        <code className="block text-[11px] font-mono text-[#94A3B8] truncate mt-0.5">
                          {m.playwrightLocator}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          triggerPlaywrightMcp(
                            m.role === 'textbox' ? 'browser_type' : 'browser_click',
                            m.ref,
                            m.role === 'textbox' ? 'Acme Enterprise' : undefined
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#151E32] hover:bg-[#2563EB] border border-[#1E293B] text-[11px] text-[#E2E8F0] whitespace-nowrap shrink-0"
                      >
                        <MousePointerClick className="w-3 h-3" />
                        <span>{m.role === 'textbox' ? 'Fill' : 'Click'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#151E32] border border-[#1E293B] rounded-md p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#F8FAFC]">
                  <Terminal className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>MCP Observation</span>
                </div>
                <p className="text-xs text-[#CBD5E1]">{lastObservation}</p>
                {resolvedLocator && (
                  <code className="block pt-1 text-xs font-mono text-[#22C55E]">
                    {resolvedLocator}
                  </code>
                )}
              </div>
            </div>
          )}
        </div>

        {mcpLog.length > 0 && (
          <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4 space-y-2">
            <h3 className="font-display text-xs font-semibold text-[#94A3B8]">
              Recent MCP Tool Calls ({mcpLog.length})
            </h3>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {mcpLog.map((t) => (
                <div
                  key={t.id}
                  className="text-xs font-mono flex items-center justify-between gap-2 text-[#94A3B8]"
                >
                  <span className="truncate">
                    <span className="text-[#38BDF8]">{t.server}</span>.{t.tool} — {t.resultSummary}
                  </span>
                  <span className="tabular-nums text-[#64748B] shrink-0">{t.durationMs}ms</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
