import { useState } from 'react';
import {
  Brain,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  HybridSearchResult,
  PreventionRule,
  RagCategory,
  RagDocument,
} from '../types/forcegrid';

interface SelfLearningRagViewProps {
  ragDocs: Omit<RagDocument, 'embedding'>[];
  preventionRules: Omit<PreventionRule, 'embedding'>[];
  embeddingModel: string;
  onRuleToggled: (rule: Omit<PreventionRule, 'embedding'>) => void;
  onRuleLearned: (
    rule: Omit<PreventionRule, 'embedding'>,
    ragDoc: Omit<RagDocument, 'embedding'>
  ) => void;
  onDocAdded: (doc: Omit<RagDocument, 'embedding'>) => void;
  onDocDeleted: (id: string) => void;
}

const CATEGORY_LABELS: Record<RagCategory | 'all', string> = {
  all: 'All Sources',
  schemas_lwc: 'Schemas & LWC',
  docs_poms: 'Docs & POMs',
  failure_memory: 'Healer Memory',
  flows_apex_rules: 'Flows, Apex & Rules',
};

export function SelfLearningRagView({
  ragDocs,
  preventionRules,
  embeddingModel,
  onRuleToggled,
  onRuleLearned,
  onDocAdded,
  onDocDeleted,
}: SelfLearningRagViewProps) {
  const [subView, setSubView] = useState<'learner' | 'rag'>('learner');

  // Teach From Past Bug form state
  const [showTeachForm, setShowTeachForm] = useState(false);
  const [bugRef, setBugRef] = useState('PROD-518');
  const [bugObject, setBugObject] = useState('Opportunity');
  const [bugRelease, setBugRelease] = useState("Summer '26");
  const [bugSummary, setBugSummary] = useState('');
  const [bugTrace, setBugTrace] = useState('');
  const [bugFix, setBugFix] = useState('');
  const [teaching, setTeaching] = useState(false);
  const [teachError, setTeachError] = useState<string | null>(null);

  // Hybrid RAG search & upload state
  const [categoryFilter, setCategoryFilter] = useState<RagCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [useReranker, setUseReranker] = useState(true);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<HybridSearchResult[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [showUpload, setShowUpload] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<RagCategory>('docs_poms');
  const [docObject, setDocObject] = useState('Account');
  const [docContent, setDocContent] = useState('');
  const [uploading, setUploading] = useState(false);

  const activeRuleCount = preventionRules.filter((r) => r.active).length;
  const totalPrevented = preventionRules.reduce((sum, r) => sum + r.timesPrevented, 0);

  const handleToggleRule = async (id: string) => {
    const res = await fetch(`/api/learner/rules/${id}/toggle`, { method: 'POST' });
    const data = await res.json();
    if (res.ok && data.rule) {
      onRuleToggled(data.rule);
    }
  };

  const handleTeachBug = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bugSummary.trim()) return;
    setTeaching(true);
    setTeachError(null);
    try {
      const res = await fetch('/api/learner/teach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceIssueRef: bugRef,
          salesforceObject: bugObject,
          releaseCaptured: bugRelease,
          issueSummary: bugSummary,
          errorTrace: bugTrace,
          fixDetails: bugFix,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTeachError(data.error || 'Failed to synthesize prevention rule.');
      } else if (data.rule && data.ragDoc) {
        onRuleLearned(data.rule, data.ragDoc);
        setShowTeachForm(false);
        setBugSummary('');
        setBugTrace('');
        setBugFix('');
      }
    } catch (err) {
      setTeachError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setTeaching(false);
    }
  };

  const handleRagSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch('/api/rag/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery,
          category: categoryFilter,
          topK: 6,
          useReranker,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || 'Hybrid RAG search failed.');
      } else {
        setSearchResults(data.results);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search request failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleFileUploadRead = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!docTitle) setDocTitle(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setDocContent(String(reader.result || '').slice(0, 45_000));
    };
    reader.readAsText(file);
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) return;
    setUploading(true);
    try {
      const res = await fetch('/api/rag/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: docTitle,
          category: docCategory,
          salesforceObject: docObject,
          content: docContent,
          sourceFile: docTitle,
        }),
      });
      const data = await res.json();
      if (res.ok && data.document) {
        onDocAdded(data.document);
        setShowUpload(false);
        setDocTitle('');
        setDocContent('');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    const res = await fetch(`/api/rag/documents/${id}`, { method: 'DELETE' });
    if (res.ok) {
      onDocDeleted(id);
    }
  };

  const visibleDocs =
    categoryFilter === 'all'
      ? ragDocs
      : ragDocs.filter((d) => d.category === categoryFilter);

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Top Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E293B] pb-4">
        <div className="inline-flex rounded-md bg-[#0F172A] border border-[#1E293B] p-1">
          <button
            type="button"
            onClick={() => setSubView('learner')}
            className={`px-3.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              subView === 'learner'
                ? 'bg-[#151E32] text-[#38BDF8]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Self-Learning Prevention Rules ({preventionRules.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('rag')}
            className={`px-3.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
              subView === 'rag'
                ? 'bg-[#151E32] text-[#38BDF8]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            3-Stage Hybrid RAG Store ({ragDocs.length})
          </button>
        </div>

        <div className="text-xs text-[#94A3B8] flex items-center gap-2.5">
          <span>
            Embeddings: <span className="font-mono text-[#E2E8F0]">{embeddingModel}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>Lexical: BM25 + RRF</span>
          <span aria-hidden="true">·</span>
          <span>Re-Ranker: Gemini Semantic Cross-Reranker</span>
        </div>
      </div>

      {/* Sub-view 1: Learner Agent Prevention Memory */}
      {subView === 'learner' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4">
              <div className="text-xs text-[#94A3B8]">Active Release Guardrails</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F8FAFC]">
                {activeRuleCount} / {preventionRules.length}
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                Automatically injected into Planner &amp; Generator
              </div>
            </div>
            <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4">
              <div className="text-xs text-[#94A3B8]">Cumulative Regressions Prevented</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#22C55E]">
                {totalPrevented}
              </div>
              <div className="mt-1 text-xs text-[#64748B]">
                Verified across Spring, Summer &amp; Winter releases
              </div>
            </div>
            <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4 flex flex-col justify-between">
              <div className="text-xs text-[#94A3B8]">Teach Learner From Production Bug</div>
              <p className="text-xs text-[#64748B] my-1">
                Paste any past Salesforce bug or release outage to auto-generate a permanent future
                test case guardrail.
              </p>
              <button
                type="button"
                onClick={() => setShowTeachForm((v) => !v)}
                className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap"
              >
                <Brain className="w-3.5 h-3.5" />
                <span>{showTeachForm ? 'Close Bug Form' : 'Teach From Past Bug'}</span>
              </button>
            </div>
          </div>

          {showTeachForm && (
            <form
              onSubmit={handleTeachBug}
              className="bg-[#0F172A] border border-[#38BDF8]/40 rounded-lg p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  Ingest Production Issue Into Self-Learning Prevention Model
                </h2>
                <span className="text-xs text-[#94A3B8]">
                  Learner Agent distills rule &amp; embeds into Hybrid RAG
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={bugRef}
                  onChange={(e) => setBugRef(e.target.value)}
                  placeholder="Bug / Incident ID (e.g. PROD-518)"
                  className="h-9 px-3 rounded bg-[#151E32] border border-[#1E293B] font-mono text-xs text-[#F1F5F9]"
                />
                <input
                  type="text"
                  value={bugObject}
                  onChange={(e) => setBugObject(e.target.value)}
                  placeholder="Salesforce Object (e.g. Opportunity, Case)"
                  required
                  className="h-9 px-3 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
                />
                <input
                  type="text"
                  value={bugRelease}
                  onChange={(e) => setBugRelease(e.target.value)}
                  placeholder="Release Captured (e.g. Summer '26)"
                  className="h-9 px-3 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
                />
              </div>

              <input
                type="text"
                value={bugSummary}
                onChange={(e) => setBugSummary(e.target.value)}
                placeholder="Describe the production bug or flaky release issue (e.g. LWC modal closed before async Apex validation toast finished rendering)"
                required
                className="w-full h-9 px-3 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <textarea
                  rows={3}
                  value={bugTrace}
                  onChange={(e) => setBugTrace(e.target.value)}
                  placeholder="Optional stack trace, Aura/LWC error, or symptom details..."
                  className="p-2.5 rounded bg-[#151E32] border border-[#1E293B] font-mono text-xs text-[#F1F5F9]"
                />
                <textarea
                  rows={3}
                  value={bugFix}
                  onChange={(e) => setBugFix(e.target.value)}
                  placeholder="Optional known resolution or locator fix pattern..."
                  className="p-2.5 rounded bg-[#151E32] border border-[#1E293B] font-mono text-xs text-[#F1F5F9]"
                />
              </div>

              {teachError && <p className="text-xs text-[#EF4444]">{teachError}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTeachForm(false)}
                  className="px-3 py-1.5 text-xs text-[#94A3B8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={teaching}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-xs font-medium text-white"
                >
                  {teaching ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Synthesizing Rule...</span>
                    </>
                  ) : (
                    <span>Synthesize &amp; Activate Guardrail</span>
                  )}
                </button>
              </div>
            </form>
          )}

          <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg divide-y divide-[#1E293B]">
            {preventionRules.map((rule) => (
              <div key={rule.id} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck
                      className={`w-4 h-4 shrink-0 ${
                        rule.active ? 'text-[#22C55E]' : 'text-[#475569]'
                      }`}
                    />
                    <span className="font-mono text-xs text-[#38BDF8]">{rule.id}</span>
                    <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                      {rule.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    <span className="font-mono tabular-nums text-[#94A3B8]">
                      Prevented {rule.timesPrevented}x
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleRule(rule.id)}
                      className={`px-2.5 py-1 rounded border text-xs transition-colors whitespace-nowrap ${
                        rule.active
                          ? 'bg-[#151E32] border-[#22C55E]/40 text-[#22C55E]'
                          : 'bg-transparent border-[#1E293B] text-[#64748B]'
                      }`}
                    >
                      {rule.active ? 'Active Guard' : 'Paused'}
                    </button>
                  </div>
                </div>

                <div className="text-xs text-[#64748B] flex flex-wrap gap-2">
                  <span>{rule.rootCauseCategory}</span>
                  <span>·</span>
                  <span>Objects: {rule.affectedObjects.join(', ')}</span>
                  <span>·</span>
                  <span>Source: {rule.sourceIssueRef}</span>
                </div>

                <p className="text-xs text-[#CBD5E1] leading-relaxed">{rule.summary}</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="bg-[#0B1120] border border-[#1E293B] rounded p-2.5 text-xs">
                    <div className="text-[11px] text-[#64748B] mb-1">
                      Preventive Test Case Auto-Injection
                    </div>
                    <div className="text-[#E2E8F0]">{rule.preventiveTestCaseTemplate}</div>
                  </div>
                  <div className="bg-[#0B1120] border border-[#1E293B] rounded p-2.5 text-xs">
                    <div className="text-[11px] text-[#64748B] mb-1">
                      Role-Based Locator Guardrail
                    </div>
                    <code className="text-[#38BDF8] font-mono break-words">
                      {rule.locatorGuardrail}
                    </code>
                  </div>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* Sub-view 2: 3-Stage Hybrid RAG Knowledge Base */}
      {subView === 'rag' && (
        <div className="space-y-6">
          <form
            onSubmit={handleRagSearch}
            className="bg-[#0F172A] border border-[#1E293B] rounded-lg p-4 space-y-3"
          >
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Test live 3-stage Hybrid RAG retrieval (e.g. 'Opportunity Amount validation rule lightning-combobox strict mode')"
                className="flex-1 min-w-[260px] h-9 px-3 rounded-md bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9] focus:outline-none focus:border-[#38BDF8]"
              />
              <button
                type="button"
                onClick={() => setUseReranker((v) => !v)}
                className={`px-3 py-2 rounded-md border text-xs whitespace-nowrap ${
                  useReranker
                    ? 'bg-[#151E32] border-[#38BDF8]/50 text-[#38BDF8]'
                    : 'bg-[#151E32] border-[#1E293B] text-[#94A3B8]'
                }`}
              >
                Gemini Re-Ranker: {useReranker ? 'On' : 'Off'}
              </button>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap"
              >
                {searching ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>Hybrid Search</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(CATEGORY_LABELS) as Array<RagCategory | 'all'>).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded text-xs transition-colors whitespace-nowrap ${
                      categoryFilter === cat
                        ? 'bg-[#151E32] text-[#38BDF8] border border-[#38BDF8]/40'
                        : 'text-[#94A3B8] hover:text-white border border-transparent'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowUpload((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#151E32] hover:bg-[#1B2640] border border-[#1E293B] text-xs text-[#F1F5F9] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Index Custom Doc</span>
              </button>
            </div>
            {searchError && <p className="text-xs text-[#EF4444]">{searchError}</p>}
          </form>

          {showUpload && (
            <form
              onSubmit={handleAddDoc}
              className="bg-[#0F172A] border border-[#38BDF8]/40 rounded-lg p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  Embed &amp; Index Salesforce Document ({embeddingModel})
                </h3>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#38BDF8] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load .md / .ts / .json File</span>
                  <input
                    type="file"
                    accept=".md,.ts,.js,.json,.txt,.xml"
                    onChange={handleFileUploadRead}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Document Title"
                  required
                  className="h-9 px-3 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
                />
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as RagCategory)}
                  className="h-9 px-3 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
                >
                  <option value="schemas_lwc">Schemas &amp; LWC Locators</option>
                  <option value="docs_poms">Custom Docs &amp; Page Objects</option>
                  <option value="failure_memory">Failure Logs &amp; Fix Memory</option>
                  <option value="flows_apex_rules">Flows, Apex &amp; Validation Rules</option>
                </select>
                <input
                  type="text"
                  value={docObject}
                  onChange={(e) => setDocObject(e.target.value)}
                  placeholder="Salesforce Object"
                  className="h-9 px-3 rounded bg-[#151E32] border border-[#1E293B] text-xs text-[#F1F5F9]"
                />
              </div>
              <textarea
                rows={5}
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Paste Salesforce Object metadata, Page Object class, Apex trigger, Flow XML, or failure log..."
                required
                className="w-full p-2.5 rounded bg-[#0B1120] border border-[#1E293B] font-mono text-xs text-[#E2E8F0]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="px-3 py-1.5 text-xs text-[#94A3B8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-4 py-1.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white"
                >
                  {uploading ? 'Embedding...' : 'Embed & Index Chunk'}
                </button>
              </div>
            </form>
          )}

          {/* Live Hybrid Search Results Table */}
          {searchResults && (
            <section className="bg-[#0F172A] border border-[#38BDF8]/30 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  3-Stage Hybrid Retrieval Results ({searchResults.length})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setSearchResults(null);
                    setSearchQuery('');
                  }}
                  className="text-xs text-[#94A3B8] hover:text-white"
                >
                  Clear Search
                </button>
              </div>
              <div className="divide-y divide-[#1E293B]">
                {searchResults.map((hit, idx) => (
                  <div key={hit.document.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-sm font-medium text-[#F8FAFC]">
                        <span className="font-mono text-[#38BDF8] mr-2">#{idx + 1}</span>
                        {hit.document.title}
                      </div>
                      <div className="font-mono text-xs tabular-nums text-[#94A3B8] flex items-center gap-3">
                        <span>Vec {hit.vectorScore.toFixed(3)}</span>
                        <span>BM25 {hit.bm25Score.toFixed(3)}</span>
                        <span>RRF {hit.rrfScore.toFixed(4)}</span>
                        {hit.rerankScore !== undefined && (
                          <span className="text-[#22C55E] font-semibold">
                            Rerank {hit.rerankScore}/100
                          </span>
                        )}
                      </div>
                    </div>
                    {hit.rerankRationale && (
                      <p className="text-xs text-[#38BDF8]">{hit.rerankRationale}</p>
                    )}
                    <pre className="text-xs font-mono text-[#94A3B8] whitespace-pre-wrap bg-[#0B1120] border border-[#1E293B] rounded p-3 max-h-36 overflow-y-auto">
                      {hit.document.content}
                    </pre>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Indexed Knowledge Corpus */}
          <section className="bg-[#0F172A] border border-[#1E293B] rounded-lg divide-y divide-[#1E293B]">
            {visibleDocs.map((doc) => (
              <div key={doc.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-[#F8FAFC]">{doc.title}</div>
                    <div className="text-xs text-[#64748B] flex flex-wrap gap-2 mt-0.5">
                      <span>{CATEGORY_LABELS[doc.category]}</span>
                      <span>·</span>
                      <span>{doc.metadata.salesforceObject || 'Global'}</span>
                      {doc.metadata.sourceFile && (
                        <>
                          <span>·</span>
                          <span className="font-mono">{doc.metadata.sourceFile}</span>
                        </>
                      )}
                      {doc.autoLearned && (
                        <>
                          <span>·</span>
                          <span className="text-[#22C55E]">Auto-Learned by Learner Agent</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(doc.id)}
                    aria-label={`Delete ${doc.title}`}
                    className="p-1.5 rounded text-[#64748B] hover:text-[#EF4444] hover:bg-[#151E32]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <pre className="text-xs font-mono text-[#94A3B8] whitespace-pre-wrap bg-[#0B1120] border border-[#1E293B] rounded p-3 max-h-40 overflow-y-auto">
                  {doc.content}
                </pre>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
