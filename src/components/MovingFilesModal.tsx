import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { FolderInput } from 'lucide-react';
import { formatBytes } from '../utils/hashAndFormat';

interface MovingFilesModalProps {
  fileNames: string[];
  totalFiles: number;
  totalBytes: number;
  destinationSummary: string;
}

const CAP_CRIMPS = Array.from({ length: 20 }, (_, i) => i * 18);

export const MovingFilesModal: React.FC<MovingFilesModalProps> = ({
  fileNames,
  totalFiles,
  totalBytes,
  destinationSummary,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setStepIdx((prev) => prev + 1);
    }, 180);
    return () => window.clearInterval(interval);
  }, []);

  const currentFile = useMemo(() => {
    if (fileNames.length === 0) return 'Preparing destination folders...';
    return fileNames[stepIdx % fileNames.length];
  }, [fileNames, stepIdx]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="moving-files-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[3px]"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 6 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-6 text-center space-y-5"
      >
        {/* Animated Coke-Bottle-Cap Orange Circle + Lit Joint Reveal */}
        <div className="flex flex-col items-center justify-center pt-1">
          <div className="relative w-28 h-28 flex items-center justify-center">
            <svg
              viewBox="0 0 100 100"
              className="w-28 h-28 overflow-visible"
              aria-label="Spinning orange bottle cap logo revealing lit joint"
            >
              <defs>
                <radialGradient id="capOrangeGrad" cx="35%" cy="30%" r="75%">
                  <stop offset="0%" stopColor="#FB923C" />
                  <stop offset="58%" stopColor="#F97316" />
                  <stop offset="100%" stopColor="#EA580C" />
                </radialGradient>
                <radialGradient id="capEmberGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="50%" stopColor="#F97316" />
                  <stop offset="100%" stopColor="#DC2626" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Step 1: Orange Circle Pops In & Spins Like a Coke Bottle Cap */}
              <motion.g
                style={{ originX: '50px', originY: '50px' }}
                initial={{ scale: 0.12, opacity: 0, rotate: -620 }}
                animate={{
                  scale: [0.12, 1.16, 0.94, 1],
                  opacity: [0, 1, 1, 1],
                  rotate: [-620, 24, -8, 0],
                }}
                transition={{
                  duration: 0.72,
                  times: [0, 0.62, 0.84, 1],
                  ease: [0.16, 1, 0.3, 1],
                }}
              >
                {/* Bottle Cap Fluted Rim Notches */}
                {CAP_CRIMPS.map((deg) => (
                  <rect
                    key={deg}
                    x="47.5"
                    y="4"
                    width="5"
                    height="9"
                    rx="2.2"
                    fill="#EA580C"
                    stroke="#C2410C"
                    strokeWidth="0.9"
                    transform={`rotate(${deg} 50 50)`}
                  />
                ))}

                {/* Main Bottle Cap Orange Face */}
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="url(#capOrangeGrad)"
                  stroke="#C2410C"
                  strokeWidth="2"
                />

                {/* Inner Bottle Cap Press Ring */}
                <circle
                  cx="50"
                  cy="50"
                  r="33.5"
                  fill="none"
                  stroke="#FED7AA"
                  strokeOpacity="0.45"
                  strokeWidth="1.4"
                  strokeDasharray="3 2.5"
                />
              </motion.g>

              {/* Step 2: The Joint Appears Inside, Lit */}
              <motion.g
                style={{ originX: '50px', originY: '50px' }}
                initial={{ opacity: 0, scale: 0.25, x: -8, y: 8 }}
                animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                transition={{
                  delay: 0.56,
                  duration: 0.34,
                  type: 'spring',
                  stiffness: 320,
                  damping: 19,
                }}
              >
                {/* Filter Crutch Tip */}
                <polygon
                  points="23,66 34,59 37.5,65 26,71"
                  fill="#E7D8B9"
                  stroke="#B49A6C"
                  strokeWidth="1"
                />
                {/* Tapered Rolled Body */}
                <polygon
                  points="34,59 68,37.5 73,46.5 37.5,65"
                  fill="#FFFBEB"
                  stroke="#FDE68A"
                  strokeWidth="1"
                />
                {/* Ash Edge */}
                <polygon
                  points="67.5,37.5 71.5,35.5 75.5,44.5 72.5,46.5"
                  fill="#475569"
                />

                {/* Lit Spark Flare when joint ignites */}
                <motion.circle
                  cx="73.5"
                  cy="40"
                  r="9"
                  stroke="#FEF08A"
                  strokeWidth="2.5"
                  fill="none"
                  initial={{ scale: 0.2, opacity: 0 }}
                  animate={{ scale: [0.3, 1.9, 2.3], opacity: [0, 1, 0] }}
                  transition={{ delay: 0.76, duration: 0.65, ease: 'easeOut' }}
                />

                {/* Pulsing Ember Cherry Glow */}
                <motion.circle
                  cx="73.5"
                  cy="40"
                  r="10.5"
                  fill="url(#capEmberGlow)"
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{
                    opacity: [0, 0.95, 0.7, 1],
                    scale: [0.5, 1.25, 0.95, 1.18],
                  }}
                  transition={{
                    delay: 0.72,
                    duration: 1.4,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                />

                {/* Lit Cherry Tip */}
                <ellipse
                  cx="73.2"
                  cy="40"
                  rx="3.4"
                  ry="4.5"
                  transform="rotate(-28 73.2 40)"
                  fill="#DC2626"
                />
                <circle cx="73.7" cy="39.6" r="2.2" fill="#FEF08A" />

                {/* Rising Smoke Wisps */}
                <motion.path
                  d="M71 31 C68 25, 75 21, 72 14"
                  stroke="#FFF7ED"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  fill="none"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: [0, 0.85, 0], y: [4, -4, -9] }}
                  transition={{
                    delay: 0.82,
                    duration: 1.6,
                    repeat: Infinity,
                    ease: 'easeOut',
                  }}
                />
                <motion.path
                  d="M77 33 C80 27, 74 22, 78 15"
                  stroke="#FFEDD5"
                  strokeWidth="2"
                  strokeLinecap="round"
                  fill="none"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: [0, 0.72, 0], y: [4, -5, -10] }}
                  transition={{
                    delay: 1.0,
                    duration: 1.8,
                    repeat: Infinity,
                    ease: 'easeOut',
                  }}
                />
              </motion.g>
            </svg>
          </div>
        </div>

        <div className="space-y-1">
          <h2
            id="moving-files-title"
            className="text-base font-bold text-slate-900 dark:text-slate-100 font-display"
          >
            Moving {totalFiles.toLocaleString()} {totalFiles === 1 ? 'File' : 'Files'}...
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sorting <span className="font-mono tabular-nums">{formatBytes(totalBytes)}</span> into{' '}
            <span className="font-mono text-[#0067C0] dark:text-[#60A5FA]">{destinationSummary}</span>
          </p>
        </div>

        {/* Transfer Progress Bar */}
        <div className="space-y-2 text-left">
          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-[#F97316] to-[#0067C0] rounded-full"
              initial={{ width: '4%' }}
              animate={{ width: '100%' }}
              transition={{ duration: 1.45, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
            <FolderInput className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
            <span className="truncate">{currentFile}</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
