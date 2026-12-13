import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Undo2,
  FolderInput,
  Trash2,
  Search,
  X,
} from 'lucide-react';
import { DesktopFile, DriveInfo, LedgerEntry, NavTab, SortingRules } from '../types';
import {
  checkDriveSpaceGuard,
  formatBytes,
  formatDateTime,
  formatShortHash,
} from '../utils/hashAndFormat';

interface DashboardViewProps {
  files: DesktopFile[];
  drives: DriveInfo[];
  rules: SortingRules;
  ledger: LedgerEntry[];
  duplicateGroupsCount: number;
  reclaimableBytes: number;
  lastScanDurationMs: number;
  onNavigate: (tab: NavTab) => void;
  onUndoEntry: (entryId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  files,
  drives,
  rules,
  ledger,
  duplicateGroupsCount,
  reclaimableBytes,
  lastScanDurationMs,
  onNavigate,
  onUndoEntry,
}) => {
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [chartFilter, setChartFilter] = useState<'all' | '7d'>('7d');
  const [fileSearch, setFileSearch] = useState('');
  const [searchScope, setSearchScope] = useState<'all' | 'present' | 'moved'>('all');

  const clutterFiles = useMemo(() => files.filter((f) => f.status === 'clutter'), [files]);
  const movedEntries = useMemo(
    () => ledger.filter((e) => e.action === 'Moved' && !e.undone),
    [ledger]
  );
  const organizedCount = movedEntries.length;

  const searchResults = useMemo(() => {
    const q = fileSearch.trim().toLowerCase();
    const shouldShow = q.length > 0 || searchScope !== 'all';
    if (!shouldShow) return [];

    type UnifiedItem = {
      id: string;
      name: string;
      category: string;
      state: 'Present' | 'Moved';
      locationPath: string;
      sha256: string;
      sizeBytes: number;
      timestamp: string;
      ledgerEntryId?: string;
      reversible?: boolean;
    };

    const items: UnifiedItem[] = [];

    if (searchScope === 'all' || searchScope === 'present') {
      for (const f of clutterFiles) {
        items.push({
          id: `present-${f.id}`,
          name: f.name,
          category: f.category,
          state: 'Present',
          locationPath: f.sourcePath,
          sha256: f.sha256,
          sizeBytes: f.sizeBytes,
          timestamp: f.modifiedAt,
        });
      }
    }

    if (searchScope === 'all' || searchScope === 'moved') {
      for (const e of movedEntries) {
        items.push({
          id: `moved-${e.id}`,
          name: e.fileName,
          category: e.category,
          state: 'Moved',
          locationPath: e.destinationPath,
          sha256: e.sha256,
          sizeBytes: e.sizeBytes,
          timestamp: e.timestamp,
          ledgerEntryId: e.id,
          reversible: e.reversible && !e.undone,
        });
      }
    }

    if (!q) return items.slice(0, 12);
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.locationPath.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.sha256.toLowerCase().includes(q)
    );
  }, [fileSearch, searchScope, clutterFiles, movedEntries]);
  const reclaimedTotalBytes = useMemo(
    () =>
      ledger
        .filter((e) => (e.action === 'Secure Deleted' || e.action === 'Recycled') && !e.undone)
        .reduce((acc, e) => acc + e.sizeBytes, 0),
    [ledger]
  );

  // Build daily stacked activity bars from ledger entries
  const chartData = useMemo(() => {
    const dayBuckets = new Map<
      string,
      { day: string; label: string; moved: number; deleted: number; blocked: number }
    >();

    // Seed last 7 days ending 2026-11-13 so timeline is crisp and complete
    const baseDates = [
      '2026-11-07',
      '2026-11-08',
      '2026-11-09',
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
      '2026-11-13',
    ];

    for (const d of baseDates) {
      const dt = new Date(`${d}T12:00:00`);
      const label = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      dayBuckets.set(d, { day: d, label, moved: 0, deleted: 0, blocked: 0 });
    }

    for (const entry of ledger) {
      const dateKey = entry.timestamp.slice(0, 10);
      if (!dayBuckets.has(dateKey)) {
        if (chartFilter === '7d') continue;
        const dt = new Date(`${dateKey}T12:00:00`);
        const label = Number.isNaN(dt.getTime())
          ? dateKey
          : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        dayBuckets.set(dateKey, { day: dateKey, label, moved: 0, deleted: 0, blocked: 0 });
      }
      const bucket = dayBuckets.get(dateKey)!;
      if (entry.action === 'Moved' || entry.action === 'Restored') bucket.moved += 1;
      else if (entry.action === 'Secure Deleted' || entry.action === 'Recycled') bucket.deleted += 1;
      else if (entry.action === 'Skipped (Space Guard)') bucket.blocked += 1;
    }

    return Array.from(dayBuckets.values()).sort((a, b) => a.day.localeCompare(b.day));
  }, [ledger, chartFilter]);

  const maxDayTotal = useMemo(
    () => Math.max(4, ...chartData.map((d) => d.moved + d.deleted + d.blocked)),
    [chartData]
  );

  // Category distribution across current desktop clutter + organized ledger
  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, { category: string; count: number; bytes: number }>();
    for (const f of clutterFiles) {
      const prev = counts.get(f.category) || { category: f.category, count: 0, bytes: 0 };
      prev.count += 1;
      prev.bytes += f.sizeBytes;
      counts.set(f.category, prev);
    }
    return Array.from(counts.values()).sort((a, b) => b.bytes - a.bytes);
  }, [clutterFiles]);

  const totalClutterBytes = useMemo(
    () => clutterFiles.reduce((acc, f) => acc + f.sizeBytes, 0),
    [clutterFiles]
  );

  const activeHoverItem = useMemo(
    () => chartData.find((d) => d.day === hoveredDay) || chartData[chartData.length - 1],
    [chartData, hoveredDay]
  );

  const recentActions = useMemo(() => ledger.slice(0, 6), [ledger]);

  return (
    <div className="space-y-6">
      {/* Unified Search Bar for Present & Moved Files */}
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[260px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={fileSearch}
              onChange={(e) => setFileSearch(e.target.value)}
              placeholder="Search present desktop files & moved archive files by name, path, type, or SHA-256..."
              aria-label="Search present and moved files"
              className="w-full pl-10 pr-9 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
            />
            {fileSearch && (
              <button
                type="button"
                onClick={() => setFileSearch('')}
                aria-label="Clear search"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2.5 top-1/2 -translate-y-1/2 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setSearchScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                searchScope === 'all'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              All ({clutterFiles.length + movedEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setSearchScope('present')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                searchScope === 'present'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Present ({clutterFiles.length})
            </button>
            <button
              type="button"
              onClick={() => setSearchScope('moved')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                searchScope === 'moved'
                  ? 'bg-white dark:bg-slate-700 text-[#0067C0] dark:text-[#60A5FA] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Moved ({movedEntries.length})
            </button>
          </div>
        </div>

        {(fileSearch.trim().length > 0 || searchScope !== 'all') && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            {searchResults.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No present or moved files match &ldquo;{fileSearch}&rdquo;.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3">File</th>
                      <th className="py-2 pr-3">Location Status</th>
                      <th className="py-2 pr-3">Current Path</th>
                      <th className="py-2 pr-3">SHA-256</th>
                      <th className="py-2 pr-3 text-right">Size</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {searchResults.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2 pr-3 max-w-[200px]">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.category}
                          </div>
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          <span
                            className={`text-xs font-medium ${
                              item.state === 'Moved'
                                ? 'text-[#0067C0] dark:text-[#60A5FA]'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {item.state === 'Moved' ? 'Moved to Archive' : 'Present on Desktop'}
                          </span>
                        </td>
                        <td className="py-2 pr-3 max-w-[300px] font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                          {item.locationPath}
                        </td>
                        <td className="py-2 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatShortHash(item.sha256)}
                        </td>
                        <td className="py-2 pr-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 text-right whitespace-nowrap">
                          {formatBytes(item.sizeBytes)}
                        </td>
                        <td className="py-2 text-right whitespace-nowrap">
                          {item.state === 'Present' ? (
                            <button
                              type="button"
                              onClick={() => onNavigate('scanner')}
                              className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline"
                            >
                              Inspect
                            </button>
                          ) : item.reversible && item.ledgerEntryId ? (
                            <button
                              type="button"
                              onClick={() => onUndoEntry(item.ledgerEntryId!)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:underline"
                            >
                              <Undo2 className="w-3 h-3" />
                              <span>Restore</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNavigate('ledger')}
                              className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:underline"
                            >
                              View Ledger
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Top 4-column KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, delay: 0 }}
          whileHover={{ y: -2 }}
          className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Desktop Clutter Pending
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
              {clutterFiles.length} files
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {formatBytes(totalClutterBytes)}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">Scan {lastScanDurationMs.toFixed(1)} ms</span>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="group inline-flex items-center gap-1 font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Inspect</span>
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, delay: 0.04 }}
          whileHover={{ y: -2 }}
          className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            SHA-256 Duplicates Flagged
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
              {duplicateGroupsCount} groups
            </span>
            <span className="text-xs font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {formatBytes(reclaimableBytes)}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Byte-verified integrity</span>
            <button
              type="button"
              onClick={() => onNavigate('duplicates')}
              className="group inline-flex items-center gap-1 font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Review hashes</span>
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, delay: 0.08 }}
          whileHover={{ y: -2 }}
          className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Automated Actions Logged
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
              {organizedCount} moved
            </span>
            <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatBytes(reclaimedTotalBytes)} wiped
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Full undo audit trail</span>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="group inline-flex items-center gap-1 font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Open ledger</span>
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, delay: 0.12 }}
          whileHover={{ y: -2 }}
          className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Date Sorting Rule
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono truncate">
              {rules.destinationDrive}\{rules.datePattern}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {rules.dateBasis === 'modifiedAt' ? 'Modified date' : 'Created date'} · Age ≥{' '}
              <span className="font-mono tabular-nums">{rules.minAgeDays}d</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('rules')}
              className="group inline-flex items-center gap-1 font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Configure</span>
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </motion.div>
      </div>

      {/* Middle Analytical Row: Automated Actions Chart (2/3) + Destination Drive Space Guard (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Automated Actions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Daily volume of organized transfers, SHA-256 deduplications, and space-guard blocks
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              <button
                type="button"
                onClick={() => setChartFilter('7d')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  chartFilter === '7d'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Last 7 days
              </button>
              <button
                type="button"
                onClick={() => setChartFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  chartFilter === 'all'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                All recorded
              </button>
            </div>
          </div>

          {/* Crisp Custom SVG Stacked Bar Visualization */}
          <div className="w-full">
            <div className="flex items-end justify-between gap-3 h-48 pt-4 pb-2 border-b border-slate-200 dark:border-slate-800">
              {chartData.map((item, idx) => {
                const total = item.moved + item.deleted + item.blocked;
                const heightPct = total === 0 ? 4 : Math.max(10, (total / maxDayTotal) * 100);
                const movedPct = total === 0 ? 0 : (item.moved / total) * 100;
                const deletedPct = total === 0 ? 0 : (item.deleted / total) * 100;
                const blockedPct = total === 0 ? 0 : (item.blocked / total) * 100;
                const isSelected = activeHoverItem?.day === item.day;

                return (
                  <button
                    key={item.day}
                    type="button"
                    onMouseEnter={() => setHoveredDay(item.day)}
                    onFocus={() => setHoveredDay(item.day)}
                    onClick={() => setHoveredDay(item.day)}
                    className="flex-1 h-full flex flex-col justify-end items-center group focus:outline-none"
                    aria-label={`${item.label}: ${item.moved} moved, ${item.deleted} deduplicated, ${item.blocked} blocked`}
                  >
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mb-1.5 opacity-80 group-hover:opacity-100">
                      {total}
                    </span>
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{
                        duration: 0.24,
                        delay: Math.min(idx * 0.03, 0.2),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`w-full max-w-[44px] rounded-t-md overflow-hidden flex flex-col-reverse origin-bottom transition-opacity ${
                        isSelected
                          ? 'ring-2 ring-[#0067C0] dark:ring-[#60A5FA] ring-offset-2 ring-offset-white dark:ring-offset-[#161F30]'
                          : 'opacity-90 group-hover:opacity-100'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    >
                      {total === 0 ? (
                        <div className="w-full h-full bg-slate-200 dark:bg-slate-800" />
                      ) : (
                        <>
                          {movedPct > 0 && (
                            <div
                              className="w-full bg-[#0067C0] dark:bg-[#3B82F6]"
                              style={{ height: `${movedPct}%` }}
                            />
                          )}
                          {deletedPct > 0 && (
                            <div
                              className="w-full bg-emerald-600 dark:bg-emerald-500"
                              style={{ height: `${deletedPct}%` }}
                            />
                          )}
                          {blockedPct > 0 && (
                            <div
                              className="w-full bg-amber-500 dark:bg-amber-400"
                              style={{ height: `${blockedPct}%` }}
                            />
                          )}
                        </>
                      )}
                    </motion.div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              {chartData.map((item) => (
                <div
                  key={item.day}
                  className="flex-1 text-center text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate"
                >
                  {item.label}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-5 text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0067C0] dark:bg-[#3B82F6] inline-block" />
                <span>Organized ({activeHoverItem?.moved ?? 0})</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-block" />
                <span>Deduplicated ({activeHoverItem?.deleted ?? 0})</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 dark:bg-amber-400 inline-block" />
                <span>Space-Guarded ({activeHoverItem?.blocked ?? 0})</span>
              </span>
            </div>
            <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Selected: {activeHoverItem?.label}
            </div>
          </div>
        </section>

        {/* Destination Drive Space Guard Health */}
        <section className="lg:col-span-4 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Drive Free Space Guard
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('rules')}
                className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
              >
                Adjust drives
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Pre-flight check on destination volumes before moves. C: drive is exempt.
            </p>

            <div className="space-y-4">
              {drives.map((drive) => {
                const guard = checkDriveSpaceGuard(
                  drive,
                  totalClutterBytes,
                  rules.safetyMarginPercent
                );
                const usedPct = Math.min(100, (drive.usedBytes / drive.totalBytes) * 100);
                const isTarget = rules.destinationDrive === drive.letter;

                return (
                  <div key={drive.letter} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {drive.letter}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {drive.label}
                        </span>
                        {isTarget && (
                          <span className="text-[#0067C0] dark:text-[#60A5FA] font-medium shrink-0">
                            · Target
                          </span>
                        )}
                      </div>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                        {formatBytes(guard.freeBytes)} free
                      </span>
                    </div>

                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                      <motion.div
                        className={`h-full ${
                          drive.exemptFromSpaceCheck
                            ? 'bg-slate-400 dark:bg-slate-500'
                            : !guard.allowed
                              ? 'bg-[#DC2626]'
                              : 'bg-[#0067C0] dark:bg-[#3B82F6]'
                        }`}
                        initial={{ width: 0 }}
                        animate={{ width: `${usedPct.toFixed(1)}%` }}
                        transition={{ duration: 0.28, ease: 'easeOut' }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      {drive.exemptFromSpaceCheck ? (
                        <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                          <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>Exempt (System C: bypassed)</span>
                        </span>
                      ) : guard.allowed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Ready ({guard.freePercentAfter.toFixed(1)}% free after batch)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#DC2626] dark:text-red-400">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Below {rules.safetyMarginPercent}% safety margin</span>
                        </span>
                      )}
                      <span className="font-mono tabular-nums">
                        {formatBytes(drive.totalBytes)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Row: Desktop Category Footprint + Recent Automated Ledger Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-4 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Desktop Clutter Footprint
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Unorganized items currently on Desktop by category
          </p>

          {categoryBreakdown.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Desktop background is clean. No clutter files remaining.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {categoryBreakdown.map((item) => {
                const sharePct =
                  totalClutterBytes > 0 ? (item.bytes / totalClutterBytes) * 100 : 0;
                return (
                  <div
                    key={item.category}
                    className="py-2.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {item.category}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {item.count} {item.count === 1 ? 'file' : 'files'} · {sharePct.toFixed(0)}%
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0">
                      {formatBytes(item.bytes)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-8 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Latest Automated Ledger Entries
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Every move, hash deduplication, and space-guard block is recorded permanently
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0"
            >
              View full ledger
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3">Time</th>
                  <th className="py-2.5 pr-3">Action</th>
                  <th className="py-2.5 pr-3">File &amp; Destination</th>
                  <th className="py-2.5 pr-3">SHA-256</th>
                  <th className="py-2.5 pr-3 text-right">Size</th>
                  <th className="py-2.5 text-right">Revert</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {recentActions.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(entry.timestamp)}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          entry.action === 'Moved'
                            ? 'text-[#0067C0] dark:text-[#60A5FA]'
                            : entry.action === 'Secure Deleted' || entry.action === 'Recycled'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : entry.action === 'Skipped (Space Guard)'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {entry.action === 'Moved' && <FolderInput className="w-3.5 h-3.5 shrink-0" />}
                        {(entry.action === 'Secure Deleted' || entry.action === 'Recycled') && (
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {entry.action === 'Skipped (Space Guard)' && (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {entry.action === 'Restored' && <Undo2 className="w-3.5 h-3.5 shrink-0" />}
                        <span>{entry.action}</span>
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 max-w-[260px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {entry.fileName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {entry.destinationPath}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatShortHash(entry.sha256)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 text-right whitespace-nowrap">
                      {formatBytes(entry.sizeBytes)}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      {entry.reversible && !entry.undone ? (
                        <button
                          type="button"
                          onClick={() => onUndoEntry(entry.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded transition-colors"
                        >
                          <Undo2 className="w-3 h-3" />
                          <span>Undo</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          {entry.undone ? 'Reverted' : 'Final'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
