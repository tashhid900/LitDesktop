import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Flame,
  Heart,
  Clock,
  Sparkles,
  FolderCheck,
  X,
} from 'lucide-react';
import { JobCelebrationStats } from '../types';
import { formatBytes } from '../utils/hashAndFormat';

interface CelebrationModalProps {
  stats: JobCelebrationStats;
  onClose: () => void;
}

const KISS_BURSTS = [
  { id: 1, x: -78, y: -44, rot: -18, delay: 0.05 },
  { id: 2, x: -34, y: -76, rot: 12, delay: 0.14 },
  { id: 3, x: 18, y: -84, rot: -10, delay: 0.22 },
  { id: 4, x: 68, y: -56, rot: 22, delay: 0.3 },
  { id: 5, x: 96, y: -18, rot: -14, delay: 0.38 },
  { id: 6, x: -92, y: -10, rot: 16, delay: 0.44 },
  { id: 7, x: 46, y: -96, rot: -8, delay: 0.52 },
];

const SMOKE_WISPS = [
  { id: 1, xOffset: -10, delay: 0, duration: 2.3 },
  { id: 2, xOffset: 8, delay: 0.55, duration: 2.6 },
  { id: 3, xOffset: -4, delay: 1.1, duration: 2.4 },
  { id: 4, xOffset: 12, delay: 1.65, duration: 2.8 },
];

export const CelebrationModal: React.FC<CelebrationModalProps> = ({
  stats,
  onClose,
}) => {
  const [burstKey] = useState(1);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const minsSaved = stats.estimatedMinutesSaved;
  const jointMins = Math.max(4, Math.round(minsSaved * 0.65));
  const wifeMins = Math.max(2, Math.round(minsSaved * 0.35));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[3px]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-xl bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <motion.div
              initial={{ rotate: -20, scale: 0.8 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 18 }}
              className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0"
            >
              <CheckCircle2 className="w-5 h-5" />
            </motion.div>
            <div>
              <h2
                id="celebration-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100 font-display"
              >
                Job Well Done! Cleanup #{stats.jobNumber} Complete
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {stats.jobType === 'organize'
                  ? `Organized cleanly to ${stats.destinationSummary}`
                  : `SHA-256 duplicates cleared via ${stats.destinationSummary}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close celebration dialog"
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Animated Joint Lights + Kiss Pops Stage */}
          <div className="space-y-2">
            <div className="text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-200 text-center">
              Time saved to -
            </div>
            <div className="relative h-44 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-around px-6 select-none">
            {/* Left Side: Animated Joint Lighting & Smoke Curls */}
            <div className="relative flex flex-col items-center justify-center w-44 h-full">
              <div className="relative w-36 h-24 flex items-center justify-center">
                {/* Rising animated smoke wisps */}
                <div className="absolute right-4 top-0 w-10 h-16 pointer-events-none">
                  {SMOKE_WISPS.map((wisp) => (
                    <motion.div
                      key={`${burstKey}-${wisp.id}`}
                      initial={{ opacity: 0, y: 18, x: 0, scale: 0.5 }}
                      animate={{
                        opacity: [0, 0.72, 0.38, 0],
                        y: [18, -14, -36, -56],
                        x: [0, wisp.xOffset, -wisp.xOffset * 0.7, wisp.xOffset * 0.5],
                        scale: [0.5, 1, 1.35, 1.7],
                      }}
                      transition={{
                        duration: wisp.duration,
                        delay: wisp.delay,
                        repeat: Infinity,
                        ease: 'easeOut',
                      }}
                      className="absolute bottom-2 left-3 w-4 h-4 rounded-full bg-slate-300/60 blur-[2px]"
                    />
                  ))}
                </div>

                {/* Stylized Joint SVG with Animated Lit Ember Cherry */}
                <svg
                  viewBox="0 0 180 72"
                  className="w-36 h-16 overflow-visible"
                  aria-label="Animated lit joint"
                >
                  <defs>
                    <radialGradient id="emberGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FEF08A" />
                      <stop offset="45%" stopColor="#F97316" />
                      <stop offset="100%" stopColor="#DC2626" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  {/* Crutch / filter tip */}
                  <polygon
                    points="22,42 46,38 47,48 23,50"
                    fill="#D6C7A9"
                    stroke="#A8987A"
                    strokeWidth="1"
                  />
                  {/* Tapered paper body */}
                  <polygon
                    points="46,38 136,24 139,38 47,48"
                    fill="#F8FAFC"
                    stroke="#CBD5E1"
                    strokeWidth="1.2"
                  />
                  {/* Paper twist & ash edge */}
                  <polygon
                    points="135,24 146,23 148,37 138,38"
                    fill="#475569"
                  />

                  {/* Glowing Aura */}
                  <motion.circle
                    key={`glow-${burstKey}`}
                    cx="147"
                    cy="30"
                    r="18"
                    fill="url(#emberGlow)"
                    animate={{
                      scale: [0.85, 1.35, 1.0, 1.28, 0.9],
                      opacity: [0.55, 1, 0.7, 0.95, 0.6],
                    }}
                    transition={{
                      duration: 1.9,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />

                  {/* Lit Cherry Tip */}
                  <motion.ellipse
                    cx="146"
                    cy="30"
                    rx="5.5"
                    ry="7"
                    fill="#F97316"
                    animate={{
                      fill: ['#F97316', '#FDE047', '#EF4444', '#F97316'],
                      scale: [0.95, 1.14, 0.98, 1.08],
                    }}
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />

                  {/* Spark flare on light */}
                  <motion.circle
                    key={`spark-${burstKey}`}
                    cx="149"
                    cy="29"
                    r="10"
                    stroke="#FDE047"
                    strokeWidth="2"
                    fill="none"
                    initial={{ scale: 0.3, opacity: 1 }}
                    animate={{ scale: 2.2, opacity: 0 }}
                    transition={{ duration: 0.75, ease: 'easeOut' }}
                  />
                </svg>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                <span>light a joint and chill (~{jointMins} min)</span>
              </div>
            </div>

            {/* Divider */}
            <div className="w-px h-24 bg-slate-800 shrink-0" />

            {/* Right Side: Animated Kiss Pops */}
            <div className="relative flex flex-col items-center justify-center w-44 h-full">
              <div className="relative w-36 h-24 flex items-center justify-center">
                {/* Central Wife Heart Pulse */}
                <motion.div
                  key={`heart-${burstKey}`}
                  initial={{ scale: 0.7 }}
                  animate={{ scale: [1, 1.18, 0.96, 1.12, 1] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="w-12 h-12 rounded-full bg-rose-500/20 border border-rose-400/40 flex items-center justify-center"
                >
                  <Heart className="w-6 h-6 text-rose-400 fill-rose-400" />
                </motion.div>

                {/* Popping animated kisses */}
                <AnimatePresence mode="popLayout">
                  {KISS_BURSTS.map((kiss) => (
                    <motion.span
                      key={`${burstKey}-${kiss.id}`}
                      initial={{ opacity: 0, scale: 0, x: 0, y: 10, rotate: 0 }}
                      animate={{
                        opacity: [0, 1, 1, 0],
                        scale: [0.3, 1.35, 1.05, 0.8],
                        x: kiss.x,
                        y: kiss.y,
                        rotate: kiss.rot,
                      }}
                      transition={{
                        duration: 1.75,
                        delay: kiss.delay,
                        repeat: Infinity,
                        repeatDelay: 0.65,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="absolute text-lg pointer-events-none select-none"
                      aria-hidden="true"
                    >
                      {kiss.id % 2 === 0 ? '💋' : '❤️'}
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-300">
                <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
                <span>kiss your girl (~{wifeMins} min)</span>
              </div>
            </div>
            </div>
          </div>

          {/* Metrics Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <FolderCheck className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA]" />
                <span>This Declutter Run</span>
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
                {stats.filesDecluttered.toLocaleString()} {stats.filesDecluttered === 1 ? 'file' : 'files'}
              </div>
              <div className="text-xs font-mono tabular-nums text-[#0067C0] dark:text-[#60A5FA]">
                {formatBytes(stats.bytesDecluttered)} cleared
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>All-Time Progress</span>
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
                {stats.jobNumber} {stats.jobNumber === 1 ? 'job' : 'jobs'} done
              </div>
              <div className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {stats.lifetimeFiles.toLocaleString()} files · {formatBytes(stats.lifetimeBytes)}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Time Saved Bonus</span>
              </div>
              <div className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
                ~{minsSaved} min saved
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                light a joint and chill · kiss your girl
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            You&apos;ve decluttered your Desktop{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {stats.jobNumber} {stats.jobNumber === 1 ? 'time' : 'times'}
            </span>
            , clearing{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {stats.filesDecluttered.toLocaleString()} {stats.filesDecluttered === 1 ? 'file' : 'files'} ({formatBytes(stats.bytesDecluttered)})
            </span>{' '}
            on this run ({formatBytes(stats.lifetimeBytes)} total)—saving roughly{' '}
            <span className="font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
              {minsSaved} minutes
            </span>{' '}
            of manual sorting so you can light a joint and chill &amp; kiss your girl!
          </p>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-center">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#0067C0] hover:bg-[#0056A3] rounded-lg transition-colors whitespace-nowrap"
          >
            <Flame className="w-3.5 h-3.5 text-amber-300" />
            <span>Spark Joint &amp; Pop Kisses</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
