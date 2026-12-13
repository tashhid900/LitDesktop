import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  FolderUp,
  Play,
  Search,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  FilePlus2,
  RotateCcw,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FolderInput,
  MonitorCheck,
  Undo2,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  DateBasis,
  DateFormatPattern,
  DesktopFile,
  DriveInfo,
  DriveLetter,
  FileCategory,
  LedgerEntry,
  ScannerSortField,
  SortDirection,
  SortingRules,
} from '../types';
import {
  buildDestinationPath,
  checkDriveSpaceGuard,
  formatBytes,
  formatDateOnly,
  formatShortHash,
  isEligibleForOrganization,
} from '../utils/hashAndFormat';

interface DesktopScannerViewProps {
  files: DesktopFile[];
  ledger: LedgerEntry[];
  drives: DriveInfo[];
  rules: SortingRules;
  referenceNowMs: number;
  lastScanDurationMs: number;
  isHashingLocal: boolean;
  desktopPath?: string;
  isDesktopBridge?: boolean;
  onUpdateRules: (patch: Partial<SortingRules>) => void;
  onSetFileDecisions: (fileIds: string[], decision: 'move' | 'leave') => void;
  onOrganizeFiles: (fileIds: string[]) => void;
  onUndoEntry: (entryId: string) => void;
  onRescanDesktop: () => void;
  onLoadLocalFiles: (fileList: FileList) => void;
  onResetSampleDesktop: () => void;
}

const CATEGORIES: Array<'All' | FileCategory> = [
  'All',
  'Documents',
  'Images',
  'Archives',
  'Installers',
  'Code',
  'Media',
  'Shortcuts',
  'Folders',
  'Other',
];

const SORT_OPTIONS: Array<{ id: ScannerSortField; label: string }> = [
  { id: 'modifiedAt', label: 'Date Modified' },
  { id: 'type', label: 'Type' },
  { id: 'size', label: 'Size' },
  { id: 'name', label: 'Name' },
];

const PAGE_SIZE = 100;

export const DesktopScannerView: React.FC<DesktopScannerViewProps> = ({
  files,
  ledger,
  drives,
  rules,
  referenceNowMs,
  lastScanDurationMs,
  isHashingLocal,
  desktopPath,
  isDesktopBridge = false,
  onUpdateRules,
  onSetFileDecisions,
  onOrganizeFiles,
  onUndoEntry,
  onRescanDesktop,
  onLoadLocalFiles,
  onResetSampleDesktop,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | FileCategory>('All');
  const [decisionFilter, setDecisionFilter] = useState<'all' | 'move' | 'leave' | 'moved'>('all');
  const [sortField, setSortField] = useState<ScannerSortField>('modifiedAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const [page, setPage] = useState(1);
  const [rescanTick, setRescanTick] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const clutterFiles = useMemo(() => files.filter((f) => f.status === 'clutter'), [files]);

  // Evaluate all scanned clutter files using real clock for real local files
  const allEvaluated = useMemo(() => {
    const liveNowMs = Date.now();
    return clutterFiles.map((file) => {
      const nowMs = file.isRealLocalFile ? liveNowMs : referenceNowMs;
      const eligibility = isEligibleForOrganization(file, rules, nowMs);
      const destPath = buildDestinationPath(file, rules);
      return { kind: 'present' as const, file, eligibility, destPath };
    });
  }, [clutterFiles, rules, referenceNowMs]);

  const movedRows = useMemo(() => {
    return ledger
      .filter((e) => e.action === 'Moved' && !e.undone)
      .map((entry) => {
        const parts = entry.fileName.split('.');
        const ext = parts.length > 1 ? parts.pop() || '' : '';
        return {
          kind: 'moved' as const,
          entry,
          extension: ext,
        };
      });
  }, [ledger]);

  const toMoveCount = useMemo(
    () => allEvaluated.filter((r) => r.eligibility.eligible).length,
    [allEvaluated]
  );
  const leaveCount = useMemo(
    () => allEvaluated.filter((r) => !r.eligibility.eligible).length,
    [allEvaluated]
  );

  // Filter and sort scanned + moved rows by Type, Size, Date Modified, or Name
  const evaluatedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    type RowItem =
      | {
          kind: 'present';
          id: string;
          name: string;
          extension: string;
          category: FileCategory;
          modifiedAt: string;
          sizeBytes: number;
          sha256: string;
          file: DesktopFile;
          eligibility: { eligible: boolean; reason: string };
          destPath: string;
        }
      | {
          kind: 'moved';
          id: string;
          name: string;
          extension: string;
          category: FileCategory;
          modifiedAt: string;
          sizeBytes: number;
          sha256: string;
          entry: LedgerEntry;
        };

    const pool: RowItem[] = [];

    if (decisionFilter !== 'moved') {
      for (const r of allEvaluated) {
        if (categoryFilter !== 'All' && r.file.category !== categoryFilter) continue;
        if (decisionFilter === 'move' && !r.eligibility.eligible) continue;
        if (decisionFilter === 'leave' && r.eligibility.eligible) continue;
        if (
          q &&
          !(
            r.file.name.toLowerCase().includes(q) ||
            r.file.extension.toLowerCase().includes(q) ||
            r.file.sha256.toLowerCase().includes(q) ||
            r.file.category.toLowerCase().includes(q) ||
            r.destPath.toLowerCase().includes(q)
          )
        ) {
          continue;
        }
        pool.push({
          kind: 'present',
          id: r.file.id,
          name: r.file.name,
          extension: r.file.extension,
          category: r.file.category,
          modifiedAt: r.file.modifiedAt,
          sizeBytes: r.file.sizeBytes,
          sha256: r.file.sha256,
          file: r.file,
          eligibility: r.eligibility,
          destPath: r.destPath,
        });
      }
    }

    // Include moved files when on Moved tab OR when actively searching under All
    if (decisionFilter === 'moved' || (decisionFilter === 'all' && q.length > 0)) {
      for (const m of movedRows) {
        if (categoryFilter !== 'All' && m.entry.category !== categoryFilter) continue;
        if (
          q &&
          !(
            m.entry.fileName.toLowerCase().includes(q) ||
            m.extension.toLowerCase().includes(q) ||
            m.entry.sha256.toLowerCase().includes(q) ||
            m.entry.category.toLowerCase().includes(q) ||
            m.entry.destinationPath.toLowerCase().includes(q)
          )
        ) {
          continue;
        }
        pool.push({
          kind: 'moved',
          id: `moved-${m.entry.id}`,
          name: m.entry.fileName,
          extension: m.extension,
          category: m.entry.category,
          modifiedAt: m.entry.timestamp,
          sizeBytes: m.entry.sizeBytes,
          sha256: m.entry.sha256,
          entry: m.entry,
        });
      }
    }

    const dir = sortDirection === 'asc' ? 1 : -1;
    return pool.sort((a, b) => {
      let cmp = 0;

      if (sortField === 'type') {
        cmp = a.extension.localeCompare(b.extension);
        if (cmp === 0) cmp = a.category.localeCompare(b.category);
        if (cmp === 0) cmp = a.name.localeCompare(b.name);
      } else if (sortField === 'size') {
        cmp = a.sizeBytes - b.sizeBytes;
        if (cmp === 0) cmp = a.name.localeCompare(b.name);
      } else if (sortField === 'modifiedAt') {
        const aMs = new Date(a.modifiedAt).getTime();
        const bMs = new Date(b.modifiedAt).getTime();
        cmp =
          Number.isFinite(aMs) && Number.isFinite(bMs) ? aMs - bMs : 0;
        if (cmp === 0) cmp = a.name.localeCompare(b.name);
      } else {
        cmp = a.name.localeCompare(b.name);
      }

      return cmp * dir;
    });
  }, [allEvaluated, movedRows, categoryFilter, decisionFilter, searchQuery, sortField, sortDirection]);

  // Reset pagination when search, filters, or sort change
  useEffect(() => {
    setPage(1);
  }, [searchQuery, categoryFilter, decisionFilter, sortField, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(evaluatedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return evaluatedRows.slice(start, start + PAGE_SIZE);
  }, [evaluatedRows, safePage]);

  const filesPlannedToMove = useMemo(
    () => allEvaluated.filter((r) => r.eligibility.eligible).map((r) => r.file),
    [allEvaluated]
  );

  const batchBytes = useMemo(
    () => filesPlannedToMove.reduce((sum, f) => sum + f.sizeBytes, 0),
    [filesPlannedToMove]
  );

  const activeDrive = useMemo(
    () => drives.find((d) => d.letter === rules.destinationDrive) || drives[0],
    [drives, rules.destinationDrive]
  );

  const spaceGuard = useMemo(
    () => checkDriveSpaceGuard(activeDrive, batchBytes, rules.safetyMarginPercent),
    [activeDrive, batchBytes, rules.safetyMarginPercent]
  );

  const handleSortSelect = (field: ScannerSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'size' || field === 'modifiedAt' ? 'desc' : 'asc');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = pageRows
      .filter((r) => r.kind === 'present')
      .map((r) => r.id);
    if (visibleIds.length === 0) return;

    const allSelected = visibleIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleBulkDecision = (decision: 'move' | 'leave') => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    onSetFileDecisions(ids, decision);
    setSelectedIds(new Set());
  };

  const handleOrganizeClick = () => {
    const ids = filesPlannedToMove.map((f) => f.id);
    if (ids.length === 0) return;
    onOrganizeFiles(ids);
    setSelectedIds(new Set());
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onLoadLocalFiles(e.dataTransfer.files);
    }
  };

  const renderSortIcon = (field: ScannerSortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
    );
  };

  return (
    <div
      className="space-y-5"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {/* Hidden native inputs for real local files / desktop folder ingestion */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onLoadLocalFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        // @ts-expect-error webkitdirectory is standard in Chromium/Edge on Win11
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onLoadLocalFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Toolbar & Inline Date Rule Strip */}
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Desktop Background Inspector
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
              {desktopPath || 'C:\\Users\\Alex\\Desktop'} · {toMoveCount.toLocaleString()} marked Move ·{' '}
              {leaveCount.toLocaleString()} marked Leave · Scan{' '}
              <span className="tabular-nums">{lastScanDurationMs.toFixed(1)} ms</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => folderInputRef.current?.click()}
              disabled={isHashingLocal}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FolderUp className="w-3.5 h-3.5 shrink-0" />
              <span>{isHashingLocal ? 'Hashing files...' : 'Load Local Folder'}</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => fileInputRef.current?.click()}
              disabled={isHashingLocal}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-3.5 h-3.5 shrink-0" />
              <span>Add Local Files</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                setRescanTick((t) => t + 1);
                onRescanDesktop();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <motion.span
                animate={{ rotate: rescanTick * 360 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              </motion.span>
              <span>Rescan</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleOrganizeClick}
              disabled={filesPlannedToMove.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#0056A3] disabled:opacity-45 disabled:pointer-events-none rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 shrink-0" />
              <span>Move {filesPlannedToMove.length.toLocaleString()} Files</span>
            </motion.button>
          </div>
        </div>

        {/* Live Customizable Date & Destination Controls */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Destination Drive
              </span>
              <select
                value={rules.destinationDrive}
                onChange={(e) => onUpdateRules({ destinationDrive: e.target.value as DriveLetter })}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
              >
                {drives.map((d) => {
                  const free = formatBytes(Math.max(0, d.totalBytes - d.usedBytes));
                  return (
                    <option key={d.letter} value={d.letter}>
                      {d.letter} {d.label} ({free} free{d.exemptFromSpaceCheck ? ', Exempt' : ''})
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Destination Folder
              </span>
              <input
                type="text"
                value={rules.baseFolder}
                onChange={(e) => onUpdateRules({ baseFolder: e.target.value })}
                placeholder="OrganizedDesktop"
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
              />
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Date Rule Format
              </span>
              <select
                value={rules.datePattern}
                onChange={(e) =>
                  onUpdateRules({ datePattern: e.target.value as DateFormatPattern })
                }
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
              >
                <option value="YYYY/MM-Month">YYYY \ MM-Month</option>
                <option value="YYYY/YYYY-MM-DD">YYYY \ YYYY-MM-DD</option>
                <option value="YYYY/Quarter">YYYY \ Q1..Q4</option>
                <option value="YYYY">YYYY (Yearly)</option>
                <option value="Category/YYYY-MM">Category \ YYYY-MM</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Sort Timestamp Basis
              </span>
              <select
                value={rules.dateBasis}
                onChange={(e) => onUpdateRules({ dateBasis: e.target.value as DateBasis })}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
              >
                <option value="modifiedAt">Last Modified Date</option>
                <option value="createdAt">File Created Date</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Minimum Clutter Age
              </span>
              <select
                value={rules.minAgeDays}
                onChange={(e) => onUpdateRules({ minAgeDays: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
              >
                <option value={0}>All unpinned files (0+ days)</option>
                <option value={1}>Older than 1 day</option>
                <option value={7}>Older than 7 days</option>
                <option value={30}>Older than 30 days</option>
              </select>
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={rules.promptForDestinationBeforeMove}
              onChange={(e) =>
                onUpdateRules({ promptForDestinationBeforeMove: e.target.checked })
              }
              className="rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
            />
            <span>Prompt me to pick or change destination folder before moving files</span>
          </label>
        </div>

        {/* Pre-flight Drive Space Guard Readout */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
            spaceGuard.exempt
              ? 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              : spaceGuard.allowed
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/60 text-[#DC2626] dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {spaceGuard.exempt ? (
              <ShieldCheck className="w-4 h-4 shrink-0 text-slate-500" />
            ) : spaceGuard.allowed ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span className="font-medium">
              {spaceGuard.exempt
                ? 'Space Guard Bypassed:'
                : spaceGuard.allowed
                  ? 'Space Guard Passed:'
                  : 'Space Guard Warning:'}
            </span>
            <span className="truncate">{spaceGuard.reason}</span>
          </div>
          <div className="font-mono tabular-nums shrink-0">
            Move batch: {formatBytes(batchBytes)} ({filesPlannedToMove.length.toLocaleString()} files)
          </div>
        </div>
      </section>

      {isDragging && (
        <div className="border-2 border-dashed border-[#0067C0] bg-[#0067C0]/5 rounded-xl p-8 text-center text-sm font-medium text-[#0067C0] dark:text-[#60A5FA]">
          Drop files from your Windows 11 Desktop to compute real SHA-256 hashes and triage them
        </div>
      )}

      {/* Post-Scan Triage, Sort By Controls, Category Filter, and Paginated File Grid */}
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          {/* Row 1: Post-Scan Disposition Tabs + Sort By Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDecisionFilter('all')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    decisionFilter === 'all'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Present ({clutterFiles.length.toLocaleString()})
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionFilter('move')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    decisionFilter === 'move'
                      ? 'bg-white dark:bg-slate-700 text-[#0067C0] dark:text-[#60A5FA] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  To Move ({toMoveCount.toLocaleString()})
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionFilter('leave')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    decisionFilter === 'leave'
                      ? 'bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Leave ({leaveCount.toLocaleString()})
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionFilter('moved')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    decisionFilter === 'moved'
                      ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Moved ({movedRows.length.toLocaleString()})
                </button>
              </div>

              {clutterFiles.length > 0 && leaveCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onSetFileDecisions(
                      clutterFiles.map((f) => f.id),
                      'move'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] bg-[#0067C0]/10 hover:bg-[#0067C0]/15 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  title="Mark all Desktop files, archives, folders, and shortcuts to Move (Recycle Bin & This PC are always untouched)"
                >
                  <FolderInput className="w-3.5 h-3.5" />
                  <span>Select All to Move ({clutterFiles.length.toLocaleString()})</span>
                </button>
              )}

              {selectedIds.size > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleBulkDecision('move')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] bg-[#0067C0]/10 hover:bg-[#0067C0]/15 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <FolderInput className="w-3.5 h-3.5" />
                    <span>Mark Move ({selectedIds.size})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkDecision('leave')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/15 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <MonitorCheck className="w-3.5 h-3.5" />
                    <span>Mark Leave ({selectedIds.size})</span>
                  </button>
                </div>
              )}
            </div>

            {/* Sort By Controls: Type, Size, Date Modified, Name + Direction */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Sort by
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSortSelect(opt.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      sortField === opt.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                }
                aria-label={`Sort direction ${sortDirection === 'asc' ? 'ascending' : 'descending'}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {sortDirection === 'asc' ? (
                  <>
                    <ArrowUp className="w-3.5 h-3.5" />
                    <span>Asc</span>
                  </>
                ) : (
                  <>
                    <ArrowDown className="w-3.5 h-3.5" />
                    <span>Desc</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Row 2: Category Tabs + Search */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === cat
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search present & moved files..."
                aria-label="Search present and moved files"
                className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {evaluatedRows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {clutterFiles.length === 0
                ? 'Your Desktop background is completely organized'
                : 'No scanned files match the current filter'}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {clutterFiles.length === 0
                ? 'Load local files from your computer or restore the sample Windows 11 Desktop dataset to test rules.'
                : 'Try clearing the search query or switching back to Present.'}
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#0056A3] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Load Local Files
              </button>
              <button
                type="button"
                onClick={onResetSampleDesktop}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isDesktopBridge ? 'Rescan Windows Desktop' : 'Restore Sample Desktop'}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all visible present files on this page"
                        checked={
                          pageRows.some((r) => r.kind === 'present') &&
                          pageRows
                            .filter((r) => r.kind === 'present')
                            .every((r) => selectedIds.has(r.id))
                        }
                        onChange={toggleSelectAllVisible}
                        className="rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
                      />
                    </th>
                    <th className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => handleSortSelect('name')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                      >
                        <span>File</span>
                        {renderSortIcon('name')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => handleSortSelect('type')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                      >
                        <span>Type</span>
                        {renderSortIcon('type')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => handleSortSelect('modifiedAt')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                      >
                        <span>Date Modified</span>
                        {renderSortIcon('modifiedAt')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-3">SHA-256 Digest</th>
                    <th className="py-2.5 pr-3">Location / Planned Destination</th>
                    <th className="py-2.5 pr-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSortSelect('size')}
                        className="inline-flex items-center gap-1 ml-auto hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                      >
                        <span>Size</span>
                        {renderSortIcon('size')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-4 text-right">Action / Choice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {pageRows.map((row) => {
                    if (row.kind === 'moved') {
                      return (
                        <tr
                          key={row.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 pl-4 pr-2">
                            <input
                              type="checkbox"
                              disabled
                              aria-label={`${row.name} already moved`}
                              className="rounded border-slate-300 dark:border-slate-600 opacity-35"
                            />
                          </td>
                          <td className="py-3 pr-3 max-w-[210px]">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {row.name}
                            </div>
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                              Moved
                            </div>
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap">
                            <div className="font-mono text-slate-700 dark:text-slate-200">
                              .{row.extension || 'file'}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {row.category}
                            </div>
                          </td>
                          <td className="py-3 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatDateOnly(row.modifiedAt)}
                          </td>
                          <td
                            className="py-3 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap"
                            title={row.sha256}
                          >
                            {formatShortHash(row.sha256)}
                          </td>
                          <td className="py-3 pr-3 max-w-[270px]">
                            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 block truncate">
                              {row.entry.destinationPath}
                            </span>
                          </td>
                          <td className="py-3 pr-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 text-right whitespace-nowrap">
                            {formatBytes(row.sizeBytes)}
                          </td>
                          <td className="py-3 pr-4 text-right whitespace-nowrap">
                            {row.entry.reversible && !row.entry.undone ? (
                              <button
                                type="button"
                                onClick={() => onUndoEntry(row.entry.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors"
                              >
                                <Undo2 className="w-3 h-3" />
                                <span>Restore</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                Archived
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    }

                    const { file, eligibility, destPath } = row;
                    const isChecked = selectedIds.has(file.id);
                    const willMove = eligibility.eligible;
                    return (
                      <tr
                        key={file.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 pl-4 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Select ${file.name}`}
                            checked={isChecked}
                            onChange={() => toggleSelect(file.id)}
                            className="rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
                          />
                        </td>
                        <td className="py-3 pr-3 max-w-[210px]">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {file.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Present on Desktop
                            {file.isFolder && typeof file.childCount === 'number'
                              ? ` · Folder (${file.childCount} files)`
                              : file.isRealLocalFile
                                ? ' · Local'
                                : ''}
                          </div>
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <div className="font-mono text-slate-700 dark:text-slate-200">
                            {file.isFolder ? '[Folder]' : file.extension ? `.${file.extension}` : 'file'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {file.category}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateOnly(file.modifiedAt)}
                        </td>
                        <td
                          className="py-3 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap"
                          title={file.sha256}
                        >
                          {formatShortHash(file.sha256)}
                        </td>
                        <td className="py-3 pr-3 max-w-[270px]">
                          {willMove ? (
                            <span className="font-mono text-[11px] text-[#0067C0] dark:text-[#60A5FA] block truncate">
                              {destPath}
                            </span>
                          ) : (
                            <span className="text-[11px] text-amber-700 dark:text-amber-400 block truncate">
                              Leave on Desktop ({eligibility.reason})
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 text-right whitespace-nowrap">
                          {formatBytes(file.sizeBytes)}
                        </td>
                        <td className="py-3 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                            <button
                              type="button"
                              onClick={() => onSetFileDecisions([file.id], 'move')}
                              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                                willMove
                                  ? 'bg-white dark:bg-slate-700 text-[#0067C0] dark:text-[#60A5FA] shadow-xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                              }`}
                            >
                              Move
                            </button>
                            <button
                              type="button"
                              onClick={() => onSetFileDecisions([file.id], 'leave')}
                              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                                !willMove
                                  ? 'bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-400 shadow-xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                              }`}
                            >
                              Leave
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {evaluatedRows.length > PAGE_SIZE && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, evaluatedRows.length)} of{' '}
                  {evaluatedRows.length.toLocaleString()} items
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="font-mono tabular-nums">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
