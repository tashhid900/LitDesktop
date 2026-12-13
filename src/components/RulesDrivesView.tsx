import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  HardDrive,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import {
  DateBasis,
  DateFormatPattern,
  DriveInfo,
  DriveLetter,
  FileCategory,
  SortingRules,
} from '../types';
import {
  buildDestinationPath,
  checkDriveSpaceGuard,
  formatBytes,
  generateWin11PowerShellScript,
} from '../utils/hashAndFormat';

interface RulesDrivesViewProps {
  rules: SortingRules;
  drives: DriveInfo[];
  pendingBatchBytes: number;
  onUpdateRules: (patch: Partial<SortingRules>) => void;
  onUpdateDriveUsage: (letter: DriveLetter, usedBytes: number) => void;
}

const SAMPLE_PREVIEW_FILE = {
  id: 'preview',
  name: 'Q3_Financial_Summary.pdf',
  extension: 'pdf',
  category: 'Documents' as FileCategory,
  sizeBytes: 4_820_480,
  createdAt: '2026-10-14T09:15:00-08:00',
  modifiedAt: '2026-11-12T16:40:00-08:00',
  sourcePath: 'C:\\Users\\Alex\\Desktop\\Q3_Financial_Summary.pdf',
  sha256: '4f8a91c2b7e30d55a1983d2e4c6b7a80',
  hashDurationMs: 0.4,
  status: 'clutter' as const,
};

const EDITABLE_CATEGORIES: FileCategory[] = [
  'Documents',
  'Images',
  'Archives',
  'Installers',
  'Code',
  'Media',
  'Folders',
  'Other',
];

export const RulesDrivesView: React.FC<RulesDrivesViewProps> = ({
  rules,
  drives,
  pendingBatchBytes,
  onUpdateRules,
  onUpdateDriveUsage,
}) => {
  const [copiedScript, setCopiedScript] = useState(false);

  const previewPath = useMemo(
    () => buildDestinationPath(SAMPLE_PREVIEW_FILE, rules),
    [rules]
  );

  const powershellScript = useMemo(
    () => generateWin11PowerShellScript(rules),
    [rules]
  );

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(powershellScript);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // Fallback handled silently
    }
  };

  const handleDownloadScript = () => {
    const blob = new Blob([powershellScript], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'LitDesktop_Win11_Organizer.ps1';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Customizable Date Sorting Rules */}
        <section className="lg:col-span-7 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Customizable Date &amp; Folder Sorting Rules
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Define exact date hierarchies, timestamp criteria, and category folder names
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Root Archive Folder Name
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
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Date Folder Hierarchy
              </span>
              <select
                value={rules.datePattern}
                onChange={(e) =>
                  onUpdateRules({ datePattern: e.target.value as DateFormatPattern })
                }
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
              >
                <option value="YYYY/MM-Month">YYYY \ MM-Month (2026\11-November)</option>
                <option value="YYYY/YYYY-MM-DD">YYYY \ YYYY-MM-DD (Daily)</option>
                <option value="YYYY/Quarter">YYYY \ Q1..Q4 (Quarterly)</option>
                <option value="YYYY">YYYY (Annual)</option>
                <option value="Category/YYYY-MM">Category \ YYYY-MM (Type-first)</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Date Timestamp Basis
              </span>
              <select
                value={rules.dateBasis}
                onChange={(e) => onUpdateRules({ dateBasis: e.target.value as DateBasis })}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
              >
                <option value="modifiedAt">Last Modified Date (Recommended)</option>
                <option value="createdAt">File Creation Date</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Minimum File Age Before Move ({rules.minAgeDays} days)
              </span>
              <input
                type="range"
                min={0}
                max={60}
                step={1}
                value={rules.minAgeDays}
                onChange={(e) => onUpdateRules({ minAgeDays: Number(e.target.value) })}
                className="w-full accent-[#0067C0] mt-2"
              />
            </label>
          </div>

          <div className="pt-2 space-y-3">
            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Append File Category Subfolder
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Groups files into Documents, Pictures, Installers, etc. inside each date folder
                </div>
              </div>
              <input
                type="checkbox"
                checked={rules.includeCategorySubfolder}
                disabled={rules.datePattern === 'Category/YYYY-MM'}
                onChange={(e) =>
                  onUpdateRules({ includeCategorySubfolder: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Preserve Desktop Shortcuts (.lnk, .url)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Keeps pinned application launchers on your Windows 11 Desktop background
                </div>
              </div>
              <input
                type="checkbox"
                checked={rules.preserveShortcuts}
                onChange={(e) => onUpdateRules({ preserveShortcuts: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Ask Where to Move Before Organizing
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Prompts you to confirm or change the destination drive &amp; folder prior to moving files
                </div>
              </div>
              <input
                type="checkbox"
                checked={rules.promptForDestinationBeforeMove}
                onChange={(e) =>
                  onUpdateRules({ promptForDestinationBeforeMove: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
              />
            </label>
          </div>

          {/* Live Output Path Preview */}
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Live Output Path Preview
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
              From: {SAMPLE_PREVIEW_FILE.sourcePath}
            </div>
            <div className="text-xs font-mono font-medium text-[#0067C0] dark:text-[#60A5FA] break-all">
              To: {previewPath}
            </div>
          </div>

          {/* Custom Category Folder Names */}
          <div className="pt-2">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2.5">
              Category Subfolder Mapping
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {EDITABLE_CATEGORIES.map((cat) => (
                <label key={cat} className="block">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {cat}
                  </span>
                  <input
                    type="text"
                    value={rules.categoryOverrides[cat]}
                    onChange={(e) =>
                      onUpdateRules({
                        categoryOverrides: {
                          ...rules.categoryOverrides,
                          [cat]: e.target.value,
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
                  />
                </label>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Non-C: Drive Free Space Guard & Simulator */}
        <section className="lg:col-span-5 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Destination Drive Space Guard
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Verifies available headroom on destination drives before moving files. C: drive is explicitly exempt.
            </p>
          </div>

          <label className="block">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              <span>Minimum Free Space Safety Buffer</span>
              <span className="font-mono tabular-nums">{rules.safetyMarginPercent}%</span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={rules.safetyMarginPercent}
              onChange={(e) => onUpdateRules({ safetyMarginPercent: Number(e.target.value) })}
              className="w-full accent-[#0067C0]"
            />
          </label>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {drives.map((drive) => {
              const isSelected = rules.destinationDrive === drive.letter;
              const guard = checkDriveSpaceGuard(
                drive,
                pendingBatchBytes,
                rules.safetyMarginPercent
              );
              const usedPct = Math.round((drive.usedBytes / drive.totalBytes) * 100);

              return (
                <div key={drive.letter} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onUpdateRules({ destinationDrive: drive.letter })}
                      className="flex items-center gap-2.5 text-left min-w-0"
                    >
                      <input
                        type="radio"
                        name="active-dest-drive"
                        checked={isSelected}
                        onChange={() => onUpdateRules({ destinationDrive: drive.letter })}
                        className="text-[#0067C0] focus:ring-[#0067C0]"
                      />
                      <HardDrive className="w-4 h-4 text-slate-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          <span className="font-mono">{drive.letter}</span> {drive.label}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {drive.fileSystem} · {formatBytes(guard.freeBytes)} free of{' '}
                          {formatBytes(drive.totalBytes)}
                        </div>
                      </div>
                    </button>

                    <div className="text-right shrink-0">
                      {drive.exemptFromSpaceCheck ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                          <span>Exempt</span>
                        </span>
                      ) : guard.allowed ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Pass</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#DC2626] dark:text-red-400">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Blocked</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {!drive.exemptFromSpaceCheck ? (
                    <div className="pl-6 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Simulate drive fill level</span>
                        <span className="font-mono tabular-nums">{usedPct}% used</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={99}
                        step={1}
                        value={usedPct}
                        aria-label={`Simulate usage for drive ${drive.letter}`}
                        onChange={(e) => {
                          const pct = Number(e.target.value);
                          onUpdateDriveUsage(
                            drive.letter,
                            Math.round((drive.totalBytes * pct) / 100)
                          );
                        }}
                        className="w-full accent-[#0067C0]"
                      />
                    </div>
                  ) : (
                    <div className="pl-6 text-[11px] text-slate-500 dark:text-slate-400">
                      System drive C: is intentionally excluded from pre-flight free-space blocking.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Native Windows 11 PowerShell Companion Script */}
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Windows 11 PowerShell Companion Script (.ps1)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generated directly from your active date rules, SHA-256 hash deduplicator, and non-C: drive space guard
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedScript ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Script</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadScript}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#0056A3] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .ps1</span>
            </button>
          </div>
        </div>

        <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-[11.5px] font-mono overflow-x-auto leading-relaxed max-h-72">
          <code>{powershellScript}</code>
        </pre>
      </section>
    </div>
  );
};
