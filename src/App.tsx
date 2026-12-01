import { useCallback, useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Loader2 } from 'lucide-react';
import {
  AgentRole,
  AgentRun,
  FailureDrillMode,
  JiraStory,
  PlaywrightSnapshot,
  PreventionRule,
  RagDocument,
  SalesforceEnv,
  SalesforcePersona,
  TargetLanguage,
  WorkspaceBootstrapState,
} from './types/forcegrid';
import { FrameworkIdeView } from './components/FrameworkIdeView';
import { JiraMcpView } from './components/JiraMcpView';
import { OrchestratorView } from './components/OrchestratorView';
import { ReportsView } from './components/ReportsView';
import { SelfLearningRagView } from './components/SelfLearningRagView';
import { Sidebar, WorkspaceTab } from './components/Sidebar';
import { TopBar } from './components/TopBar';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('orchestrator');

  const [stories, setStories] = useState<JiraStory[]>([]);
  const [snapshots, setSnapshots] = useState<PlaywrightSnapshot[]>([]);
  const [ragDocs, setRagDocs] = useState<Omit<RagDocument, 'embedding'>[]>([]);
  const [preventionRules, setPreventionRules] = useState<
    Omit<PreventionRule, 'embedding'>[]
  >([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [jiraLiveConfigured, setJiraLiveConfigured] = useState(false);
  const [activeModel, setActiveModel] = useState('gemini-4-hydrogen');
  const [embeddingModel, setEmbeddingModel] = useState('gemini-embedding-2');

  // Active run configuration
  const [selectedStoryKey, setSelectedStoryKey] = useState('SFQA-101');
  const [targetRelease, setTargetRelease] = useState("Summer '26");
  const [sfEnv, setSfEnv] = useState<SalesforceEnv>('sandbox');
  const [language, setLanguage] = useState<TargetLanguage>('ts');
  const [personas, setPersonas] = useState<SalesforcePersona[]>([
    'System Admin',
    'Sales Rep',
    'Read-Only User',
  ]);
  const [useReranker, setUseReranker] = useState(true);
  const [failureDrill, setFailureDrill] = useState<FailureDrillMode>(
    'auto_lwc_strict_mode'
  );

  // Live pipeline streaming state
  const [isRunning, setIsRunning] = useState(false);
  const [activeAgent, setActiveAgent] = useState<AgentRole | null>(null);
  const [activeStepLabel, setActiveStepLabel] = useState('');
  const [currentRun, setCurrentRun] = useState<AgentRun | null>(null);
  const [selectedReportRunId, setSelectedReportRunId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('Failed to load ForceGrid workspace state.');
      const data = (await res.json()) as WorkspaceBootstrapState;
      setStories(data.stories);
      setSnapshots(data.snapshots);
      setRagDocs(data.ragDocs);
      setPreventionRules(data.preventionRules);
      setRuns(data.runs);
      setJiraLiveConfigured(data.jiraLiveConfigured);
      setActiveModel(data.activeModel);
      setEmbeddingModel(data.embeddingModel);
      if (data.stories[0]) {
        setSelectedStoryKey(data.stories[0].key);
        setTargetRelease(data.stories[0].targetRelease);
      }
      if (data.runs[0]) {
        setCurrentRun(data.runs[0]);
        setSelectedReportRunId(data.runs[0].id);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleTogglePersona = (persona: SalesforcePersona) => {
    setPersonas((prev) => {
      if (prev.includes(persona)) {
        return prev.length > 1 ? prev.filter((p) => p !== persona) : prev;
      }
      return [...prev, persona];
    });
  };

  const handleRunPipeline = async (overrideStoryKey?: string) => {
    const storyKeyToRun = overrideStoryKey || selectedStoryKey;
    const storyObj = stories.find((s) => s.key === storyKeyToRun);

    setActiveTab('orchestrator');
    setIsRunning(true);
    setErrorMessage(null);
    setActiveAgent('orchestrator');
    setActiveStepLabel('Initializing 5-Agent Orchestrator...');

    const skeletonRun: AgentRun = {
      id: `live-${Date.now()}`,
      storyKey: storyKeyToRun,
      storySummary: storyObj?.summary || '',
      targetRelease,
      sfEnv,
      language,
      personas,
      useReranker,
      failureDrill,
      modelUsed: activeModel,
      status: 'running',
      startedAt: new Date().toISOString(),
      orchestratorLog: [],
      recalledPreventionRules: [],
      ragCitations: [],
      mcpTrace: [],
      generatedFiles: [],
      healingAttempts: [],
      learnedRules: [],
    };
    setCurrentRun(skeletonRun);

    try {
      const response = await fetch('/api/pipeline/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyKey: storyKeyToRun,
          targetRelease,
          sfEnv,
          language,
          personas,
          useReranker,
          maxHealRetries: 3,
          failureDrill,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Pipeline server responded with HTTP ${response.status}.`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const eventMatch = frame.match(/^event:\s*(.+)$/m);
          const dataMatch = frame.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;

          const eventName = eventMatch[1].trim();
          const payload = JSON.parse(dataMatch[1]);

          if (eventName === 'stage') {
            setActiveAgent(payload.activeAgent);
            setActiveStepLabel(payload.step);
          } else if (eventName === 'log') {
            setCurrentRun((prev) =>
              prev ? { ...prev, orchestratorLog: [...prev.orchestratorLog, payload] } : prev
            );
          } else if (eventName === 'mcp') {
            setCurrentRun((prev) =>
              prev ? { ...prev, mcpTrace: [...prev.mcpTrace, payload] } : prev
            );
          } else if (eventName === 'rag') {
            setCurrentRun((prev) =>
              prev
                ? {
                    ...prev,
                    ragCitations: payload.ragCitations,
                    recalledPreventionRules: payload.recalledRules,
                  }
                : prev
            );
          } else if (eventName === 'plan') {
            setCurrentRun((prev) => (prev ? { ...prev, testPlan: payload } : prev));
          } else if (eventName === 'code') {
            setCurrentRun((prev) =>
              prev
                ? {
                    ...prev,
                    generatedFiles: payload.files,
                    lintAudit: payload.lintAudit,
                  }
                : prev
            );
          } else if (eventName === 'heal') {
            setCurrentRun((prev) =>
              prev
                ? {
                    ...prev,
                    healingAttempts: [...prev.healingAttempts, payload.attempt],
                  }
                : prev
            );
          } else if (eventName === 'learn') {
            setCurrentRun((prev) =>
              prev
                ? {
                    ...prev,
                    learnedRules: [...prev.learnedRules, payload.rule],
                    generatedFiles: payload.files || prev.generatedFiles,
                  }
                : prev
            );
            if (payload.rule) {
              setPreventionRules((prev) => [payload.rule, ...prev]);
            }
            if (payload.ragDoc) {
              setRagDocs((prev) => [payload.ragDoc, ...prev]);
            }
          } else if (eventName === 'complete') {
            const finishedRun = payload as AgentRun;
            setCurrentRun(finishedRun);
            setRuns((prev) => [finishedRun, ...prev.filter((r) => r.id !== finishedRun.id)]);
            setSelectedReportRunId(finishedRun.id);
          } else if (eventName === 'error') {
            setErrorMessage(payload.message || 'Multi-agent execution encountered an error.');
          }
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Pipeline connection failed.');
    } finally {
      setIsRunning(false);
      setActiveAgent(null);
      setActiveStepLabel('');
    }
  };

  const handleExportZip = async () => {
    const files = currentRun?.generatedFiles ?? [];
    if (!files.length) return;
    const zip = new JSZip();
    for (const file of files) {
      zip.file(file.path, file.content);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forcegrid-salesforce-playwright-${(currentRun?.storyKey || 'framework').toLowerCase()}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1120] flex items-center justify-center gap-3 text-sm text-[#94A3B8]">
        <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
        <span>Loading ForceGrid Workbench...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F1F5F9] flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        counts={{
          stories: stories.length,
          rules: preventionRules.length,
          ragDocs: ragDocs.length,
          files: currentRun?.generatedFiles.length ?? 0,
          runs: runs.length,
        }}
        jiraLiveConfigured={jiraLiveConfigured}
        activeModel={activeModel}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <TopBar
          activeTab={activeTab}
          selectedStoryKey={selectedStoryKey}
          targetRelease={targetRelease}
          language={language}
          isRunning={isRunning}
          canExportZip={(currentRun?.generatedFiles.length ?? 0) > 0}
          onRunPipeline={() => handleRunPipeline()}
          onExportZip={handleExportZip}
        />

        <main className="flex-1 overflow-y-auto bg-[#0B1120]">
          {activeTab === 'orchestrator' && (
            <OrchestratorView
              stories={stories}
              selectedStoryKey={selectedStoryKey}
              onSelectStoryKey={(key) => {
                setSelectedStoryKey(key);
                const found = stories.find((s) => s.key === key);
                if (found) setTargetRelease(found.targetRelease);
              }}
              targetRelease={targetRelease}
              onChangeTargetRelease={setTargetRelease}
              sfEnv={sfEnv}
              onChangeSfEnv={setSfEnv}
              language={language}
              onChangeLanguage={setLanguage}
              personas={personas}
              onTogglePersona={handleTogglePersona}
              useReranker={useReranker}
              onToggleReranker={() => setUseReranker((v) => !v)}
              failureDrill={failureDrill}
              onChangeFailureDrill={setFailureDrill}
              isRunning={isRunning}
              activeAgent={activeAgent}
              activeStepLabel={activeStepLabel}
              currentRun={currentRun}
              errorMessage={errorMessage}
              onRunPipeline={() => handleRunPipeline()}
              onOpenFramework={() => setActiveTab('framework')}
              onOpenReports={() => setActiveTab('reports')}
            />
          )}

          {activeTab === 'mcp' && (
            <JiraMcpView
              stories={stories}
              snapshots={snapshots}
              selectedStoryKey={selectedStoryKey}
              jiraLiveConfigured={jiraLiveConfigured}
              onSelectStoryKey={setSelectedStoryKey}
              onStoryCreated={(story) => {
                setStories((prev) => [story, ...prev.filter((s) => s.key !== story.key)]);
                setSelectedStoryKey(story.key);
              }}
              onSnapshotCreated={(snap) => setSnapshots((prev) => [snap, ...prev])}
              onRunWithStory={(key) => {
                setSelectedStoryKey(key);
                handleRunPipeline(key);
              }}
            />
          )}

          {activeTab === 'rag' && (
            <SelfLearningRagView
              ragDocs={ragDocs}
              preventionRules={preventionRules}
              embeddingModel={embeddingModel}
              onRuleToggled={(updated) =>
                setPreventionRules((prev) =>
                  prev.map((r) => (r.id === updated.id ? updated : r))
                )
              }
              onRuleLearned={(rule, doc) => {
                setPreventionRules((prev) => [rule, ...prev]);
                setRagDocs((prev) => [doc, ...prev]);
              }}
              onDocAdded={(doc) => setRagDocs((prev) => [doc, ...prev])}
              onDocDeleted={(id) =>
                setRagDocs((prev) => prev.filter((d) => d.id !== id))
              }
            />
          )}

          {activeTab === 'framework' && (
            <FrameworkIdeView
              files={currentRun?.generatedFiles ?? []}
              lintAudit={currentRun?.lintAudit}
              storyKey={selectedStoryKey}
              onExportZip={handleExportZip}
              onRunPipeline={() => handleRunPipeline()}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              runs={runs}
              selectedRunId={selectedReportRunId}
              onSelectRunId={setSelectedReportRunId}
              onRunPipeline={() => handleRunPipeline()}
            />
          )}
        </main>
      </div>
    </div>
  );
}
