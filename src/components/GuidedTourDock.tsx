import {
  Compass,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { WALKTHROUGH_CHAPTERS } from '../data/walkthroughData';
import { PlaybackSpeed } from './WalkthroughView';

interface GuidedTourDockProps {
  chapterIndex: number;
  isPlaying: boolean;
  playbackSpeed: PlaybackSpeed;
  chapterElapsedMs: number;
  onTogglePlay: () => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onOpenFullWalkthrough: () => void;
  onClose: () => void;
}

export function GuidedTourDock({
  chapterIndex,
  isPlaying,
  playbackSpeed,
  chapterElapsedMs,
  onTogglePlay,
  onPrevChapter,
  onNextChapter,
  onChangeSpeed,
  onOpenFullWalkthrough,
  onClose,
}: GuidedTourDockProps) {
  const chapter = WALKTHROUGH_CHAPTERS[chapterIndex] ?? WALKTHROUGH_CHAPTERS[0];
  const progressRatio = Math.min(
    1,
    Math.max(0, chapterElapsedMs / (chapter.durationSec * 1000))
  );

  return (
    <div
      role="region"
      aria-label="Live Guided Walkthrough Controls"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,920px)] bg-[#0F172A]/95 backdrop-blur border border-[#1E293B] rounded-lg shadow-2xl overflow-hidden"
    >
      {/* Slim Top Progress Track */}
      <div className="h-1 bg-[#1E293B] w-full overflow-hidden">
        <div
          className="h-full bg-[#38BDF8] origin-left transition-transform duration-150"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        {/* Narration */}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono tabular-nums text-[#38BDF8] whitespace-nowrap">
              {String(chapter.index).padStart(2, '0')} /{' '}
              {String(WALKTHROUGH_CHAPTERS.length).padStart(2, '0')}
            </span>
            <span className="font-medium text-[#F8FAFC] truncate">
              {chapter.shortTitle}
            </span>
            <span className="text-[#475569]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#94A3B8] whitespace-nowrap">{chapter.plane}</span>
          </div>
          <p className="text-xs text-[#CBD5E1] truncate">{chapter.dockTip}</p>
        </div>

        {/* Compact Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onPrevChapter}
            disabled={chapterIndex === 0}
            aria-label="Previous tour chapter"
            className="p-1.5 rounded text-[#94A3B8] hover:text-white hover:bg-[#151E32] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNextChapter}
            disabled={chapterIndex === WALKTHROUGH_CHAPTERS.length - 1}
            aria-label="Next tour chapter"
            className="p-1.5 rounded text-[#94A3B8] hover:text-white hover:bg-[#151E32] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              const nextSpeed: PlaybackSpeed =
                playbackSpeed === 1 ? 1.5 : playbackSpeed === 1.5 ? 2 : 1;
              onChangeSpeed(nextSpeed);
            }}
            aria-label="Cycle playback speed"
            className="px-2 py-1.5 rounded text-[11px] font-mono tabular-nums text-[#CBD5E1] bg-[#151E32] hover:bg-[#1E293B] border border-[#1E293B] transition-colors whitespace-nowrap shrink-0"
          >
            {playbackSpeed}x
          </button>

          <button
            type="button"
            onClick={onOpenFullWalkthrough}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs text-[#CBD5E1] hover:text-white bg-[#151E32] hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Full Guide</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close live guided tour"
            className="p-1.5 rounded text-[#94A3B8] hover:text-white hover:bg-[#151E32] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
