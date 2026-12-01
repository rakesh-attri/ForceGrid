import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Square,
  Terminal,
} from 'lucide-react';
import {
  ENV_PROFILE_GUIDES,
  SETUP_CHECKLIST_STEPS,
  WALKTHROUGH_CHAPTERS,
} from '../data/walkthroughData';
import { SfEnvProfile } from '../types/forcegrid';
import { WorkspaceTab } from './Sidebar';

export type PlaybackSpeed = 1 | 1.5 | 2;

interface WalkthroughViewProps {
  activeEnvProfile: SfEnvProfile;
  automatedStoriesCount: number;
  totalFilesCount: number;
  jiraLiveConfigured: boolean;
  langfuseConfigured: boolean;
  // Shared playback state (synced with GuidedTourDock)
  chapterIndex: number;
  isPlaying: boolean;
  isTourDockActive: boolean;
  playbackSpeed: PlaybackSpeed;
  chapterElapsedMs: number;
  onSelectChapter: (index: number) => void;
  onTogglePlay: () => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onReplay: () => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onLaunchLiveGuidedTour: () => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onExportZip: () => void;
}

const CHECKLIST_STORAGE_KEY = 'forcegrid_onboarding_checklist_v1';

export function WalkthroughView({
  activeEnvProfile,
  automatedStoriesCount,
  totalFilesCount,
  jiraLiveConfigured,
  langfuseConfigured,
  chapterIndex,
  isPlaying,
  isTourDockActive,
  playbackSpeed,
  chapterElapsedMs,
  onSelectChapter,
  onTogglePlay,
  onPrevChapter,
  onNextChapter,
  onReplay,
  onChangeSpeed,
  onLaunchLiveGuidedTour,
  onNavigateTab,
  onExportZip,
}: WalkthroughViewProps) {
  const [selectedEnvTab, setSelectedEnvTab] = useState<SfEnvProfile>(activeEnvProfile);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    setSelectedEnvTab(activeEnvProfile);
  }, [activeEnvProfile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CHECKLIST_STORAGE_KEY,
        JSON.stringify(completedSteps)
      );
    } catch {
      // ignore storage errors
    }
  }, [completedSteps]);

  const chapter = WALKTHROUGH_CHAPTERS[chapterIndex] ?? WALKTHROUGH_CHAPTERS[0];
  const chapterDurationMs = chapter.durationSec * 1000;
  const chapterProgressPct = Math.min(
    100,
    Math.max(0, (chapterElapsedMs / chapterDurationMs) * 100)
  );
  const remainingSec = Math.max(
    0,
    Math.ceil((chapterDurationMs - chapterElapsedMs) / 1000)
  );

  const envGuide = ENV_PROFILE_GUIDES[selectedEnvTab];

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const toggleChecklistStep = (id: string) => {
    setCompletedSteps((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleChapterAction = () => {
    if (chapter.actionType === 'export_zip') {
      onExportZip();
      return;
    }
    if (chapter.id === 'vscode-env-setup') {
      const el = document.getElementById('env-placement-guide');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    onNavigateTab(chapter.targetTab);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-6 space-y-10">
      {/* Section 1: Playable End-to-End Interactive Walkthrough */}
      <section aria-labelledby="walkthrough-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2
              id="walkthrough-heading"
              className="font-display text-xl font-semibold text-[#F8FAFC] tracking-tight"
            >
              End-to-End Interactive Walkthrough
            </h2>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Watch how ForceGrid’s Web Studio connects to your downloaded Universal Repo in
              VS Code and CI—step by step, with direct jumps into every live screen.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLaunchLiveGuidedTour}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {isTourDockActive ? 'Guided Tour Running' : 'Launch Live Guided Tour'}
              </span>
            </button>
          </div>
        </div>

        {/* Theater + Chapter Playlist Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Main Interactive Player Stage */}
          <div className="lg:col-span-8 bg-[#0F172A] border border-[#1E293B] rounded-lg flex flex-col justify-between overflow-hidden">
            <div className="p-6 space-y-5">
              {/* Quiet Unboxed Chapter Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A3B8]">
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums text-[#38BDF8]">
                    Chapter {String(chapter.index).padStart(2, '0')} /{' '}
                    {String(WALKTHROUGH_CHAPTERS.length).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{chapter.plane}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {isPlaying ? `${remainingSec}s remaining` : `${chapter.durationSec}s`}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-[#64748B]">
                  {totalFilesCount} repo files · {automatedStoriesCount} stories automated
                </span>
              </div>

              {/* Chapter Headline & Summary */}
              <div className="space-y-2">
                <h3 className="font-display text-lg font-semibold text-[#F8FAFC] leading-snug">
                  {chapter.title}
                </h3>
                <p className="text-sm text-[#CBD5E1] leading-relaxed max-w-[68ch]">
                  {chapter.summary}
                </p>
              </div>

              {/* Structured Two-Column Visual Flow Diagram for Current Chapter */}
              <div className="bg-[#0B1120] border border-[#1E293B] rounded-md p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
                  <div className="md:col-span-5 space-y-2">
                    <div className="text-xs font-medium text-[#38BDF8]">
                      {chapter.visualStage.leftLabel}
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#CBD5E1]">
                      {chapter.visualStage.leftItems.map((item) => (
                        <li key={item} className="leading-snug font-mono text-[12px]">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="md:col-span-1 flex md:flex-col items-center justify-center gap-1.5 py-2 md:py-0">
                    <ArrowRight className="w-4 h-4 text-[#38BDF8] shrink-0" />
                    <span className="text-[11px] text-[#64748B] text-center leading-tight">
                      {chapter.visualStage.arrowLabel}
                    </span>
                  </div>

                  <div className="md:col-span-5 space-y-2 md:pl-3 md:border-l md:border-[#1E293B]">
                    <div className="text-xs font-medium text-[#E2E8F0]">
                      {chapter.visualStage.rightLabel}
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#CBD5E1]">
                      {chapter.visualStage.rightItems.map((item) => (
                        <li key={item} className="leading-snug font-mono text-[12px]">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#1E293B] text-xs text-[#94A3B8]">
                  {chapter.visualStage.highlightNote}
                </div>
              </div>

              {/* Why It Matters + Key Takeaways */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#94A3B8]">Why this matters</div>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    {chapter.whyItMatters}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#94A3B8]">Key takeaways</div>
                  <ul className="space-y-1.5 text-xs text-[#CBD5E1]">
                    {chapter.keyPoints.map((pt) => (
                      <li key={pt} className="leading-relaxed">
                        — {pt}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Optional Copyable CLI Command for IDE/CI Chapters */}
              {chapter.cliSnippet && (
                <div className="bg-[#0B1120] border border-[#1E293B] rounded-md p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#94A3B8] flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>{chapter.cliSnippet.label}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          `chapter-cli-${chapter.id}`,
                          chapter.cliSnippet!.command
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs text-[#CBD5E1] hover:text-white bg-[#151E32] hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
                    >
                      {copiedId === `chapter-cli-${chapter.id}` ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                          <span className="text-[#16A34A]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy command</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="font-mono text-xs text-[#E2E8F0] overflow-x-auto leading-relaxed">
                    <code>{chapter.cliSnippet.command}</code>
                  </pre>
                </div>
              )}
            </div>

            {/* Playback Transport Bar */}
            <div className="border-t border-[#1E293B] bg-[#0B1120] px-6 py-4 space-y-3">
              {/* Segmented Chapter Scrubber */}
              <div
                className="grid grid-cols-6 gap-1.5"
                role="tablist"
                aria-label="Walkthrough chapters"
              >
                {WALKTHROUGH_CHAPTERS.map((item, idx) => {
                  const isPast = idx < chapterIndex;
                  const isCurrent = idx === chapterIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectChapter(idx)}
                      aria-label={`Jump to chapter ${item.index}: ${item.shortTitle}`}
                      className="h-1.5 rounded-full bg-[#1E293B] overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                    >
                      <div
                        className="h-full bg-[#38BDF8] transition-transform duration-150 origin-left"
                        style={{
                          transform: `scaleX(${
                            isPast ? 1 : isCurrent ? chapterProgressPct / 100 : 0
                          })`,
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Transport Controls */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium bg-[#151E32] hover:bg-[#1E293B] text-[#F8FAFC] border border-[#1E293B] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5 text-[#38BDF8]" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 text-[#38BDF8]" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onPrevChapter}
                    disabled={chapterIndex === 0}
                    aria-label="Previous chapter"
                    className="p-2 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#151E32] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onNextChapter}
                    disabled={chapterIndex === WALKTHROUGH_CHAPTERS.length - 1}
                    aria-label="Next chapter"
                    className="p-2 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#151E32] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onReplay}
                    aria-label="Replay walkthrough from chapter 1"
                    className="p-2 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#151E32] transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  {/* Speed Segmented Control */}
                  <div className="flex items-center gap-0.5 p-0.5 ml-1 bg-[#151E32] rounded-md border border-[#1E293B]">
                    {([1, 1.5, 2] as PlaybackSpeed[]).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onChangeSpeed(spd)}
                        className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                          playbackSpeed === spd
                            ? 'bg-[#2563EB] text-white'
                            : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chapter Action Bridge */}
                <button
                  type="button"
                  onClick={handleChapterAction}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium text-[#38BDF8] hover:text-white bg-[#151E32] hover:bg-[#1E293B] border border-[#1E293B] transition-colors whitespace-nowrap shrink-0"
                >
                  {chapter.actionType === 'export_zip' ? (
                    <Download className="w-3.5 h-3.5" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5" />
                  )}
                  <span>{chapter.actionLabel}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Chapter Playlist */}
          <div className="lg:col-span-4 bg-[#0F172A] border border-[#1E293B] rounded-lg flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E293B] flex items-center justify-between">
              <span className="text-xs font-medium text-[#E2E8F0]">
                Walkthrough Chapters
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                6 steps · ~71s
              </span>
            </div>
            <div className="divide-y divide-[#1E293B] flex-1">
              {WALKTHROUGH_CHAPTERS.map((item, idx) => {
                const isActive = idx === chapterIndex;
                const isPast = idx < chapterIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectChapter(idx)}
                    className={`w-full text-left px-5 py-3.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#38BDF8] ${
                      isActive ? 'bg-[#151E32]' : 'hover:bg-[#11192C]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={`font-mono tabular-nums ${
                              isActive
                                ? 'text-[#38BDF8] font-medium'
                                : isPast
                                  ? 'text-[#16A34A]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            {String(item.index).padStart(2, '0')}.
                          </span>
                          <span
                            className={`font-medium truncate ${
                              isActive ? 'text-[#F8FAFC]' : 'text-[#CBD5E1]'
                            }`}
                          >
                            {item.shortTitle}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#64748B] pl-6">
                          {item.plane} · {item.durationSec}s
                        </div>
                      </div>
                      {isPast && (
                        <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Recommended Execution Strategy (Web Studio vs Local VS Code vs CI) */}
      <section aria-labelledby="execution-model-heading" className="space-y-4">
        <div className="space-y-1">
          <h2
            id="execution-model-heading"
            className="font-display text-lg font-semibold text-[#F8FAFC]"
          >
            Recommended Workflow: Web Studio vs. Local VS Code vs. CI Pipeline
          </h2>
          <p className="text-sm text-[#94A3B8] max-w-3xl leading-relaxed">
            Do not try to run live corporate Salesforce tests directly from a hosted web UI.
            Use each stage for what it does best so your org credentials stay private and
            your builds remain fast and deterministic.
          </p>
        </div>

        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#1E293B] text-xs text-[#94A3B8]">
                <th className="py-3.5 px-5 font-medium">Stage</th>
                <th className="py-3.5 px-5 font-medium">Where You Work</th>
                <th className="py-3.5 px-5 font-medium">What Happens Here</th>
                <th className="py-3.5 px-5 font-medium">Why This Stage Matters</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B] text-xs text-[#CBD5E1]">
              <tr>
                <td className="py-4 px-5 font-medium text-[#38BDF8] whitespace-nowrap">
                  01. Author & Heal
                </td>
                <td className="py-4 px-5 whitespace-nowrap text-[#F8FAFC]">
                  ForceGrid Web Studio
                </td>
                <td className="py-4 px-5 leading-relaxed">
                  Pull Jira stories, run the 7-Agent pipeline, auto-merge methods into shared
                  Page Objects, inspect DOM/Visual Healer diffs, and export the Universal
                  Repo ZIP.
                </td>
                <td className="py-4 px-5 leading-relaxed text-[#94A3B8]">
                  Eliminates boilerplate POM authoring and prevents broken locators before
                  code reaches your IDE.
                </td>
              </tr>
              <tr>
                <td className="py-4 px-5 font-medium text-[#F8FAFC] whitespace-nowrap">
                  02. Validate Locally
                </td>
                <td className="py-4 px-5 whitespace-nowrap text-[#F8FAFC]">
                  VS Code (Unzipped Repo)
                </td>
                <td className="py-4 px-5 leading-relaxed">
                  Unzip once, place <span className="font-mono text-[#E2E8F0]">.env.dev</span>{' '}
                  / <span className="font-mono text-[#E2E8F0]">.env.qa</span> locally, and
                  run <span className="font-mono text-[#E2E8F0]">npm run test:qa</span> in
                  real Chromium against your Salesforce sandbox.
                </td>
                <td className="py-4 px-5 leading-relaxed text-[#94A3B8]">
                  Uses your corporate VPN and private ECA JWT key safely; gives instant
                  Playwright Trace Viewer debugging.
                </td>
              </tr>
              <tr>
                <td className="py-4 px-5 font-medium text-[#16A34A] whitespace-nowrap">
                  03. Automate in CI
                </td>
                <td className="py-4 px-5 whitespace-nowrap text-[#F8FAFC]">
                  GitHub Actions / Jenkins
                </td>
                <td className="py-4 px-5 leading-relaxed">
                  Commit the repo to Git, store Salesforce credentials in CI Secrets, and run{' '}
                  <span className="font-mono text-[#E2E8F0]">@smoke</span> on Pull Requests
                  and <span className="font-mono text-[#E2E8F0]">@regression</span> nightly.
                </td>
                <td className="py-4 px-5 leading-relaxed text-[#94A3B8]">
                  Enforces automated release gates across Dev, QA, and UAT with zero manual
                  triggers.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Where .env Details Go (Dev / QA / UAT Profile Switcher) */}
      <section
        id="env-placement-guide"
        aria-labelledby="env-guide-heading"
        className="space-y-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="env-guide-heading"
              className="font-display text-lg font-semibold text-[#F8FAFC]"
            >
              Where to Enter .env Details (Dev, QA, UAT)
            </h2>
            <p className="text-sm text-[#94A3B8] max-w-3xl leading-relaxed">
              Salesforce credentials belong inside the unzipped repository folder in VS Code
              or your CI secret vault—never typed into a web UI and never committed to Git.
            </p>
          </div>

          {/* Interactive Environment Segmented Switcher */}
          <div
            className="flex items-center gap-1 p-1 bg-[#0F172A] border border-[#1E293B] rounded-md shrink-0"
            role="tablist"
            aria-label="Salesforce environment profile templates"
          >
            {(['dev', 'qa', 'uat'] as SfEnvProfile[]).map((profile) => (
              <button
                key={profile}
                type="button"
                role="tab"
                aria-selected={selectedEnvTab === profile}
                onClick={() => setSelectedEnvTab(profile)}
                className={`px-3 py-1.5 rounded text-xs font-mono uppercase transition-colors whitespace-nowrap shrink-0 ${
                  selectedEnvTab === profile
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                .env.{profile}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Read-Only Copyable .env.<profile> Template */}
          <div className="lg:col-span-8 bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <FolderOpen className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="font-mono text-[#F8FAFC]">
                  forcegrid-sf-tests/{envGuide.filename}
                </span>
                <span className="text-[#64748B]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#94A3B8]">Local VS Code Root</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(`env-${envGuide.profile}`, envGuide.template)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#151E32] hover:bg-[#1E293B] text-[#E2E8F0] transition-colors whitespace-nowrap shrink-0"
              >
                {copiedId === `env-${envGuide.profile}` ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span className="text-[#16A34A]">Copied {envGuide.filename}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy {envGuide.filename} Template</span>
                  </>
                )}
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                {envGuide.description}
              </p>
              <pre className="bg-[#0B1120] border border-[#1E293B] rounded-md p-4 font-mono text-xs text-[#CBD5E1] overflow-x-auto leading-relaxed">
                <code>{envGuide.template}</code>
              </pre>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#94A3B8]">
                <div className="flex items-center gap-2">
                  <span>Run command:</span>
                  <code className="font-mono text-[#38BDF8]">{envGuide.runCommand}</code>
                  <span aria-hidden="true">·</span>
                  <code className="font-mono text-[#E2E8F0]">{envGuide.smokeCommand}</code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(`run-${envGuide.profile}`, envGuide.runCommand)}
                  className="text-xs text-[#CBD5E1] hover:text-white inline-flex items-center gap-1"
                >
                  {copiedId === `run-${envGuide.profile}` ? (
                    <span className="text-[#16A34A]">Copied</span>
                  ) : (
                    <span>Copy run script</span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Two Different .env Files Clarifier */}
          <div className="lg:col-span-4 bg-[#0F172A] border border-[#1E293B] rounded-lg p-5 space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#F8FAFC]">
                <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
                <span>Two Separate .env Locations</span>
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Keep exported test-suite credentials distinct from optional Web Studio server
                integrations.
              </p>
            </div>

            <div className="space-y-4 pt-2 border-t border-[#1E293B] text-xs">
              <div className="space-y-1">
                <div className="font-medium text-[#E2E8F0]">
                  1. Exported Repo (.env.dev / .env.qa / .env.uat)
                </div>
                <p className="text-[#94A3B8] leading-relaxed">
                  Lives inside your unzipped VS Code project (and GitHub Actions Secrets).
                  Holds Salesforce ECA Client ID, sandbox URLs, persona usernames, and your
                  local <span className="font-mono text-[#CBD5E1]">./certs/</span> PEM path.
                </p>
              </div>

              <div className="space-y-1 pt-3 border-t border-[#1E293B]">
                <div className="font-medium text-[#E2E8F0]">
                  2. ForceGrid Web Studio Server Env (Optional)
                </div>
                <p className="text-[#94A3B8] leading-relaxed">
                  Configured on the server hosting this Web Studio for live Jira Cloud
                  (<span className="font-mono text-[#CBD5E1]">JIRA_URL</span>,{' '}
                  <span className="font-mono text-[#CBD5E1]">JIRA_API_TOKEN</span>) or
                  Langfuse trace export.
                </p>
                <div className="pt-1.5 text-[11px] font-mono text-[#64748B]">
                  Jira MCP: {jiraLiveConfigured ? 'Live Cloud active' : 'Built-in Sandbox'} ·
                  Telemetry: {langfuseConfigured ? 'Langfuse active' : 'Local Spans'}
                </div>
              </div>

              <div className="space-y-1 pt-3 border-t border-[#1E293B]">
                <div className="font-medium text-[#D97706]">Security Rule</div>
                <p className="text-[#94A3B8] leading-relaxed">
                  Never paste production keys or Salesforce passwords into browser forms, and
                  confirm <span className="font-mono text-[#CBD5E1]">.gitignore</span>{' '}
                  excludes <span className="font-mono text-[#CBD5E1]">.env.*</span> before
                  your first commit.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Interactive First-Time VS Code & CI CLI Checklist */}
      <section aria-labelledby="cli-checklist-heading" className="space-y-4 pb-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="cli-checklist-heading"
              className="font-display text-lg font-semibold text-[#F8FAFC]"
            >
              First-Time VS Code & CI Setup Checklist
            </h2>
            <p className="text-sm text-[#94A3B8]">
              Check off each step as you move from your first Universal Repo ZIP download to
              automated GitHub Actions runs. Progress saves automatically in your browser.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="font-mono tabular-nums text-[#38BDF8]">
              {completedSteps.length} / {SETUP_CHECKLIST_STEPS.length} steps completed
            </span>
            {completedSteps.length > 0 && (
              <button
                type="button"
                onClick={() => setCompletedSteps([])}
                className="text-[#94A3B8] hover:text-[#F8FAFC] transition-colors"
              >
                Reset checklist
              </button>
            )}
          </div>
        </div>

        <div className="bg-[#0F172A] border border-[#1E293B] rounded-lg divide-y divide-[#1E293B]">
          {SETUP_CHECKLIST_STEPS.map((step, index) => {
            const isChecked = completedSteps.includes(step.id);
            return (
              <div
                key={step.id}
                className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => toggleChecklistStep(step.id)}
                    aria-label={
                      isChecked
                        ? `Mark "${step.title}" incomplete`
                        : `Mark "${step.title}" complete`
                    }
                    className="mt-0.5 text-[#64748B] hover:text-[#38BDF8] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
                  >
                    {isChecked ? (
                      <CheckSquare className="w-4 h-4 text-[#16A34A]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono tabular-nums text-[#64748B]">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <span
                        className={`font-medium ${
                          isChecked ? 'line-through text-[#64748B]' : 'text-[#F8FAFC]'
                        }`}
                      >
                        {step.title}
                      </span>
                      <span className="text-[#475569]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#94A3B8]">{step.stage}</span>
                    </div>
                    <p className="text-xs text-[#94A3B8] leading-relaxed max-w-[72ch]">
                      {step.detail}
                    </p>
                    {step.command && (
                      <div className="pt-1.5 flex items-center gap-2 max-w-full">
                        <code className="flex-1 min-w-0 block bg-[#0B1120] border border-[#1E293B] rounded px-3 py-2 font-mono text-xs text-[#CBD5E1] overflow-x-auto whitespace-nowrap">
                          {step.command}
                        </code>
                        <button
                          type="button"
                          onClick={() => handleCopy(`step-${step.id}`, step.command!)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded text-xs bg-[#151E32] hover:bg-[#1E293B] text-[#E2E8F0] transition-colors whitespace-nowrap shrink-0"
                        >
                          {copiedId === `step-${step.id}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                              <span className="text-[#16A34A]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {step.id === 'export-zip' && (
                  <button
                    type="button"
                    onClick={onExportZip}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0 self-start"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Universal Repo ZIP</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
