import React from 'react';
import { motion } from 'motion/react';
import {
  LayoutDashboard,
  FolderSearch,
  CopyCheck,
  SlidersHorizontal,
  ScrollText,
  HardDrive,
  Package,
  Gauge,
  Bot,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { DriveInfo, NavTab, SortingRules } from '../types';
import { formatBytes } from '../utils/hashAndFormat';
import { LitJointIcon } from './LitJointIcon';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  clutterCount: number;
  duplicateCount: number;
  ledgerCount: number;
  rules: SortingRules;
  activeDrive: DriveInfo;
  introEnabled: boolean;
  onToggleIntro: () => void;
  onReplayIntro: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  clutterCount,
  duplicateCount,
  ledgerCount,
  rules,
  activeDrive,
  introEnabled,
  onToggleIntro,
  onReplayIntro,
}) => {
  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'scanner', label: 'Desktop Scan', icon: FolderSearch, count: clutterCount },
    { id: 'duplicates', label: 'Duplicates', icon: CopyCheck, count: duplicateCount },
    { id: 'rules', label: 'Rules & Drives', icon: SlidersHorizontal },
    { id: 'ledger', label: 'Action Ledger', icon: ScrollText, count: ledgerCount },
    { id: 'assistant', label: 'AI Assistant', icon: Bot },
    { id: 'installer', label: 'Win11 Installer', icon: Package },
    { id: 'benchmark', label: 'Stress & Audit', icon: Gauge },
  ];

  const freeBytes = Math.max(0, activeDrive.totalBytes - activeDrive.usedBytes);
  const usedPercent = activeDrive.totalBytes > 0
    ? Math.min(100, (activeDrive.usedBytes / activeDrive.totalBytes) * 100)
    : 0;

  return (
    <aside className="w-[248px] shrink-0 border-r border-slate-200 dark:border-slate-800 bg-[#F9FAFB] dark:bg-[#111827] flex flex-col justify-between select-none">
      <div className="p-4">
        <div className="px-2 py-2.5 mb-4 flex items-center gap-3">
          <LitJointIcon className="w-9 h-9 shrink-0" animated />
          <div className="min-w-0">
            <div className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100 font-display whitespace-nowrap">
              LitDesktop
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap truncate">
              Windows 11 Utility
            </div>
          </div>
        </div>

        <nav aria-label="Primary workspaces" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.14 }}
                onClick={() => onSelectTab(item.id)}
                className={`relative w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0067C0] ${
                  isActive
                    ? 'text-[#0067C0] dark:text-[#60A5FA]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebarActiveHighlight"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <motion.span
                    animate={isActive ? { scale: [1, 1.15, 1], rotate: [0, -6, 0] } : { scale: 1, rotate: 0 }}
                    transition={{ duration: 0.25 }}
                    className="inline-flex shrink-0"
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                  </motion.span>
                  <span className="whitespace-nowrap truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="relative z-10 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {item.count.toLocaleString()}
                  </span>
                )}
              </motion.button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
              <span>Target {rules.destinationDrive}</span>
            </span>
            <span className="font-mono tabular-nums whitespace-nowrap">
              {formatBytes(freeBytes)} free
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-sm overflow-hidden">
            <motion.div
              className={`h-full ${
                activeDrive.exemptFromSpaceCheck
                  ? 'bg-slate-500 dark:bg-slate-400'
                  : usedPercent > 90
                    ? 'bg-[#DC2626]'
                    : 'bg-[#0067C0] dark:bg-[#60A5FA]'
              }`}
              initial={false}
              animate={{ width: `${usedPercent.toFixed(1)}%` }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            />
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {activeDrive.exemptFromSpaceCheck
              ? 'C: drive exempt from space guard'
              : `Space guard active (${rules.safetyMarginPercent}% min buffer)`}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap truncate">
              Desktop Intro
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {introEnabled && (
              <button
                type="button"
                onClick={onReplayIntro}
                title="Replay Windows Desktop Landing"
                aria-label="Replay Windows Desktop Landing"
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={introEnabled}
              onClick={onToggleIntro}
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                introEnabled
                  ? 'bg-orange-500/15 border-orange-500/40 text-orange-700 dark:text-orange-300'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              <span>{introEnabled ? 'On' : 'Off'}</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
