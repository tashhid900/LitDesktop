import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  CheckCircle2,
  ShieldCheck,
  FileCode2,
  Terminal,
} from 'lucide-react';
import { SortingRules } from '../types';
import {
  InstallerOptions,
  buildZipArchive,
  getInstallerBundleContents,
} from '../utils/win11InstallerBuilder';
import { formatBytes } from '../utils/hashAndFormat';
import { LitJointIcon } from './LitJointIcon';

interface InstallerViewProps {
  rules: SortingRules;
  onDownloadComplete: (fileName: string) => void;
}

export const InstallerView: React.FC<InstallerViewProps> = ({
  rules,
  onDownloadComplete,
}) => {
  const [options, setOptions] = useState<InstallerOptions>({
    createStartMenuShortcut: true,
    createDesktopShortcut: true,
    enableScheduledSweep: false,
    sweepIntervalMinutes: 60,
    launchAfterInstall: true,
  });

  const [desktopUiHtml, setDesktopUiHtml] = useState<string | undefined>(undefined);

  useEffect(() => {
    let active = true;
    fetch('/api/installer/ui-bundle.html', { cache: 'no-store' })
      .then((res) => (res.ok ? res.text() : ''))
      .then((html) => {
        if (active && html && html.includes('<!doctype html')) {
          setDesktopUiHtml(html);
        }
      })
      .catch(() => {
        // Fallback silently if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const bundleFiles = useMemo(
    () => getInstallerBundleContents(rules, options, desktopUiHtml),
    [rules, options, desktopUiHtml]
  );

  const [selectedFileName, setSelectedFileName] = useState<string>('LitDesktop/Install_LitDesktop.ps1');

  const selectedFile = useMemo(
    () => bundleFiles.find((f) => f.name === selectedFileName) || bundleFiles[0],
    [bundleFiles, selectedFileName]
  );

  const totalZipPayloadBytes = useMemo(
    () => bundleFiles.reduce((sum, f) => sum + f.sizeBytes, 0),
    [bundleFiles]
  );

  const handleDownloadInstallerZip = () => {
    const zipBlob = buildZipArchive(
      bundleFiles.map((f) => ({
        name: f.name,
        content: f.content,
        binaryBytes: f.binaryBytes,
      }))
    );
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'LitDesktop_Win11_Installer.zip';
    a.click();
    URL.revokeObjectURL(url);
    onDownloadComplete('LitDesktop_Win11_Installer.zip');
  };

  const handleDownloadStandaloneApp = () => {
    const appFile = bundleFiles.find((f) => f.name.endsWith('LitDesktop_App.ps1'));
    if (!appFile) return;
    const blob = new Blob([appFile.content.replace(/\r?\n/g, '\r\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'LitDesktop_App.ps1';
    a.click();
    URL.revokeObjectURL(url);
    onDownloadComplete('LitDesktop_App.ps1');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Installer Options & Package Inspector */}
        <section className="lg:col-span-7 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Personal Windows 11 Installer Configuration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Builds a self-contained Windows 11 installation package using built-in .NET WPF, SHA-256, and DriveInfo APIs—no third-party runtimes or admin rights needed.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Create Start Menu Shortcut
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Adds LitDesktop to Windows 11 Start Menu Programs
                </div>
              </div>
              <input
                type="checkbox"
                checked={options.createStartMenuShortcut}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    createStartMenuShortcut: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Create Desktop Shortcut
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Places a pinned .lnk launcher on your Desktop (automatically preserved during cleanups)
                </div>
              </div>
              <input
                type="checkbox"
                checked={options.createDesktopShortcut}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    createDesktopShortcut: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Register Background Task Scheduler Sweep
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Runs silent desktop cleanup automatically on your chosen interval
                </div>
              </div>
              <input
                type="checkbox"
                checked={options.enableScheduledSweep}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    enableScheduledSweep: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
              />
            </label>

            {options.enableScheduledSweep && (
              <div className="pl-4 pt-1 pb-2">
                <label className="block max-w-xs">
                  <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Background Sweep Cadence
                  </span>
                  <select
                    value={options.sweepIntervalMinutes}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        sweepIntervalMinutes: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
                  >
                    <option value={15}>Every 15 minutes</option>
                    <option value={30}>Every 30 minutes</option>
                    <option value={60}>Every 1 hour</option>
                    <option value={360}>Every 6 hours</option>
                    <option value={1440}>Once daily (24 hours)</option>
                  </select>
                </label>
              </div>
            )}

            <label className="flex items-center justify-between gap-4 py-1.5 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Launch Native GUI Immediately After Install
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Opens the Windows 11 WPF window as soon as installation finishes
                </div>
              </div>
              <input
                type="checkbox"
                checked={options.launchAfterInstall}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    launchAfterInstall: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0067C0] focus:ring-[#0067C0]"
              />
            </label>
          </div>

          {/* Bundle File Contents */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Included Installer Bundle Files ({bundleFiles.length})
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {formatBytes(totalZipPayloadBytes)} total
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              {bundleFiles.map((file) => {
                const isActive = file.name === selectedFile.name;
                return (
                  <button
                    key={file.name}
                    type="button"
                    onClick={() => setSelectedFileName(file.name)}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-4 text-left text-xs transition-colors ${
                      isActive
                        ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                        : 'bg-white dark:bg-[#161F30] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileCode2 className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-mono font-medium truncate">{file.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {file.description}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {formatBytes(file.sizeBytes)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Download Card & Quick Install Guide */}
        <section className="lg:col-span-5 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <LitJointIcon className="w-8 h-8 shrink-0" animated={false} />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Download Windows 11 Package
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pre-configured with your active rules and safe-space guard settings
              </p>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Install Location</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">
                %LocalAppData%\LitDesktop
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Target Archive</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">
                {rules.destinationDrive}\{rules.baseFolder}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Date Hierarchy</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">
                {rules.datePattern}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Drive Space Guard</span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400">
                {rules.safetyMarginPercent}% buffer (C: exempt)
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleDownloadInstallerZip}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0067C0] hover:bg-[#0056A3] rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Download Windows 11 Installer (.zip)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadStandaloneApp}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Terminal className="w-3.5 h-3.5 shrink-0" />
              <span>Download Standalone WPF App Only (.ps1)</span>
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              How to install on your Windows 11 PC
            </h3>
            <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                <span>
                  Right-click <span className="font-mono">LitDesktop_Win11_Installer.zip</span> and choose{' '}
                  <span className="font-medium">Extract All...</span>
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                <span>
                  Open the extracted <span className="font-mono">LitDesktop</span> folder and double-click{' '}
                  <span className="font-mono">Install_LitDesktop.cmd</span>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  If Windows SmartScreen prompts for an unsigned local script, click{' '}
                  <span className="font-medium">More info</span> → <span className="font-medium">Run anyway</span>. You can inspect every line of source code below before running.
                </span>
              </li>
            </ol>
          </div>
        </section>
      </div>

      {/* Live Source Code Preview for Transparency */}
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono">
              {selectedFile.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedFile.description}
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
            {formatBytes(selectedFile.sizeBytes)}
          </span>
        </div>

        <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-[11.5px] font-mono overflow-x-auto leading-relaxed max-h-80">
          <code>
            {selectedFile.content.length > 24000
              ? `${selectedFile.content.slice(0, 6000)}\n\n... [Self-contained LitDesktop React UI bundle: ${formatBytes(selectedFile.sizeBytes)} total — included in ZIP] ...`
              : selectedFile.content}
          </code>
        </pre>
      </section>
    </div>
  );
};
