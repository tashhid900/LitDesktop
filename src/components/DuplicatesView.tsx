import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  Trash2,
  CheckCircle2,
  Fingerprint,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { DesktopFile } from '../types';
import { formatBytes, formatDateTime } from '../utils/hashAndFormat';

interface DuplicatesViewProps {
  files: DesktopFile[];
  lastScanDurationMs: number;
  onDeleteDuplicates: (fileIds: string[], mode: 'recycle' | 'secure_wipe') => void;
}

export interface DuplicateGroup {
  sha256: string;
  sizeBytes: number;
  files: DesktopFile[];
  recommendedKeepId: string;
  hasDifferentNames: boolean;
}

const GROUPS_PER_PAGE = 25;

function pickRecommendedKeepId(groupFiles: DesktopFile[]): string {
  const scored = [...groupFiles].sort((a, b) => {
    const aPenalty = /\(\d+\)|copy|backup/i.test(a.name) ? 1 : 0;
    const bPenalty = /\(\d+\)|copy|backup/i.test(b.name) ? 1 : 0;
    if (aPenalty !== bPenalty) return aPenalty - bPenalty;
    const aMs = new Date(a.createdAt).getTime();
    const bMs = new Date(b.createdAt).getTime();
    const validDiff =
      Number.isFinite(aMs) && Number.isFinite(bMs) ? aMs - bMs : 0;
    if (validDiff !== 0) return validDiff;
    return a.name.localeCompare(b.name);
  });
  return scored[0].id;
}

export const DuplicatesView: React.FC<DuplicatesViewProps> = ({
  files,
  lastScanDurationMs,
  onDeleteDuplicates,
}) => {
  const [keepOverrides, setKeepOverrides] = useState<Record<string, string>>({});
  const [deleteMode, setDeleteMode] = useState<'recycle' | 'secure_wipe'>('recycle');
  const [confirmAction, setConfirmAction] = useState<{
    ids: string[];
    mode: 'recycle' | 'secure_wipe';
  } | null>(null);
  const [page, setPage] = useState(1);

  const clutterFiles = useMemo(() => files.filter((f) => f.status === 'clutter'), [files]);

  const groups: DuplicateGroup[] = useMemo(() => {
    const byHash = new Map<string, DesktopFile[]>();
    for (const f of clutterFiles) {
      const list = byHash.get(f.sha256) || [];
      list.push(f);
      byHash.set(f.sha256, list);
    }

    const result: DuplicateGroup[] = [];
    for (const [sha256, groupFiles] of byHash.entries()) {
      if (groupFiles.length < 2) continue;
      const defaultKeep = pickRecommendedKeepId(groupFiles);
      const override = keepOverrides[sha256];
      const recommendedKeepId = groupFiles.some((f) => f.id === override)
        ? override
        : defaultKeep;

      const normalizedNames = new Set(groupFiles.map((f) => f.name.toLowerCase()));
      result.push({
        sha256,
        sizeBytes: groupFiles[0].sizeBytes,
        files: [...groupFiles].sort((a, b) =>
          a.id === recommendedKeepId ? -1 : b.id === recommendedKeepId ? 1 : a.name.localeCompare(b.name)
        ),
        recommendedKeepId,
        hasDifferentNames: normalizedNames.size > 1,
      });
    }
    return result.sort((a, b) => b.sizeBytes * (b.files.length - 1) - a.sizeBytes * (a.files.length - 1));
  }, [clutterFiles, keepOverrides]);

  const totalPages = Math.max(1, Math.ceil(groups.length / GROUPS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageGroups = useMemo(() => {
    const start = (safePage - 1) * GROUPS_PER_PAGE;
    return groups.slice(start, start + GROUPS_PER_PAGE);
  }, [groups, safePage]);

  const allRedundantIds = useMemo(() => {
    const ids: string[] = [];
    for (const g of groups) {
      for (const f of g.files) {
        if (f.id !== g.recommendedKeepId) ids.push(f.id);
      }
    }
    return ids;
  }, [groups]);

  const totalReclaimableBytes = useMemo(
    () => groups.reduce((sum, g) => sum + g.sizeBytes * (g.files.length - 1), 0),
    [groups]
  );

  const executeRemoval = (ids: string[]) => {
    setConfirmAction({ ids, mode: deleteMode });
  };

  return (
    <div className="space-y-5">
      {/* Header & Deletion Strategy Bar */}
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              SHA-256 Cryptographic Duplicate Inspector
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Identifies byte-identical files across different filenames using Web Crypto SHA-256 digests ({lastScanDurationMs.toFixed(1)} ms)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              <button
                type="button"
                onClick={() => setDeleteMode('recycle')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  deleteMode === 'recycle'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Recycle Bin (Reversible)
              </button>
              <button
                type="button"
                onClick={() => setDeleteMode('secure_wipe')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  deleteMode === 'secure_wipe'
                    ? 'bg-white dark:bg-slate-700 text-[#DC2626] dark:text-red-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                3-Pass Secure Wipe
              </button>
            </div>

            <button
              type="button"
              disabled={allRedundantIds.length === 0}
              onClick={() => executeRemoval(allRedundantIds)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:pointer-events-none ${
                deleteMode === 'secure_wipe'
                  ? 'bg-[#DC2626] hover:bg-red-700'
                  : 'bg-[#0067C0] hover:bg-[#0056A3]'
              }`}
            >
              {deleteMode === 'secure_wipe' ? (
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ArchiveRestore className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                Clean {allRedundantIds.length} Duplicates ({formatBytes(totalReclaimableBytes)})
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Inline Confirmation Dialog for Recycle Bin & 3-Pass Secure Wipe */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
          className={`rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 border ${
            confirmAction.mode === 'secure_wipe'
              ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/70'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/70'
          }`}
        >
          <div className="flex items-start gap-3 max-w-2xl">
            <ShieldAlert
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                confirmAction.mode === 'secure_wipe'
                  ? 'text-[#DC2626] dark:text-red-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            />
            <div>
              <h3
                id="confirm-delete-title"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                {confirmAction.mode === 'secure_wipe'
                  ? `Confirm 3-Pass Secure Wipe (${confirmAction.ids.length} ${
                      confirmAction.ids.length === 1 ? 'file' : 'files'
                    })`
                  : `Throw ${confirmAction.ids.length} ${
                      confirmAction.ids.length === 1 ? 'file' : 'files'
                    } into the Recycle Bin?`}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {confirmAction.mode === 'secure_wipe'
                  ? 'Files will be overwritten (0x00, 0xFF, cryptographic random) and unlinked permanently. The primary SHA-256 original copy in each group remains untouched, and every action is recorded in the Ledger.'
                  : 'Selected duplicate copies will be moved out of your Desktop into the Windows Recycle Bin. You can restore them anytime from the Recycle Bin or the Action Ledger.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteDuplicates(confirmAction.ids, confirmAction.mode);
                setConfirmAction(null);
              }}
              className={`px-4 py-2 text-xs font-medium text-white rounded-lg transition-colors whitespace-nowrap ${
                confirmAction.mode === 'secure_wipe'
                  ? 'bg-[#DC2626] hover:bg-red-700'
                  : 'bg-[#0067C0] hover:bg-[#0056A3]'
              }`}
            >
              {confirmAction.mode === 'secure_wipe'
                ? 'Confirm Secure Wipe'
                : 'Move to Recycle Bin'}
            </button>
          </div>
        </div>
      )}

      {/* Duplicate Hash Groups */}
      {groups.length === 0 ? (
        <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-2">
          <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Zero SHA-256 duplicate collisions found
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            All remaining files on your Desktop have unique cryptographic SHA-256 signatures.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {pageGroups.map((group) => {
            const redundantInGroup = group.files
              .filter((f) => f.id !== group.recommendedKeepId)
              .map((f) => f.id);
            const reclaimBytes = group.sizeBytes * redundantInGroup.length;

            return (
              <section
                key={group.sha256}
                className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 min-w-0">
                    <Fingerprint className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
                    <span className="font-mono text-xs text-slate-700 dark:text-slate-200 truncate max-w-[460px]">
                      SHA-256: {group.sha256}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                      · {group.files.length} identical files · {formatBytes(group.sizeBytes)} each
                    </span>
                    {group.hasDifferentNames && (
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                        · Content match across renamed files
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => executeRemoval(redundantInGroup)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#DC2626] hover:bg-red-700 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      Remove {redundantInGroup.length} Redundant ({formatBytes(reclaimBytes)})
                    </span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {group.files.map((file) => {
                    const isKeep = file.id === group.recommendedKeepId;
                    return (
                      <div
                        key={file.id}
                        className="px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="radio"
                            name={`keep-${group.sha256}`}
                            checked={isKeep}
                            onChange={() =>
                              setKeepOverrides((prev) => ({
                                ...prev,
                                [group.sha256]: file.id,
                              }))
                            }
                            aria-label={`Keep ${file.name}`}
                            className="text-[#0067C0] focus:ring-[#0067C0]"
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {file.name}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {file.sourcePath} · Created {formatDateTime(file.createdAt)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <span
                            className={`text-xs font-medium ${
                              isKeep
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[#DC2626] dark:text-red-400'
                            }`}
                          >
                            {isKeep ? 'Keep Original' : 'Suggested Removal'}
                          </span>
                          {!isKeep && (
                            <button
                              type="button"
                              onClick={() => executeRemoval([file.id])}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors whitespace-nowrap"
                            >
                              {deleteMode === 'secure_wipe' ? 'Wipe Copy' : 'Recycle'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {groups.length > GROUPS_PER_PAGE && (
            <div className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-mono tabular-nums">
                Showing groups {(safePage - 1) * GROUPS_PER_PAGE + 1}–
                {Math.min(safePage * GROUPS_PER_PAGE, groups.length)} of {groups.length}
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
        </div>
      )}
    </div>
  );
};
