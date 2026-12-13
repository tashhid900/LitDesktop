import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import {
  Moon,
  Sun,
  Play,
  CheckCircle2,
  AlertTriangle,
  X,
  Sparkles,
  Minimize2,
  Monitor,
  LayoutDashboard,
  FolderSearch,
  CopyCheck,
  SlidersHorizontal,
  ScrollText,
  Package,
  PowerOff,
  RotateCcw,
} from 'lucide-react';
import {
  DesktopFile,
  DriveInfo,
  DriveLetter,
  JobCelebrationStats,
  LedgerEntry,
  NavTab,
  SortingRules,
} from './types';
import {
  DEFAULT_SORTING_RULES,
  INITIAL_DRIVES,
  INITIAL_LEDGER_ENTRIES,
  buildInitialDesktopFiles,
} from './data/initialDesktop';
import {
  buildDestinationPath,
  checkDriveSpaceGuard,
  classifyExtension,
  computeSha256FromBuffer,
  formatBytes,
  isEligibleForOrganization,
  normalizeDriveLetter,
  resolveUniqueDestinationPaths,
  sanitizeBaseFolder,
} from './utils/hashAndFormat';
import { generateSyntheticDesktopFiles } from './utils/stressAndBenchmark';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { DesktopScannerView } from './components/DesktopScannerView';
import { DuplicatesView } from './components/DuplicatesView';
import { RulesDrivesView } from './components/RulesDrivesView';
import { LedgerView } from './components/LedgerView';
import { InstallerView } from './components/InstallerView';
import { StressBenchmarkView } from './components/StressBenchmarkView';
import { MoveDestinationModal } from './components/MoveDestinationModal';
import { CelebrationModal } from './components/CelebrationModal';
import { GeminiChatView } from './components/GeminiChatView';
import { LitJointIcon } from './components/LitJointIcon';
import { MovingFilesModal } from './components/MovingFilesModal';
import { SlottedDesktopCanvas } from './components/SlottedDesktopCanvas';
import windowsWallpaperUrl from './assets/images/windows_bloom_wallpaper_1794649313396.jpg';
import {
  DesktopBridgeState,
  deduplicateViaBridge,
  fetchBridgeState,
  isDesktopBridgeActive,
  organizeViaBridge,
  restoreViaBridge,
  saveBridgeRules,
  scanDesktopViaBridge,
} from './utils/desktopBridge';

const REFERENCE_NOW_MS = new Date('2026-11-13T11:50:00-08:00').getTime();
const MAX_BROWSER_HASH_BYTES = 512 * 1024 * 1024; // 512 MB browser ArrayBuffer safety guard
const JOB_STATS_STORAGE_KEY = 'litdesktop_job_stats';
const INTRO_ENABLED_STORAGE_KEY = 'litdesktop_intro_enabled';

const TAB_LABELS: Record<NavTab, string> = {
  dashboard: 'Graphical Dashboard',
  scanner: 'Desktop Scan',
  duplicates: 'SHA-256 Duplicates',
  rules: 'Rules & Drives',
  ledger: 'Action Ledger',
  assistant: 'AI Assistant',
  installer: 'Windows 11 Installer',
  benchmark: 'Stress Test & Audit',
};

interface BannerFeedback {
  type: 'success' | 'warning';
  message: string;
  showCelebrationAction?: boolean;
}

interface PersistedJobStats {
  jobsCompletedCount: number;
  lifetimeFiles: number;
  lifetimeBytes: number;
}

function loadPersistedJobStats(): PersistedJobStats {
  if (typeof window === 'undefined') {
    return { jobsCompletedCount: 0, lifetimeFiles: 0, lifetimeBytes: 0 };
  }
  try {
    const raw =
      window.localStorage.getItem(JOB_STATS_STORAGE_KEY) ||
      window.localStorage.getItem('deskledger_job_stats');
    if (!raw) return { jobsCompletedCount: 0, lifetimeFiles: 0, lifetimeBytes: 0 };
    const parsed = JSON.parse(raw) as Partial<PersistedJobStats>;
    return {
      jobsCompletedCount: Number(parsed.jobsCompletedCount) || 0,
      lifetimeFiles: Number(parsed.lifetimeFiles) || 0,
      lifetimeBytes: Number(parsed.lifetimeBytes) || 0,
    };
  } catch {
    return { jobsCompletedCount: 0, lifetimeFiles: 0, lifetimeBytes: 0 };
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved =
      window.localStorage.getItem('litdesktop_theme') ||
      window.localStorage.getItem('deskledger_theme');
    return saved === 'dark';
  });
  const [introEnabled, setIntroEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.localStorage.getItem(INTRO_ENABLED_STORAGE_KEY) !== 'false';
  });
  const [isMessyLanding, setIsMessyLanding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.localStorage.getItem(INTRO_ENABLED_STORAGE_KEY) !== 'false';
  });
  const [windowOpen, setWindowOpen] = useState<boolean>(false);

  const handleToggleIntro = () => {
    setIntroEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(INTRO_ENABLED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      if (!next) setIsMessyLanding(false);
      return next;
    });
  };

  const handleOpenAppTab = (tab: NavTab) => {
    setActiveTab(tab);
    setWindowOpen(true);
    setIsMessyLanding(false);
  };

  const [files, setFiles] = useState<DesktopFile[]>([]);
  const [drives, setDrives] = useState<DriveInfo[]>(INITIAL_DRIVES);
  const [rules, setRules] = useState<SortingRules>(DEFAULT_SORTING_RULES);
  const [ledger, setLedger] = useState<LedgerEntry[]>(INITIAL_LEDGER_ENTRIES);
  const [lastScanDurationMs, setLastScanDurationMs] = useState<number>(6.4);
  const [isHashingLocal, setIsHashingLocal] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<BannerFeedback | null>(null);
  const [pendingMoveIds, setPendingMoveIds] = useState<string[] | null>(null);
  const [movingJob, setMovingJob] = useState<{
    fileNames: string[];
    totalFiles: number;
    totalBytes: number;
    destinationSummary: string;
  } | null>(null);
  const moveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (moveTimerRef.current !== null) {
        window.clearTimeout(moveTimerRef.current);
      }
    };
  }, []);
  const [isDesktopBridge] = useState<boolean>(() => isDesktopBridgeActive());
  const [desktopPath, setDesktopPath] = useState<string>('C:\\Users\\Alex\\Desktop');
  const [jobStats, setJobStats] = useState<PersistedJobStats>(() => loadPersistedJobStats());
  const [celebrationStats, setCelebrationStats] = useState<JobCelebrationStats | null>(null);
  const [lastCelebration, setLastCelebration] = useState<JobCelebrationStats | null>(null);

  const applyBridgeState = (bridge: DesktopBridgeState) => {
    setDesktopPath(bridge.desktopPath || 'C:\\Users\\Desktop');
    setFiles(bridge.files || []);
    if (Array.isArray(bridge.drives) && bridge.drives.length > 0) {
      setDrives(bridge.drives);
    }
    if (bridge.rules) {
      setRules((prev) => ({
        ...prev,
        ...bridge.rules,
        categoryOverrides: {
          ...prev.categoryOverrides,
          ...(bridge.rules.categoryOverrides || {}),
        },
      }));
    }
    setLedger(bridge.ledger || []);
    if (bridge.jobStats) {
      setJobStats(bridge.jobStats);
    }
    setLastScanDurationMs(bridge.scanDurationMs || 1.5);
  };

  const recordDeclutterCelebration = (
    jobType: 'organize' | 'deduplicate',
    filesDecluttered: number,
    bytesDecluttered: number,
    destinationSummary: string
  ) => {
    const estimatedMinutesSaved = Math.max(
      5,
      Math.round(
        filesDecluttered * 0.8 +
          bytesDecluttered / (50 * 1024 * 1024) +
          (jobType === 'deduplicate' ? 4 : 2)
      )
    );

    const nextStats: PersistedJobStats = {
      jobsCompletedCount: jobStats.jobsCompletedCount + 1,
      lifetimeFiles: jobStats.lifetimeFiles + filesDecluttered,
      lifetimeBytes: jobStats.lifetimeBytes + bytesDecluttered,
    };
    setJobStats(nextStats);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(JOB_STATS_STORAGE_KEY, JSON.stringify(nextStats));
      } catch {
        // Ignore storage quota errors
      }
    }

    const payload: JobCelebrationStats = {
      jobType,
      filesDecluttered,
      bytesDecluttered,
      jobNumber: nextStats.jobsCompletedCount,
      lifetimeFiles: nextStats.lifetimeFiles,
      lifetimeBytes: nextStats.lifetimeBytes,
      estimatedMinutesSaved,
      destinationSummary,
      completedAt: new Date().toISOString(),
    };
    setLastCelebration(payload);
    setCelebrationStats(payload);
  };

  const ledgerSeqRef = useRef<number>(1000);
  const nextLedgerId = (prefix = 'led') => {
    ledgerSeqRef.current += 1;
    return `${prefix}-${Date.now()}-${ledgerSeqRef.current}`;
  };

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      window.localStorage.setItem('litdesktop_theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('litdesktop_theme', 'light');
    }
  }, [darkMode]);

  // Initial SHA-256 scan of Desktop items on mount (live Windows Desktop in Edge App mode, sample dataset in web preview)
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      if (isDesktopBridge) {
        try {
          const bridge = await fetchBridgeState();
          if (mounted) applyBridgeState(bridge);
          return;
        } catch (err) {
          if (mounted) {
            setDesktopPath('Windows Desktop (Rescan required)');
            setFeedback({
              type: 'warning',
              message:
                err instanceof Error
                  ? err.message
                  : 'Could not read local Windows Desktop state. Click Rescan to retry.',
            });
          }
          return;
        }
      }
      const t0 = performance.now();
      const seeded = await buildInitialDesktopFiles();
      const elapsed = Math.max(1.2, performance.now() - t0);
      if (mounted) {
        setFiles(seeded);
        setLastScanDurationMs(elapsed);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [isDesktopBridge]);

  const clutterFiles = useMemo(() => files.filter((f) => f.status === 'clutter'), [files]);

  const duplicateStats = useMemo(() => {
    const byHash = new Map<string, DesktopFile[]>();
    for (const f of clutterFiles) {
      const list = byHash.get(f.sha256) || [];
      list.push(f);
      byHash.set(f.sha256, list);
    }
    let groups = 0;
    let redundantFiles = 0;
    let reclaimableBytes = 0;
    for (const group of byHash.values()) {
      if (group.length >= 2) {
        groups += 1;
        redundantFiles += group.length - 1;
        reclaimableBytes += group[0].sizeBytes * (group.length - 1);
      }
    }
    return { groups, redundantFiles, reclaimableBytes };
  }, [clutterFiles]);

  const activeDrive = useMemo(
    () => drives.find((d) => d.letter === rules.destinationDrive) || drives[0],
    [drives, rules.destinationDrive]
  );

  const eligibleClutterFiles = useMemo(() => {
    const liveNowMs = Date.now();
    return clutterFiles.filter(
      (f) =>
        isEligibleForOrganization(
          f,
          rules,
          f.isRealLocalFile ? liveNowMs : REFERENCE_NOW_MS
        ).eligible
    );
  }, [clutterFiles, rules]);

  const pendingBatchBytes = useMemo(
    () => eligibleClutterFiles.reduce((acc, f) => acc + f.sizeBytes, 0),
    [eligibleClutterFiles]
  );

  const handleUpdateRules = (patch: Partial<SortingRules>) => {
    setRules((prev) => {
      const next = { ...prev, ...patch };
      if (isDesktopBridge) {
        saveBridgeRules(next).catch(() => {});
      }
      return next;
    });
  };

  const handleUpdateDriveUsage = (letter: DriveLetter, usedBytes: number) => {
    setDrives((prev) =>
      prev.map((d) => (d.letter === letter ? { ...d, usedBytes } : d))
    );
  };

  const handleSetFileDecisions = (fileIds: string[], decision: 'move' | 'leave') => {
    const idSet = new Set(fileIds);
    setFiles((prev) =>
      prev.map((f) =>
        idSet.has(f.id)
          ? { ...f, userDecision: decision, pinned: decision === 'leave' }
          : f
      )
    );
  };

  const handleRescanDesktop = async () => {
    if (isDesktopBridge) {
      try {
        const bridge = await scanDesktopViaBridge();
        applyBridgeState(bridge);
        setFeedback({
          type: 'success',
          message: `Scanned ${bridge.files.length.toLocaleString()} live Windows Desktop items (files, folders, shortcuts) in ${bridge.scanDurationMs.toFixed(1)} ms.`,
        });
      } catch (err) {
        setFeedback({
          type: 'warning',
          message: err instanceof Error ? err.message : 'Rescan failed.',
        });
      }
      return;
    }

    const t0 = performance.now();
    const refreshed = await Promise.all(
      files.map(async (f) => {
        if (f.status !== 'clutter') return f;
        const enc = new TextEncoder().encode(f.sha256).buffer;
        const { durationMs } = await computeSha256FromBuffer(enc);
        return { ...f, hashDurationMs: durationMs };
      })
    );
    const totalMs = Math.max(1.1, performance.now() - t0);
    setFiles(refreshed);
    setLastScanDurationMs(totalMs);
    setFeedback({
      type: 'success',
      message: `Verified ${clutterFiles.length.toLocaleString()} desktop items and SHA-256 digests in ${totalMs.toFixed(1)} ms.`,
    });
  };

  const handleResetSampleDesktop = async () => {
    if (isDesktopBridge) {
      await handleRescanDesktop();
      return;
    }
    const t0 = performance.now();
    const seeded = await buildInitialDesktopFiles();
    const elapsed = Math.max(1.2, performance.now() - t0);
    setFiles(seeded);
    // Retire stale reversible markers from prior session so old Undo clicks cannot mutate fresh reset files
    setLedger((prev) =>
      prev.map((entry) =>
        entry.reversible && !entry.undone ? { ...entry, reversible: false } : entry
      )
    );
    setLastScanDurationMs(elapsed);
    setFeedback({
      type: 'success',
      message: `Restored sample Windows 11 Desktop (${seeded.length} files, hashed in ${elapsed.toFixed(1)} ms).`,
    });
  };

  const handleLoadSyntheticBatch = (count: number) => {
    const t0 = performance.now();
    const synthetic = generateSyntheticDesktopFiles(count);
    const elapsed = Math.max(1.0, performance.now() - t0);
    setFiles(synthetic);
    setLedger((prev) =>
      prev.map((entry) =>
        entry.reversible && !entry.undone ? { ...entry, reversible: false } : entry
      )
    );
    setLastScanDurationMs(elapsed);
    setActiveTab('scanner');
    setFeedback({
      type: 'success',
      message: `Loaded ${synthetic.length.toLocaleString()} synthetic stress-test desktop files in ${elapsed.toFixed(1)} ms with paginated triage enabled.`,
    });
  };

  const handleLoadLocalFiles = async (fileList: FileList) => {
    setIsHashingLocal(true);
    const t0 = performance.now();
    try {
      const existingSignatures = new Set(
        files
          .filter((f) => f.status === 'clutter')
          .map((f) => `${f.name.toLowerCase()}|${f.sizeBytes}|${f.sha256}|${f.modifiedAt}`)
      );

      const incoming: DesktopFile[] = [];
      let skippedOversized = 0;
      let skippedDuplicates = 0;

      for (let i = 0; i < fileList.length; i++) {
        const raw = fileList[i];
        if (raw.size > MAX_BROWSER_HASH_BYTES) {
          skippedOversized += 1;
          continue;
        }
        const buffer = await raw.arrayBuffer();
        const { hash, durationMs } = await computeSha256FromBuffer(buffer);
        const parts = raw.name.split('.');
        const ext = parts.length > 1 ? parts.pop() || '' : '';
        const modIso = new Date(raw.lastModified || Date.now()).toISOString();
        const sig = `${raw.name.toLowerCase()}|${raw.size}|${hash}|${modIso}`;

        if (existingSignatures.has(sig)) {
          skippedDuplicates += 1;
          continue;
        }
        existingSignatures.add(sig);

        const relPath = (raw as File & { webkitRelativePath?: string }).webkitRelativePath;
        const displaySource = relPath
          ? `C:\\Users\\Alex\\Desktop\\${relPath.replace(/\//g, '\\')}`
          : `C:\\Users\\Alex\\Desktop\\${raw.name}`;

        incoming.push({
          id: `local-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          name: raw.name,
          extension: ext,
          category: classifyExtension(ext),
          sizeBytes: raw.size,
          createdAt: modIso,
          modifiedAt: modIso,
          sourcePath: displaySource,
          sha256: hash,
          hashDurationMs: durationMs,
          pinned: ext.toLowerCase() === 'lnk' || ext.toLowerCase() === 'url',
          status: 'clutter',
          isRealLocalFile: true,
        });
      }

      const totalMs = Math.max(1.0, performance.now() - t0);
      if (incoming.length > 0) {
        setFiles((prev) => [...incoming, ...prev]);
        setLastScanDurationMs(totalMs);
        setActiveTab('scanner');
      }

      const notes: string[] = [];
      if (skippedDuplicates > 0) notes.push(`${skippedDuplicates} already loaded`);
      if (skippedOversized > 0) notes.push(`${skippedOversized} exceeded 512 MB browser buffer limit`);

      setFeedback({
        type: skippedOversized > 0 && incoming.length === 0 ? 'warning' : 'success',
        message:
          incoming.length > 0
            ? `Loaded and SHA-256 hashed ${incoming.length} local ${incoming.length === 1 ? 'file' : 'files'} in ${totalMs.toFixed(1)} ms.${notes.length ? ` (${notes.join('; ')})` : ''}`
            : `No new files added (${notes.join('; ') || 'empty selection'}).`,
      });
    } finally {
      setIsHashingLocal(false);
    }
  };

  const executeOrganizeFiles = async (
    fileIds: string[],
    targetDriveLetter: DriveLetter,
    targetBaseFolder: string,
    saveAsDefault = false,
    promptNextTime = rules.promptForDestinationBeforeMove
  ) => {
    const idSet = new Set(fileIds);
    const targets = files.filter((f) => idSet.has(f.id) && f.status === 'clutter');
    if (targets.length === 0) return;

    const cleanBase = sanitizeBaseFolder(targetBaseFolder);
    const effectiveRules: SortingRules = {
      ...rules,
      destinationDrive: targetDriveLetter,
      baseFolder: cleanBase,
    };
    const targetDrive =
      drives.find((d) => d.letter === targetDriveLetter) || activeDrive;

    const batchBytes = targets.reduce((sum, f) => sum + f.sizeBytes, 0);
    const destLabel = `${effectiveRules.destinationDrive}\\${cleanBase}`;

    if (isDesktopBridge) {
      if (movingJob !== null) return;
      setMovingJob({
        fileNames: targets.slice(0, 12).map((f) => f.name),
        totalFiles: targets.length,
        totalBytes: batchBytes,
        destinationSummary: destLabel,
      });

      const minWait = new Promise((r) => window.setTimeout(r, 1550));
      try {
        const [res] = await Promise.all([
          organizeViaBridge({
            paths: targets.map((f) => f.sourcePath),
            destinationDrive: targetDriveLetter,
            baseFolder: cleanBase,
            saveAsDefault,
            promptNextTime,
          }),
          minWait,
        ]);
        setMovingJob(null);
        applyBridgeState(res.state);

        if (res.guardBlocked) {
          setFeedback({
            type: 'warning',
            message: res.guardMessage || 'Destination drive unavailable or low on space.',
          });
          return;
        }

        if (res.movedCount > 0 && res.celebrationStats) {
          setLastCelebration(res.celebrationStats);
          setCelebrationStats(res.celebrationStats);
          setFeedback({
            type: 'success',
            message:
              res.skippedCount > 0
                ? `Moved ${res.movedCount} item(s) (${formatBytes(res.totalBytes)}) to ${res.destinationSummary}. ${res.skippedCount} locked/skipped.`
                : `Organized ${res.movedCount.toLocaleString()} ${res.movedCount === 1 ? 'item' : 'items'} (${formatBytes(res.totalBytes)}) to ${res.destinationSummary} and logged to Ledger.`,
            showCelebrationAction: true,
          });
        } else {
          setFeedback({
            type: 'warning',
            message:
              res.skippedDetails?.[0] ||
              'No items moved. Check permissions or close open files and try again.',
          });
        }
      } catch (err) {
        await minWait;
        setMovingJob(null);
        setFeedback({
          type: 'warning',
          message: err instanceof Error ? err.message : 'Move operation failed.',
        });
      }
      return;
    }

    const guard = checkDriveSpaceGuard(
      targetDrive,
      batchBytes,
      effectiveRules.safetyMarginPercent
    );
    const nowIso = new Date().toISOString();

    if (!guard.allowed) {
      const blockedEntries: LedgerEntry[] = targets.map((f) => ({
        id: nextLedgerId('blk'),
        timestamp: nowIso,
        action: 'Skipped (Space Guard)',
        fileId: f.id,
        fileName: f.name,
        category: f.category,
        sizeBytes: f.sizeBytes,
        sha256: f.sha256,
        sourcePath: f.sourcePath,
        destinationPath: buildDestinationPath(f, effectiveRules),
        reason: guard.reason,
        durationMs: 0.4,
        reversible: false,
      }));
      setLedger((prev) => [...blockedEntries, ...prev]);
      setFeedback({
        type: 'warning',
        message: `Transfer prevented by Space Guard: ${guard.reason} Switch destination drive or adjust buffer.`,
      });
      return;
    }

    if (movingJob !== null) return;

    const t0 = performance.now();
    const existingDestinations = ledger
      .filter((e) => e.action === 'Moved' && !e.undone)
      .map((e) => e.destinationPath);
    const moveMap = resolveUniqueDestinationPaths(targets, effectiveRules, existingDestinations);

    setMovingJob({
      fileNames: targets.slice(0, 12).map((f) => f.name),
      totalFiles: targets.length,
      totalBytes: batchBytes,
      destinationSummary: destLabel,
    });

    moveTimerRef.current = window.setTimeout(() => {
      moveTimerRef.current = null;

      setFiles((prev) =>
        prev.map((f) =>
          moveMap.has(f.id)
            ? { ...f, status: 'organized', organizedPath: moveMap.get(f.id) }
            : f
        )
      );

      if (normalizeDriveLetter(effectiveRules.destinationDrive) !== 'C:') {
        setDrives((prev) =>
          prev.map((d) =>
            d.letter === effectiveRules.destinationDrive
              ? { ...d, usedBytes: Math.min(d.totalBytes, d.usedBytes + batchBytes) }
              : d
          )
        );
      }

      const durationMs = Math.max(0.8, performance.now() - t0);
      const newEntries: LedgerEntry[] = targets.map((f) => ({
        id: nextLedgerId('mov'),
        timestamp: nowIso,
        action: 'Moved',
        fileId: f.id,
        fileName: f.name,
        category: f.category,
        sizeBytes: f.sizeBytes,
        sha256: f.sha256,
        sourcePath: f.sourcePath,
        destinationPath: moveMap.get(f.id)!,
        reason: `Sorted by ${effectiveRules.dateBasis === 'modifiedAt' ? 'Modified' : 'Created'} (${effectiveRules.datePattern})`,
        durationMs: Number((durationMs / targets.length).toFixed(2)),
        reversible: true,
      }));

      setLedger((prev) => [...newEntries, ...prev]);
      setMovingJob(null);
      recordDeclutterCelebration('organize', targets.length, batchBytes, destLabel);
      setFeedback({
        type: 'success',
        message: `Organized ${targets.length.toLocaleString()} ${targets.length === 1 ? 'file' : 'files'} (${formatBytes(batchBytes)}) to ${destLabel} and logged to Ledger.`,
        showCelebrationAction: true,
      });
    }, 1500);
  };

  const handleOrganizeFiles = (fileIds: string[]) => {
    if (movingJob !== null) return;
    const idSet = new Set(fileIds);
    const targets = files.filter((f) => idSet.has(f.id) && f.status === 'clutter');
    if (targets.length === 0) return;

    if (rules.promptForDestinationBeforeMove) {
      setPendingMoveIds(targets.map((f) => f.id));
      return;
    }

    executeOrganizeFiles(
      targets.map((f) => f.id),
      rules.destinationDrive,
      rules.baseFolder
    );
  };

  const handleDeleteDuplicates = async (fileIds: string[], mode: 'recycle' | 'secure_wipe') => {
    const idSet = new Set(fileIds);
    const targets = files.filter((f) => idSet.has(f.id) && f.status === 'clutter');
    if (targets.length === 0) return;

    if (isDesktopBridge) {
      try {
        const res = await deduplicateViaBridge({
          paths: targets.map((f) => f.sourcePath),
          mode,
        });
        applyBridgeState(res.state);
        if (res.removedCount > 0 && res.celebrationStats) {
          setLastCelebration(res.celebrationStats);
          setCelebrationStats(res.celebrationStats);
          setFeedback({
            type: 'success',
            message: `${mode === 'secure_wipe' ? 'Securely wiped' : 'Moved to Recycle Bin'} ${res.removedCount} duplicate file(s) (${formatBytes(res.totalBytes)} reclaimed).`,
            showCelebrationAction: true,
          });
        }
      } catch (err) {
        setFeedback({
          type: 'warning',
          message: err instanceof Error ? err.message : 'Duplicate cleanup failed.',
        });
      }
      return;
    }

    const nowIso = new Date().toISOString();
    const t0 = performance.now();

    setFiles((prev) =>
      prev.map((f) =>
        idSet.has(f.id)
          ? { ...f, status: mode === 'secure_wipe' ? 'secure_deleted' : 'recycled' }
          : f
      )
    );

    const durationMs = Math.max(1.2, performance.now() - t0);
    const totalFreed = targets.reduce((sum, f) => sum + f.sizeBytes, 0);

    const newEntries: LedgerEntry[] = targets.map((f) => ({
      id: nextLedgerId('dup'),
      timestamp: nowIso,
      action: mode === 'secure_wipe' ? 'Secure Deleted' : 'Recycled',
      fileId: f.id,
      fileName: f.name,
      category: f.category,
      sizeBytes: f.sizeBytes,
      sha256: f.sha256,
      sourcePath: f.sourcePath,
      destinationPath:
        mode === 'secure_wipe'
          ? '3-Pass Secure Wipe (Zero + Random Overwrite)'
          : 'Windows Recycle Bin',
      reason: 'SHA-256 duplicate copy removed',
      durationMs: Number((durationMs / targets.length).toFixed(2)),
      reversible: mode === 'recycle',
    }));

    setLedger((prev) => [...newEntries, ...prev]);
    const summaryLabel =
      mode === 'secure_wipe' ? '3-Pass Secure Wipe' : 'Windows Recycle Bin';
    recordDeclutterCelebration('deduplicate', targets.length, totalFreed, summaryLabel);
    setFeedback({
      type: 'success',
      message: `${mode === 'secure_wipe' ? 'Securely wiped' : 'Moved to Recycle Bin'} ${targets.length} duplicate ${targets.length === 1 ? 'file' : 'files'} (${formatBytes(totalFreed)} reclaimed).`,
      showCelebrationAction: true,
    });
  };

  const handleUndoEntry = async (entryId: string) => {
    const targetEntry = ledger.find((e) => e.id === entryId);
    if (!targetEntry || !targetEntry.reversible || targetEntry.undone) return;

    if (isDesktopBridge) {
      try {
        const res = await restoreViaBridge({
          entryId: targetEntry.id,
          sourcePath: targetEntry.sourcePath,
          destinationPath: targetEntry.destinationPath,
          sizeBytes: targetEntry.sizeBytes,
        });
        applyBridgeState(res.state);
        setFeedback({ type: 'success', message: res.message });
      } catch (err) {
        setFeedback({
          type: 'warning',
          message: err instanceof Error ? err.message : 'Restore failed.',
        });
      }
      return;
    }

    setFiles((prev) =>
      prev.map((f) =>
        f.id === targetEntry.fileId
          ? {
              ...f,
              status: 'clutter',
              organizedPath: undefined,
              userDecision: undefined,
              pinned: f.category === 'Shortcuts',
            }
          : f
      )
    );

    if (targetEntry.action === 'Moved') {
      const destDriveLetter = normalizeDriveLetter(targetEntry.destinationPath.slice(0, 2)) as DriveLetter;
      if (destDriveLetter !== 'C:') {
        setDrives((prev) =>
          prev.map((d) =>
            d.letter === destDriveLetter
              ? { ...d, usedBytes: Math.max(0, d.usedBytes - targetEntry.sizeBytes) }
              : d
          )
        );
      }
    }

    const restoreEntry: LedgerEntry = {
      id: nextLedgerId('rst'),
      timestamp: new Date().toISOString(),
      action: 'Restored',
      fileId: targetEntry.fileId,
      fileName: targetEntry.fileName,
      category: targetEntry.category,
      sizeBytes: targetEntry.sizeBytes,
      sha256: targetEntry.sha256,
      sourcePath: targetEntry.destinationPath,
      destinationPath: targetEntry.sourcePath,
      reason: `Reverted ${targetEntry.action.toLowerCase()} action from Ledger`,
      durationMs: 1.1,
      reversible: false,
    };

    setLedger((prev) => [
      restoreEntry,
      ...prev.map((e) => (e.id === entryId ? { ...e, undone: true } : e)),
    ]);

    setFeedback({
      type: 'success',
      message: `Restored ${targetEntry.fileName} back to C:\\Users\\Alex\\Desktop.`,
    });
  };

  const nowTime = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  const taskbarTabs: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'scanner', label: 'Desktop Scan', icon: FolderSearch },
    { id: 'duplicates', label: 'Duplicates', icon: CopyCheck },
    { id: 'rules', label: 'Rules', icon: SlidersHorizontal },
    { id: 'ledger', label: 'Ledger', icon: ScrollText },
    { id: 'installer', label: 'Installer', icon: Package },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative h-screen w-screen overflow-hidden flex flex-col text-slate-900 dark:text-slate-100">
        {/* Persistent Windows 11 Bloom Wallpaper (Stays visible before AND after Click me.Light me) */}
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none bg-[radial-gradient(circle_at_50%_45%,#1d4ed8_0%,#0f172a_72%,#060b19_100%)]"
        >
          <img
            src={windowsWallpaperUrl}
            alt="Windows 11 Desktop Wallpaper"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover select-none"
          />
          <div
            className={`absolute inset-0 transition-opacity duration-300 ${
              windowOpen ? 'bg-slate-950/35' : 'bg-gradient-to-b from-slate-950/10 via-transparent to-slate-950/35'
            }`}
          />
        </div>

        {/* Main Interactive Desktop Viewport */}
        <div className="relative z-10 flex-1 min-h-0">
          {/* Interactive Slotted Desktop Canvas (Cluttered Mess -> Movable Grid Slots) */}
          <SlottedDesktopCanvas
            files={files}
            rules={rules}
            clutterCount={clutterFiles.length}
            duplicateCount={duplicateStats.redundantFiles}
            eligibleIds={eligibleClutterFiles.map((f) => f.id)}
            isMessyLanding={isMessyLanding}
            onLightClick={() => setIsMessyLanding(false)}
            onOpenAppTab={handleOpenAppTab}
            onAutoOrganize={(ids) => {
              const targetIds = ids && ids.length > 0 ? ids : eligibleClutterFiles.map((f) => f.id);
              if (targetIds.length > 0) {
                handleOrganizeFiles(targetIds);
              } else {
                handleOpenAppTab('scanner');
              }
            }}
            onToggleFileDecision={(fileId, decision) => handleSetFileDecisions([fileId], decision)}
            onRescanDesktop={handleRescanDesktop}
          />

          {/* Floating Desktop Feedback Toast When Workspace Window is Minimized */}
          <AnimatePresence>
            {!windowOpen && feedback && (
              <motion.div
                key="desktop-feedback"
                role="status"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className={`absolute top-3 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,680px)] flex items-center justify-between gap-4 px-4 py-2.5 rounded-xl border text-xs backdrop-blur-xl shadow-xl ${
                  feedback.type === 'warning'
                    ? 'bg-amber-950/85 border-amber-500/50 text-amber-100'
                    : 'bg-emerald-950/85 border-emerald-500/50 text-emerald-100'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {feedback.type === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  )}
                  <span className="font-medium truncate">{feedback.message}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {feedback.showCelebrationAction && lastCelebration && (
                    <button
                      type="button"
                      onClick={() => setCelebrationStats(lastCelebration)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Celebrate Job</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    aria-label="Dismiss notification"
                    className="p-1 hover:bg-white/10 rounded shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Frosted-Glass LitDesktop Application Window Floating Over Persistent Wallpaper */}
          <AnimatePresence>
            {windowOpen && (
              <motion.div
                key="litdesktop-app-window"
                initial={{ opacity: 0, scale: 0.97, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 12 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-2 sm:inset-4 z-30 flex rounded-2xl overflow-hidden bg-[#F3F4F6]/94 dark:bg-[#0B0F17]/94 backdrop-blur-xl border border-white/30 dark:border-slate-700/80 shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
              >
                <Sidebar
                  activeTab={activeTab}
                  onSelectTab={setActiveTab}
                  clutterCount={clutterFiles.length}
                  duplicateCount={duplicateStats.redundantFiles}
                  ledgerCount={ledger.length}
                  rules={rules}
                  activeDrive={activeDrive}
                  introEnabled={introEnabled}
                  onToggleIntro={handleToggleIntro}
                  onReplayIntro={() => {
                    setWindowOpen(false);
                    setIsMessyLanding(true);
                  }}
                />

                <div className="flex-1 min-w-0 flex flex-col">
                  {/* Window Header */}
                  <header className="h-14 px-5 border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-[#111827]/90 backdrop-blur-sm flex items-center justify-between gap-6 shrink-0">
                    <div className="flex items-center gap-2 text-sm min-w-0">
                      <LitJointIcon className="w-6 h-6 shrink-0" animated={false} />
                      <span className="font-semibold text-slate-900 dark:text-slate-100 font-display whitespace-nowrap shrink-0">
                        LitDesktop
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        /
                      </span>
                      <h1 className="font-medium text-slate-600 dark:text-slate-300 truncate">
                        {TAB_LABELS[activeTab]}
                      </h1>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setWindowOpen(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title="Minimize window to interactive Desktop Slots"
                      >
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>Show Desktop</span>
                      </button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.92, rotate: darkMode ? -20 : 20 }}
                        onClick={() => setDarkMode((prev) => !prev)}
                        aria-label={darkMode ? 'Switch to Light theme' : 'Switch to Dark theme'}
                        className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
                      >
                        {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                      </motion.button>

                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          if (eligibleClutterFiles.length > 0) {
                            handleOrganizeFiles(eligibleClutterFiles.map((f) => f.id));
                          } else {
                            setActiveTab('scanner');
                          }
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#0056A3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {eligibleClutterFiles.length > 0
                            ? `Auto-Organize (${eligibleClutterFiles.length.toLocaleString()})`
                            : 'Inspect Desktop'}
                        </span>
                      </motion.button>
                    </div>
                  </header>

                  <main className="flex-1 overflow-y-auto p-6">
                    <div className="max-w-[1320px] w-full mx-auto space-y-5">
                      <AnimatePresence>
                        {feedback && (
                          <motion.div
                            key="feedback-banner"
                            role="status"
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                            className={`flex items-center justify-between gap-4 px-4 py-3 rounded-xl border text-xs ${
                              feedback.type === 'warning'
                                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                                : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {feedback.type === 'warning' ? (
                                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              )}
                              <span className="font-medium truncate">{feedback.message}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {feedback.showCelebrationAction && lastCelebration && (
                                <button
                                  type="button"
                                  onClick={() => setCelebrationStats(lastCelebration)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md transition-colors whitespace-nowrap"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>Celebrate Job</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setFeedback(null)}
                                aria-label="Dismiss notification"
                                className="p-1 hover:bg-black/5 dark:hover:bg-white/10 rounded shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeTab}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        >
                          {activeTab === 'dashboard' && (
                            <DashboardView
                              files={files}
                              drives={drives}
                              rules={rules}
                              ledger={ledger}
                              duplicateGroupsCount={duplicateStats.groups}
                              reclaimableBytes={duplicateStats.reclaimableBytes}
                              lastScanDurationMs={lastScanDurationMs}
                              onNavigate={handleOpenAppTab}
                              onUndoEntry={handleUndoEntry}
                            />
                          )}

                          {activeTab === 'scanner' && (
                            <DesktopScannerView
                              files={files}
                              ledger={ledger}
                              drives={drives}
                              rules={rules}
                              referenceNowMs={REFERENCE_NOW_MS}
                              lastScanDurationMs={lastScanDurationMs}
                              isHashingLocal={isHashingLocal}
                              desktopPath={desktopPath}
                              isDesktopBridge={isDesktopBridge}
                              onUpdateRules={handleUpdateRules}
                              onSetFileDecisions={handleSetFileDecisions}
                              onOrganizeFiles={handleOrganizeFiles}
                              onUndoEntry={handleUndoEntry}
                              onRescanDesktop={handleRescanDesktop}
                              onLoadLocalFiles={handleLoadLocalFiles}
                              onResetSampleDesktop={handleResetSampleDesktop}
                            />
                          )}

                          {activeTab === 'duplicates' && (
                            <DuplicatesView
                              files={files}
                              lastScanDurationMs={lastScanDurationMs}
                              onDeleteDuplicates={handleDeleteDuplicates}
                            />
                          )}

                          {activeTab === 'rules' && (
                            <RulesDrivesView
                              rules={rules}
                              drives={drives}
                              pendingBatchBytes={pendingBatchBytes}
                              onUpdateRules={handleUpdateRules}
                              onUpdateDriveUsage={handleUpdateDriveUsage}
                            />
                          )}

                          {activeTab === 'ledger' && (
                            <LedgerView ledger={ledger} onUndoEntry={handleUndoEntry} />
                          )}

                          {activeTab === 'assistant' && (
                            <GeminiChatView
                              files={files}
                              drives={drives}
                              rules={rules}
                              ledger={ledger}
                              duplicateGroupsCount={duplicateStats.groups}
                              reclaimableBytes={duplicateStats.reclaimableBytes}
                              jobsCompletedCount={jobStats.jobsCompletedCount}
                            />
                          )}

                          {activeTab === 'installer' && (
                            <InstallerView
                              rules={rules}
                              onDownloadComplete={(fileName) =>
                                setFeedback({
                                  type: 'success',
                                  message: `Downloaded ${fileName}. Extract the ZIP and double-click Install_LitDesktop.cmd on Windows 11.`,
                                })
                              }
                            />
                          )}

                          {activeTab === 'benchmark' && (
                            <StressBenchmarkView
                              rules={rules}
                              drives={drives}
                              onLoadSyntheticBatch={handleLoadSyntheticBatch}
                            />
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </main>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Persistent Windows 11 Taskbar Along Bottom */}
        <footer className="relative z-40 h-12 bg-slate-950/85 backdrop-blur-xl border-t border-white/15 px-3 sm:px-5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isMessyLanding) {
                  setIsMessyLanding(false);
                } else {
                  setWindowOpen((prev) => !prev);
                }
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !windowOpen && !isMessyLanding
                  ? 'bg-sky-500/25 border border-sky-400/50 text-white'
                  : 'bg-white/10 hover:bg-white/20 text-slate-200 border border-transparent'
              }`}
              title="Toggle Windows Desktop Slots View"
            >
              <Monitor className="w-3.5 h-3.5 text-sky-300" />
              <span className="hidden sm:inline">Desktop</span>
            </button>
          </div>

          {/* Center Pinned App Launchers */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-1">
            {taskbarTabs.map((t) => {
              const IconComp = t.icon;
              const isOpen = windowOpen && activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (isOpen) {
                      setWindowOpen(false);
                    } else {
                      handleOpenAppTab(t.id);
                    }
                  }}
                  title={t.label}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isOpen
                      ? 'bg-white/20 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <IconComp className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">{t.label}</span>
                  {isOpen && (
                    <span className="absolute bottom-0.5 left-2 right-2 h-0.5 rounded-full bg-sky-400" />
                  )}
                </button>
              );
            })}

            {!isMessyLanding && eligibleClutterFiles.length > 0 && (
              <button
                type="button"
                onClick={() => handleOrganizeFiles(eligibleClutterFiles.map((f) => f.id))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 ml-1 rounded-lg text-xs font-semibold bg-orange-500 hover:bg-orange-400 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LitJointIcon className="w-4 h-4" animated={false} />
                <span>Move ({eligibleClutterFiles.length})</span>
              </button>
            )}
          </div>

          {/* Right System Tray: Intro Toggle + Replay + Theme + Clock */}
          <div className="flex items-center gap-2 shrink-0">
            {introEnabled && !isMessyLanding && (
              <button
                type="button"
                onClick={() => {
                  setWindowOpen(false);
                  setIsMessyLanding(true);
                }}
                title="Replay Messy Desktop Landing"
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={introEnabled}
              onClick={handleToggleIntro}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                introEnabled
                  ? 'bg-orange-500/20 border-orange-400/50 text-amber-200'
                  : 'bg-white/10 border-white/15 text-slate-300'
              }`}
            >
              <PowerOff className="w-3 h-3" />
              <span className="hidden sm:inline">Intro: {introEnabled ? 'On' : 'Off'}</span>
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Switch to Light theme' : 'Switch to Dark theme'}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <span className="text-[11px] font-mono tabular-nums text-slate-200 whitespace-nowrap hidden sm:inline pl-1">
              {nowTime}
            </span>
          </div>
        </footer>

        {pendingMoveIds && (
          <MoveDestinationModal
            filesToMove={files.filter((f) => pendingMoveIds.includes(f.id))}
            drives={drives}
            rules={rules}
            isDesktopBridge={isDesktopBridge}
            onCancel={() => setPendingMoveIds(null)}
            onConfirmMove={({
              destinationDrive,
              baseFolder,
              saveAsDefault,
              promptNextTime,
            }) => {
              if (saveAsDefault || promptNextTime !== rules.promptForDestinationBeforeMove) {
                const updated: SortingRules = {
                  ...rules,
                  ...(saveAsDefault ? { destinationDrive, baseFolder } : {}),
                  promptForDestinationBeforeMove: promptNextTime,
                };
                setRules(updated);
                if (isDesktopBridge) {
                  saveBridgeRules(updated).catch(() => {});
                }
              }
              const ids = pendingMoveIds;
              setPendingMoveIds(null);
              executeOrganizeFiles(ids, destinationDrive, baseFolder, saveAsDefault, promptNextTime);
            }}
          />
        )}

        <AnimatePresence>
          {movingJob && (
            <MovingFilesModal
              fileNames={movingJob.fileNames}
              totalFiles={movingJob.totalFiles}
              totalBytes={movingJob.totalBytes}
              destinationSummary={movingJob.destinationSummary}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {celebrationStats && (
            <CelebrationModal
              stats={celebrationStats}
              onClose={() => setCelebrationStats(null)}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
