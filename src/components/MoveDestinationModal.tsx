import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderOpen,
  HardDrive,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  X,
  FolderInput,
} from 'lucide-react';
import { DesktopFile, DriveInfo, DriveLetter, SortingRules } from '../types';
import {
  buildDestinationPath,
  checkDriveSpaceGuard,
  formatBytes,
  sanitizeBaseFolder,
} from '../utils/hashAndFormat';
import { pickDestinationViaBridge } from '../utils/desktopBridge';

interface MoveDestinationModalProps {
  filesToMove: DesktopFile[];
  drives: DriveInfo[];
  rules: SortingRules;
  isDesktopBridge?: boolean;
  onCancel: () => void;
  onConfirmMove: (params: {
    destinationDrive: DriveLetter;
    baseFolder: string;
    saveAsDefault: boolean;
    promptNextTime: boolean;
  }) => void;
}

const PRESET_FOLDERS = [
  'OrganizedDesktop',
  'Documents\\SortedDesktop',
  'Work\\DesktopArchive',
  'Backups\\DesktopCleanup',
];

export const MoveDestinationModal: React.FC<MoveDestinationModalProps> = ({
  filesToMove,
  drives,
  rules,
  isDesktopBridge = false,
  onCancel,
  onConfirmMove,
}) => {
  const [selectedDrive, setSelectedDrive] = useState<DriveLetter>(() => {
    if (drives.some((d) => d.letter === rules.destinationDrive)) {
      return rules.destinationDrive;
    }
    return drives[0]?.letter || rules.destinationDrive;
  });
  const [folderPath, setFolderPath] = useState<string>(rules.baseFolder);
  const [saveAsDefault, setSaveAsDefault] = useState<boolean>(true);
  const [promptNextTime, setPromptNextTime] = useState<boolean>(
    rules.promptForDestinationBeforeMove
  );
  const [browseNotice, setBrowseNotice] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  const sanitizedFolder = useMemo(() => sanitizeBaseFolder(folderPath), [folderPath]);
  const hasSanitizedDiff = folderPath.trim().length > 0 && sanitizedFolder !== folderPath.trim();

  const totalBytes = useMemo(
    () => filesToMove.reduce((sum, f) => sum + f.sizeBytes, 0),
    [filesToMove]
  );

  const activeDrive = useMemo(
    () => drives.find((d) => d.letter === selectedDrive) || drives[0],
    [drives, selectedDrive]
  );

  const spaceGuard = useMemo(
    () => checkDriveSpaceGuard(activeDrive, totalBytes, rules.safetyMarginPercent),
    [activeDrive, totalBytes, rules.safetyMarginPercent]
  );

  const previewRules: SortingRules = useMemo(
    () => ({
      ...rules,
      destinationDrive: selectedDrive,
      baseFolder: sanitizedFolder,
    }),
    [rules, selectedDrive, sanitizedFolder]
  );

  const samplePath = useMemo(() => {
    if (filesToMove.length === 0) return '';
    return buildDestinationPath(filesToMove[0], previewRules);
  }, [filesToMove, previewRules]);

  const handleBrowseLocalDirectory = async () => {
    setBrowseNotice(null);
    if (isDesktopBridge) {
      try {
        const picked = await pickDestinationViaBridge();
        if (!picked.cancelled && picked.destinationDrive && picked.baseFolder) {
          setSelectedDrive(picked.destinationDrive);
          setFolderPath(picked.baseFolder);
          setBrowseNotice(`Selected Windows folder: ${picked.destinationDrive}\\${picked.baseFolder}`);
        }
      } catch (err) {
        setBrowseNotice(err instanceof Error ? err.message : 'Could not open Windows folder dialog.');
      }
      return;
    }

    const picker = (window as unknown as { showDirectoryPicker?: (opts?: { mode?: string }) => Promise<{ name: string }> }).showDirectoryPicker;
    if (typeof picker !== 'function') {
      setBrowseNotice(
        'Native folder picker is unavailable in this browser. Enter any folder path below or choose a preset.'
      );
      return;
    }
    try {
      const dirHandle = await picker({ mode: 'readwrite' });
      if (dirHandle?.name) {
        setFolderPath(sanitizeBaseFolder(dirHandle.name));
        setBrowseNotice(`Selected folder "${dirHandle.name}".`);
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') return;
      setBrowseNotice(
        'Browser iframe restricts native folder picker; type or pick a destination folder path below.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-dest-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-xl bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FolderInput className="w-5 h-5 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
            <div>
              <h2
                id="move-dest-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Choose Where to Move Scanned Files
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {filesToMove.length} {filesToMove.length === 1 ? 'file' : 'files'} ·{' '}
                {formatBytes(totalBytes)} ready to move
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close destination prompt"
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Destination Drive Selector */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Destination Drive
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {drives.map((d) => {
                const free = formatBytes(Math.max(0, d.totalBytes - d.usedBytes));
                const isSelected = d.letter === selectedDrive;
                return (
                  <button
                    key={d.letter}
                    type="button"
                    onClick={() => setSelectedDrive(d.letter)}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      isSelected
                        ? 'border-[#0067C0] bg-[#0067C0]/8 dark:bg-[#0067C0]/15 text-slate-900 dark:text-slate-100'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <HardDrive className="w-3.5 h-3.5 shrink-0" />
                        <span>{d.letter}</span>
                      </span>
                      {d.exemptFromSpaceCheck && (
                        <span className="text-[10px] font-sans font-normal text-slate-500">
                          Exempt
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 truncate">
                      {free} free
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Destination Folder Input + Browse */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="dest-folder-input"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Destination Folder Path
              </label>
              <button
                type="button"
                onClick={handleBrowseLocalDirectory}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#0067C0] dark:text-[#60A5FA] hover:bg-[#0067C0]/10 rounded-md transition-colors whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Browse Folder...</span>
              </button>
            </div>

            <div className="flex items-center">
              <span className="px-3 py-2 text-xs font-mono bg-slate-100 dark:bg-slate-800 border border-r-0 border-slate-200 dark:border-slate-700 rounded-l-lg text-slate-600 dark:text-slate-300 select-none">
                {selectedDrive}\
              </span>
              <input
                id="dest-folder-input"
                type="text"
                value={folderPath}
                onChange={(e) => setFolderPath(e.target.value)}
                placeholder="OrganizedDesktop"
                className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-r-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
              />
            </div>

            {hasSanitizedDiff && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 font-mono">
                Illegal path characters normalized to: {sanitizedFolder}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_FOLDERS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFolderPath(preset)}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded-md border transition-colors whitespace-nowrap ${
                    sanitizedFolder === preset
                      ? 'border-[#0067C0] bg-[#0067C0]/10 text-[#0067C0] dark:text-[#60A5FA]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            {browseNotice && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {browseNotice}
              </p>
            )}
          </div>

          {/* Live Path Preview */}
          {samplePath && (
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Example Destination Path ({filesToMove[0].name})
              </div>
              <div className="text-xs font-mono text-[#0067C0] dark:text-[#60A5FA] break-all">
                {samplePath}
              </div>
            </div>
          )}

          {/* Free Space Guard Status */}
          <div
            className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border text-xs ${
              spaceGuard.exempt
                ? 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                : spaceGuard.allowed
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                  : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/60 text-[#DC2626] dark:text-red-300'
            }`}
          >
            {spaceGuard.exempt ? (
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
            ) : spaceGuard.allowed ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{spaceGuard.reason}</span>
          </div>

          {/* Prompt & Default Checkboxes */}
          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={saveAsDefault}
                onChange={(e) => setSaveAsDefault(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
              />
              <span>Save this drive &amp; folder as my default destination</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={promptNextTime}
                onChange={(e) => setPromptNextTime(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
              />
              <span>Always ask me where to move before organizing files</span>
            </label>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirmMove({
                destinationDrive: selectedDrive,
                baseFolder: sanitizedFolder,
                saveAsDefault,
                promptNextTime,
              })
            }
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0067C0] hover:bg-[#0056A3] rounded-lg transition-colors whitespace-nowrap"
          >
            {spaceGuard.allowed ? `Confirm & Move ${filesToMove.length} Files` : 'Attempt Move (Space Guard Check)'}
          </button>
        </div>
      </div>
    </div>
  );
};
