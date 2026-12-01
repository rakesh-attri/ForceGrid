import { useCallback, useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Loader2 } from 'lucide-react';
import {
  AgentRole,
  AgentRun,
  FailureDrillMode,
  GeneratedFile,
  JiraStory,
  LintAudit,
  PlaywrightSnapshot,
  PreventionRule,
  RagDocument,
  SalesforcePersona,
  SfEnvProfile,
  TargetLanguage,
  TestPlan,
  UniversalRepoState,
  WorkspaceBootstrapState,
} from './types/forcegrid';
import { FrameworkIdeView } from './components/FrameworkIdeView';
import { GuidedTourDock } from './components/GuidedTourDock';
import { JiraMcpView } from './components/JiraMcpView';
import { OrchestratorView } from './components/OrchestratorView';
import { ReportsView } from './components/ReportsView';
import { SelfLearningRagView } from './components/SelfLearningRagView';
import { Sidebar, WorkspaceTab } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { PlaybackSpeed, WalkthroughView } from './components/WalkthroughView';
import { WALKTHROUGH_CHAPTERS } from './data/walkthroughData';

const EMPTY_REPO: UniversalRepoState = {
  language: 'ts',
  activeEnvProfile: 'qa',
  personas: ['System Admin', 'Sales Rep', 'Read-Only User'],
  sharedPageObjects: {},
  automatedStories: {},
  locatorCache: [],
};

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
  const [universalRepo, setUniversalRepo] = useState<UniversalRepoState>(EMPTY_REPO);
  const [universalFiles, setUniversalFiles] = useState<GeneratedFile[]>([]);
  const [universalLintAudit, setUniversalLintAudit] = useState<LintAudit | undefined>(
    undefined
  );
  const [jiraLiveConfigured, setJiraLiveConfigured] = useState(false);
  const [langfuseConfigured, setLangfuseConfigured] = useState(false);
  const [activeModel, setActiveModel] = useState('gemini-4-hydrogen');
  const [embeddingModel, setEmbeddingModel] = useState('gemini-embedding-2');

  // Active run configuration
  const [selectedStoryKey, setSelectedStoryKey] = useState('SFQA-101');
  const [queuedStoryKeys, setQueuedStoryKeys] = useState<string[]>(['SFQA-101', 'SFQA-102']);
  const [queueProgress, setQueueProgress] = useState<{
    current: number;
    total: number;
    storyKey: string;
  } | null>(null);
  const [targetRelease, setTargetRelease] = useState("Summer '26");
  const [envProfile, setEnvProfile] = useState<SfEnvProfile>('qa');
  const [language, setLanguage] = useState<TargetLanguage>('ts');
  const [personas, setPersonas] = useState<SalesforcePersona[]>([
    'System Admin',
    'Sales Rep',
    'Read-Only User',
  ]);
  const [useReranker, setUseReranker] = useState(true);
  const [pauseAfterPlan, setPauseAfterPlan] = useState(false);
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

  // Interactive playable walkthrough & live guided tour state
  const [tourChapterIndex, setTourChapterIndex] = useState(0);
  const [tourIsPlaying, setTourIsPlaying] = useState(false);
  const [isTourDockActive, setIsTourDockActive] = useState(false);
  const [tourSpeed, setTourSpeed] = useState<PlaybackSpeed>(1);
  const [tourElapsedMs, setTourElapsedMs] = useState(0);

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
      setUniversalRepo(data.universalRepo);
      setUniversalFiles(data.universalFiles);
      setUniversalLintAudit(data.universalLintAudit);
      setLanguage(data.universalRepo.language);
      setEnvProfile(data.universalRepo.activeEnvProfile);
      setPersonas(data.universalRepo.personas);
      setJiraLiveConfigured(data.jiraLiveConfigured);
      setLangfuseConfigured(data.langfuseConfigured);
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

  // Deterministic playback timer for the playable walkthrough & live guided dock
  useEffect(() => {
    if (!tourIsPlaying) return;
    const currentChapter =
      WALKTHROUGH_CHAPTERS[tourChapterIndex] ?? WALKTHROUGH_CHAPTERS[0];
    const chapterDurationMs = currentChapter.durationSec * 1000;

    if (tourElapsedMs >= chapterDurationMs) {
      if (tourChapterIndex < WALKTHROUGH_CHAPTERS.length - 1) {
        const nextIdx = tourChapterIndex + 1;
        setTourChapterIndex(nextIdx);
        setTourElapsedMs(0);
        if (isTourDockActive) {
          setActiveTab(WALKTHROUGH_CHAPTERS[nextIdx].targetTab);
        }
      } else {
        setTourIsPlaying(false);
      }
      return;
    }

    const timer = window.setTimeout(() => {
      setTourElapsedMs((prev) => Math.min(chapterDurationMs, prev + 100 * tourSpeed));
    }, 100);

    return () => window.clearTimeout(timer);
  }, [tourIsPlaying, tourChapterIndex, tourElapsedMs, tourSpeed, isTourDockActive]);

  const handleSelectTourChapter = (index: number) => {
    const bounded = Math.max(0, Math.min(WALKTHROUGH_CHAPTERS.length - 1, index));
    setTourChapterIndex(bounded);
    setTourElapsedMs(0);
    if (isTourDockActive) {
      setActiveTab(WALKTHROUGH_CHAPTERS[bounded].targetTab);
    }
  };

  const handleToggleTourPlay = () => {
    const currentChapter =
      WALKTHROUGH_CHAPTERS[tourChapterIndex] ?? WALKTHROUGH_CHAPTERS[0];
    if (
      !tourIsPlaying &&
      tourChapterIndex === WALKTHROUGH_CHAPTERS.length - 1 &&
      tourElapsedMs >= currentChapter.durationSec * 1000
    ) {
      setTourChapterIndex(0);
      setTourElapsedMs(0);
      if (isTourDockActive) {
        setActiveTab(WALKTHROUGH_CHAPTERS[0].targetTab);
      }
    }
    setTourIsPlaying((prev) => !prev);
  };

  const handleReplayTour = () => {
    setTourChapterIndex(0);
    setTourElapsedMs(0);
    setTourIsPlaying(true);
    if (isTourDockActive) {
      setActiveTab(WALKTHROUGH_CHAPTERS[0].targetTab);
    }
  };

  const handleLaunchLiveGuidedTour = () => {
    const startIndex = tourChapterIndex === 0 ? 1 : tourChapterIndex;
    setTourChapterIndex(startIndex);
    setTourElapsedMs(0);
    setIsTourDockActive(true);
    setTourIsPlaying(true);
    setActiveTab(WALKTHROUGH_CHAPTERS[startIndex].targetTab);
  };

  const handleTogglePersona = (persona: SalesforcePersona) => {
    setPersonas((prev) => {
      if (prev.includes(persona)) {
        return prev.length > 1 ? prev.filter((p) => p !== persona) : prev;
      }
      return [...prev, persona];
    });
  };

  const handleToggleQueuedStory = (key: string) => {
    setQueuedStoryKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const consumeSseStream = async (response: Response) => {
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

        if (eventName === 'init') {
          setCurrentRun((prev) =>
            prev
              ? {
                  ...prev,
                  id: payload.runId || prev.id,
                  traceId: payload.traceId || prev.traceId,
                }
              : prev
          );
        } else if (eventName === 'stage') {
          setActiveAgent(payload.activeAgent);
          setActiveStepLabel(payload.step);
        } else if (eventName === 'log') {
          setCurrentRun((prev) =>
            prev ? { ...prev, orchestratorLog: [...prev.orchestratorLog, payload] } : prev
          );
        } else if (eventName === 'span') {
          setCurrentRun((prev) =>
            prev
              ? { ...prev, traceSpans: [...(prev.traceSpans ?? []), payload] }
              : prev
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
        } else if (eventName === 'plan_review_ready') {
          setCurrentRun(payload.run);
          setRuns((prev) => [
            payload.run,
            ...prev.filter((r) => r.id !== payload.run.id),
          ]);
        } else if (eventName === 'triage') {
          setCurrentRun((prev) =>
            prev ? { ...prev, triageVerdict: payload.triageVerdict } : prev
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
        } else if (eventName === 'review') {
          setCurrentRun((prev) =>
            prev ? { ...prev, reviewerVerdict: payload } : prev
          );
        } else if (eventName === 'code') {
          setUniversalFiles(payload.files);
          setUniversalLintAudit(payload.lintAudit);
          setCurrentRun((prev) =>
            prev
              ? {
                  ...prev,
                  generatedFiles: payload.files,
                  lintAudit: payload.lintAudit,
                }
              : prev
          );
        } else if (eventName === 'learn') {
          setCurrentRun((prev) =>
            prev
              ? {
                  ...prev,
                  learnedRules: [...prev.learnedRules, payload.rule],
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
          const finishedRun = payload.run as AgentRun;
          setCurrentRun(finishedRun);
          setRuns((prev) => [finishedRun, ...prev.filter((r) => r.id !== finishedRun.id)]);
          setSelectedReportRunId(finishedRun.id);
          if (payload.universalRepo) setUniversalRepo(payload.universalRepo);
          if (payload.universalFiles) setUniversalFiles(payload.universalFiles);
          if (payload.universalLintAudit) setUniversalLintAudit(payload.universalLintAudit);
          setStories((prev) =>
            prev.map((s) =>
              s.key === finishedRun.storyKey ? { ...s, status: 'Automated' } : s
            )
          );
        } else if (eventName === 'error') {
          setErrorMessage(payload.message || 'Multi-agent execution encountered an error.');
        }
      }
    }
  };

  const runSingleStoryInternal = async (
    storyKeyToRun: string,
    allowPause: boolean
  ) => {
    const storyObj = stories.find((s) => s.key === storyKeyToRun);
    setSelectedStoryKey(storyKeyToRun);
    setErrorMessage(null);
    setActiveAgent('orchestrator');
    setActiveStepLabel(`Initializing 7-Agent State Graph for ${storyKeyToRun}...`);

    const skeletonRun: AgentRun = {
      id: `live-${Date.now()}`,
      traceId: `tr-live-${Date.now()}`,
      storyKey: storyKeyToRun,
      storySummary: storyObj?.summary || '',
      targetRelease: storyObj?.targetRelease || targetRelease,
      envProfile,
      language,
      personas,
      useReranker,
      failureDrill,
      modelUsed: activeModel,
      status: 'running',
      startedAt: new Date().toISOString(),
      orchestratorLog: [],
      traceSpans: [],
      recalledPreventionRules: [],
      ragCitations: [],
      mcpTrace: [],
      generatedFiles: [],
      healingAttempts: [],
      learnedRules: [],
    };
    setCurrentRun(skeletonRun);

    const response = await fetch('/api/pipeline/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storyKey: storyKeyToRun,
        targetRelease: storyObj?.targetRelease || targetRelease,
        envProfile,
        language,
        personas,
        useReranker,
        maxHealRetries: 3,
        failureDrill,
        pauseAfterPlan: allowPause,
      }),
    });

    await consumeSseStream(response);
  };

  const handleRunPipeline = async (overrideStoryKey?: string) => {
    const storyKeyToRun = overrideStoryKey || selectedStoryKey;
    setActiveTab('orchestrator');
    setIsRunning(true);
    try {
      await runSingleStoryInternal(storyKeyToRun, pauseAfterPlan);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Pipeline connection failed.');
    } finally {
      setIsRunning(false);
      setActiveAgent(null);
      setActiveStepLabel('');
    }
  };

  const handleRunSprintQueue = async () => {
    if (queuedStoryKeys.length === 0) return;
    setActiveTab('orchestrator');
    setIsRunning(true);
    try {
      for (let i = 0; i < queuedStoryKeys.length; i++) {
        const key = queuedStoryKeys[i];
        setQueueProgress({ current: i + 1, total: queuedStoryKeys.length, storyKey: key });
        await runSingleStoryInternal(key, false);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sprint queue execution failed.');
    } finally {
      setQueueProgress(null);
      setIsRunning(false);
      setActiveAgent(null);
      setActiveStepLabel('');
    }
  };

  const handleResumeFromPlan = async (checkpointId: string, editedPlan: TestPlan) => {
    setIsRunning(true);
    setErrorMessage(null);
    setActiveAgent('generator');
    setActiveStepLabel('Resuming from approved QA plan into Generator & POM Merge...');
    try {
      const response = await fetch('/api/pipeline/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkpointId, editedPlan }),
      });
      await consumeSseStream(response);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to resume from plan.');
    } finally {
      setIsRunning(false);
      setActiveAgent(null);
      setActiveStepLabel('');
    }
  };

  const handleUpdateRepoSettings = async (settings: {
    language?: TargetLanguage;
    activeEnvProfile?: SfEnvProfile;
  }) => {
    if (settings.language) setLanguage(settings.language);
    if (settings.activeEnvProfile) setEnvProfile(settings.activeEnvProfile);
    const res = await fetch('/api/repo/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    const data = await res.json();
    if (res.ok) {
      setUniversalRepo(data.universalRepo);
      setUniversalFiles(data.universalFiles);
      setUniversalLintAudit(data.universalLintAudit);
    }
  };

  const handleRemoveStoryFromRepo = async (storyKey: string) => {
    const res = await fetch(`/api/repo/stories/${encodeURIComponent(storyKey)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (res.ok) {
      setUniversalRepo(data.universalRepo);
      setUniversalFiles(data.universalFiles);
      setUniversalLintAudit(data.universalLintAudit);
      if (data.stories) setStories(data.stories);
    }
  };

  const handleExportZip = async () => {
    if (!universalFiles.length) return;
    const zip = new JSZip();
    for (const file of universalFiles) {
      zip.file(file.path, file.content);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `forcegrid-universal-salesforce-playwright-${universalRepo.activeEnvProfile}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const automatedStoryKeys = Object.keys(universalRepo.automatedStories);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1120] flex items-center justify-center gap-3 text-sm text-[#94A3B8]">
        <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
        <span>Loading ForceGrid Universal Workbench...</span>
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
          automatedStories: automatedStoryKeys.length,
          rules: preventionRules.length,
          ragDocs: ragDocs.length,
          files: universalFiles.length,
          runs: runs.length,
        }}
        envProfile={envProfile}
        jiraLiveConfigured={jiraLiveConfigured}
        langfuseConfigured={langfuseConfigured}
        activeModel={activeModel}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <TopBar
          activeTab={activeTab}
          selectedStoryKey={selectedStoryKey}
          targetRelease={targetRelease}
          envProfile={envProfile}
          language={language}
          automatedCount={automatedStoryKeys.length}
          totalStoriesCount={stories.length}
          isRunning={isRunning}
          canExportZip={universalFiles.length > 0}
          onRunPipeline={() => handleRunPipeline()}
          onExportZip={handleExportZip}
        />

        <main className={`flex-1 overflow-y-auto bg-[#0B1120] ${isTourDockActive ? 'pb-24' : ''}`}>
          {activeTab === 'orchestrator' && (
            <OrchestratorView
              stories={stories}
              automatedStoryKeys={automatedStoryKeys}
              selectedStoryKey={selectedStoryKey}
              onSelectStoryKey={(key) => {
                setSelectedStoryKey(key);
                const found = stories.find((s) => s.key === key);
                if (found) setTargetRelease(found.targetRelease);
              }}
              queuedStoryKeys={queuedStoryKeys}
              onToggleQueuedStory={handleToggleQueuedStory}
              queueProgress={queueProgress}
              targetRelease={targetRelease}
              onChangeTargetRelease={setTargetRelease}
              envProfile={envProfile}
              onChangeEnvProfile={(env) => handleUpdateRepoSettings({ activeEnvProfile: env })}
              language={language}
              onChangeLanguage={(lang) => handleUpdateRepoSettings({ language: lang })}
              personas={personas}
              onTogglePersona={handleTogglePersona}
              useReranker={useReranker}
              onToggleReranker={() => setUseReranker((v) => !v)}
              pauseAfterPlan={pauseAfterPlan}
              onTogglePauseAfterPlan={() => setPauseAfterPlan((v) => !v)}
              failureDrill={failureDrill}
              onChangeFailureDrill={setFailureDrill}
              isRunning={isRunning}
              activeAgent={activeAgent}
              activeStepLabel={activeStepLabel}
              currentRun={currentRun}
              errorMessage={errorMessage}
              onRunPipeline={() => handleRunPipeline()}
              onRunSprintQueue={handleRunSprintQueue}
              onResumeFromPlan={handleResumeFromPlan}
              onOpenFramework={() => setActiveTab('framework')}
              onOpenReports={() => setActiveTab('reports')}
            />
          )}

          {activeTab === 'framework' && (
            <FrameworkIdeView
              universalRepo={universalRepo}
              files={universalFiles}
              lintAudit={universalLintAudit}
              onExportZip={handleExportZip}
              onRunPipeline={() => handleRunPipeline()}
              onUpdateRepoSettings={handleUpdateRepoSettings}
              onRemoveStory={handleRemoveStoryFromRepo}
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
              onRuleToggled={(updated) => {
                setPreventionRules((prev) =>
                  prev.map((r) => (r.id === updated.id ? updated : r))
                );
                void loadBootstrap();
              }}
              onRuleLearned={(rule, doc) => {
                setPreventionRules((prev) => [rule, ...prev]);
                setRagDocs((prev) => [doc, ...prev]);
                void loadBootstrap();
              }}
              onDocAdded={(doc) => setRagDocs((prev) => [doc, ...prev])}
              onDocDeleted={(id) =>
                setRagDocs((prev) => prev.filter((d) => d.id !== id))
              }
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              runs={runs}
              selectedRunId={selectedReportRunId}
              langfuseConfigured={langfuseConfigured}
              onSelectRunId={setSelectedReportRunId}
              onRunPipeline={() => handleRunPipeline()}
            />
          )}

          {activeTab === 'walkthrough' && (
            <WalkthroughView
              activeEnvProfile={envProfile}
              automatedStoriesCount={automatedStoryKeys.length}
              totalFilesCount={universalFiles.length}
              jiraLiveConfigured={jiraLiveConfigured}
              langfuseConfigured={langfuseConfigured}
              chapterIndex={tourChapterIndex}
              isPlaying={tourIsPlaying}
              isTourDockActive={isTourDockActive}
              playbackSpeed={tourSpeed}
              chapterElapsedMs={tourElapsedMs}
              onSelectChapter={handleSelectTourChapter}
              onTogglePlay={handleToggleTourPlay}
              onPrevChapter={() => handleSelectTourChapter(tourChapterIndex - 1)}
              onNextChapter={() => handleSelectTourChapter(tourChapterIndex + 1)}
              onReplay={handleReplayTour}
              onChangeSpeed={setTourSpeed}
              onLaunchLiveGuidedTour={handleLaunchLiveGuidedTour}
              onNavigateTab={setActiveTab}
              onExportZip={handleExportZip}
            />
          )}
        </main>
      </div>

      {isTourDockActive && (
        <GuidedTourDock
          chapterIndex={tourChapterIndex}
          isPlaying={tourIsPlaying}
          playbackSpeed={tourSpeed}
          chapterElapsedMs={tourElapsedMs}
          onTogglePlay={handleToggleTourPlay}
          onPrevChapter={() => handleSelectTourChapter(tourChapterIndex - 1)}
          onNextChapter={() => handleSelectTourChapter(tourChapterIndex + 1)}
          onChangeSpeed={setTourSpeed}
          onOpenFullWalkthrough={() => {
            setIsTourDockActive(false);
            setActiveTab('walkthrough');
          }}
          onClose={() => {
            setIsTourDockActive(false);
            setTourIsPlaying(false);
          }}
        />
      )}
    </div>
  );
}
