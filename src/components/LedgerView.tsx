import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Search,
  Undo2,
  FolderInput,
  Trash2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { LedgerAction, LedgerEntry } from '../types';
import {
  escapeCsvCell,
  formatBytes,
  formatDateTime,
  formatShortHash,
} from '../utils/hashAndFormat';

interface LedgerViewProps {
  ledger: LedgerEntry[];
  onUndoEntry: (entryId: string) => void;
}

const ACTION_FILTERS: Array<'All' | LedgerAction> = [
  'All',
  'Moved',
  'Recycled',
  'Secure Deleted',
  'Skipped (Space Guard)',
  'Restored',
];

const PAGE_SIZE = 100;

export const LedgerView: React.FC<LedgerViewProps> = ({ ledger, onUndoEntry }) => {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'All' | LedgerAction>('All');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledger.filter((entry) => {
      if (actionFilter !== 'All' && entry.action !== actionFilter) return false;
      if (!q) return true;
      return (
        entry.fileName.toLowerCase().includes(q) ||
        entry.sourcePath.toLowerCase().includes(q) ||
        entry.destinationPath.toLowerCase().includes(q) ||
        entry.sha256.toLowerCase().includes(q) ||
        entry.reason.toLowerCase().includes(q)
      );
    });
  }, [ledger, actionFilter, search]);

  useEffect(() => {
    setPage(1);
  }, [search, actionFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const exportCsv = () => {
    const headers = [
      'Timestamp',
      'Action',
      'FileName',
      'Category',
      'SizeBytes',
      'SHA256',
      'SourcePath',
      'DestinationPath',
      'Reason',
      'DurationMs',
    ];
    const rows = filtered.map((e) =>
      [
        e.timestamp,
        e.action,
        e.fileName,
        e.category,
        e.sizeBytes,
        e.sha256,
        e.sourcePath,
        e.destinationPath,
        e.reason,
        e.durationMs.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LitDesktop_Audit_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LitDesktop_Audit_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              File Movement &amp; Deletion Ledger
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Immutable chronological record of source paths, destination paths, SHA-256 digests, and space-guard checks
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={exportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#0056A3] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
            {ACTION_FILTERS.map((action) => (
              <button
                key={action}
                type="button"
                onClick={() => setActionFilter(action)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  actionFilter === action
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {action}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename, path, or SHA-256..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
            />
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
            No ledger entries match the current search or action filter.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-4 pr-3">Timestamp</th>
                    <th className="py-2.5 pr-3">Action</th>
                    <th className="py-2.5 pr-3">File &amp; Reason</th>
                    <th className="py-2.5 pr-3">Source → Destination</th>
                    <th className="py-2.5 pr-3">SHA-256</th>
                    <th className="py-2.5 pr-3 text-right">Size</th>
                    <th className="py-2.5 pr-4 text-right">Undo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {pageRows.map((entry) => (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 pl-4 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTime(entry.timestamp)}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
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
                      <td className="py-3 pr-3 max-w-[240px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {entry.fileName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {entry.reason}
                        </div>
                      </td>
                      <td className="py-3 pr-3 max-w-[340px]">
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {entry.sourcePath}
                        </div>
                        <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate">
                          → {entry.destinationPath}
                        </div>
                      </td>
                      <td
                        className="py-3 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap"
                        title={entry.sha256}
                      >
                        {formatShortHash(entry.sha256)}
                      </td>
                      <td className="py-3 pr-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 text-right whitespace-nowrap">
                        {formatBytes(entry.sizeBytes)}
                      </td>
                      <td className="py-3 pr-4 text-right whitespace-nowrap">
                        {entry.reversible && !entry.undone ? (
                          <button
                            type="button"
                            onClick={() => onUndoEntry(entry.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors"
                          >
                            <Undo2 className="w-3 h-3" />
                            <span>Restore</span>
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

            {filtered.length > PAGE_SIZE && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums">
                  Showing {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
                  {filtered.length.toLocaleString()} entries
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
