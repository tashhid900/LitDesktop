import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CopyCheck,
  FolderKanban,
  FolderSearch,
  Gauge,
  LayoutDashboard,
  Monitor,
  Package,
  Pin,
  PinOff,
  Play,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DesktopFile, NavTab, SortingRules } from '../types';
import { buildDestinationPath, formatBytes, formatShortHash } from '../utils/hashAndFormat';
import { LitJointIcon } from './LitJointIcon';

const SLOT_STORAGE_KEY = 'litdesktop_slot_map_v1';
const SLOT_W = 104;
const SLOT_H = 106;
const PAD_X = 16;
const PAD_Y = 14;

export type DesktopNodeKind = 'system' | 'app' | 'organize' | 'file';

export interface DesktopSlotItem {
  id: string;
  kind: DesktopNodeKind;
  label: string;
  appTab?: NavTab;
  file?: DesktopFile;
  defaultSlot: number;
  messyX: number; // % of viewport
  messyY: number; // % of viewport
  messyTilt: number; // deg
}

interface SlottedDesktopCanvasProps {
  files: DesktopFile[];
  rules: SortingRules;
  clutterCount: number;
  duplicateCount: number;
  eligibleIds: string[];
  isMessyLanding: boolean;
  onLightClick: () => void;
  onOpenAppTab: (tab: NavTab) => void;
  onAutoOrganize: (fileIds?: string[]) => void;
  onToggleFileDecision: (fileId: string, decision: 'move' | 'leave') => void;
  onRescanDesktop: () => void;
}

const APP_SHORTCUTS: Array<{
  id: string;
  tab: NavTab;
  label: string;
  slot: number;
  messyX: number;
  messyY: number;
  messyTilt: number;
}> = [
  { id: 'app-dashboard', tab: 'dashboard', label: 'Dashboard', slot: 2, messyX: 22, messyY: 14, messyTilt: -6 },
  { id: 'app-scanner', tab: 'scanner', label: 'Desktop Scan', slot: 3, messyX: 35, messyY: 8, messyTilt: 5 },
  { id: 'app-duplicates', tab: 'duplicates', label: 'Duplicates', slot: 4, messyX: 48, messyY: 16, messyTilt: -4 },
  { id: 'app-rules', tab: 'rules', label: 'Rules & Drives', slot: 5, messyX: 64, messyY: 9, messyTilt: 7 },
  { id: 'app-ledger', tab: 'ledger', label: 'Action Ledger', slot: 6, messyX: 77, messyY: 15, messyTilt: -5 },
  { id: 'app-installer', tab: 'installer', label: 'Win11 Installer', slot: 7, messyX: 88, messyY: 10, messyTilt: 4 },
  { id: 'app-assistant', tab: 'assistant', label: 'AI Assistant', slot: 8, messyX: 14, messyY: 31, messyTilt: 6 },
  { id: 'app-benchmark', tab: 'benchmark', label: 'Stress & Audit', slot: 9, messyX: 86, messyY: 33, messyTilt: -7 },
];

// Chaotic coordinates spread around the entire desktop while leaving the lower-center trigger readable
const MESSY_COORDS: Array<{ x: number; y: number; tilt: number }> = [
  { x: 11, y: 18, tilt: -9 },
  { x: 26, y: 26, tilt: 7 },
  { x: 40, y: 22, tilt: -5 },
  { x: 56, y: 24, tilt: 8 },
  { x: 71, y: 21, tilt: -10 },
  { x: 83, y: 24, tilt: 6 },
  { x: 7, y: 42, tilt: 11 },
  { x: 19, y: 46, tilt: -7 },
  { x: 31, y: 38, tilt: 5 },
  { x: 68, y: 39, tilt: -8 },
  { x: 79, y: 44, tilt: 9 },
  { x: 91, y: 46, tilt: -6 },
  { x: 10, y: 60, tilt: -11 },
  { x: 23, y: 64, tilt: 8 },
  { x: 34, y: 54, tilt: -4 },
  { x: 67, y: 56, tilt: 7 },
  { x: 77, y: 63, tilt: -9 },
  { x: 89, y: 61, tilt: 5 },
  { x: 14, y: 76, tilt: 6 },
  { x: 27, y: 78, tilt: -8 },
  { x: 73, y: 76, tilt: 10 },
  { x: 86, y: 77, tilt: -6 },
  { x: 45, y: 36, tilt: 6 },
  { x: 55, y: 38, tilt: -7 },
  { x: 17, y: 8, tilt: 8 },
  { x: 51, y: 7, tilt: -6 },
  { x: 75, y: 8, tilt: 9 },
  { x: 92, y: 21, tilt: -8 },
  { x: 6, y: 72, tilt: 9 },
  { x: 92, y: 71, tilt: -10 },
];

function loadSavedSlotMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SLOT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveSlotMap(map: Record<string, number>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SLOT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

const FileCategoryGlyph: React.FC<{ file: DesktopFile }> = ({ file }) => {
  if (file.isFolder || file.category === 'Folders') {
    return (
      <svg viewBox="0 0 40 40" className="w-10 h-10 drop-shadow-md" aria-hidden="true">
        <path d="M4 10a3 3 0 0 1 3-3h9l3 3h14a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V10z" fill="#FBBF24" />
        <path d="M4 14h32v17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V14z" fill="#F59E0B" />
      </svg>
    );
  }
  if (file.category === 'Archives') {
    return (
      <svg viewBox="0 0 40 40" className="w-10 h-10 drop-shadow-md" aria-hidden="true">
        <rect x="8" y="4" width="24" height="32" rx="3" fill="#A855F7" />
        <rect x="17" y="4" width="6" height="32" fill="#FDE047" opacity="0.88" />
        <rect x="15" y="14" width="10" height="8" rx="1.5" fill="#1E1B4B" />
      </svg>
    );
  }
  if (file.category === 'Media') {
    return (
      <svg viewBox="0 0 40 40" className="w-10 h-10 drop-shadow-md" aria-hidden="true">
        <rect x="6" y="7" width="28" height="26" rx="4" fill="#EC4899" />
        <polygon points="17,14 27,20 17,26" fill="#FFFFFF" />
      </svg>
    );
  }
  if (file.category === 'Images') {
    return (
      <svg viewBox="0 0 40 40" className="w-10 h-10 drop-shadow-md" aria-hidden="true">
        <rect x="6" y="7" width="28" height="26" rx="3" fill="#0EA5E9" />
        <circle cx="14" cy="15" r="3" fill="#FEF08A" />
        <polygon points="8,31 18,20 25,27 29,23 33,31" fill="#E0F2FE" />
      </svg>
    );
  }
  if (file.category === 'Installers') {
    return (
      <svg viewBox="0 0 40 40" className="w-10 h-10 drop-shadow-md" aria-hidden="true">
        <rect x="6" y="6" width="28" height="28" rx="4" fill="#2563EB" />
        <rect x="11" y="11" width="8" height="8" rx="1" fill="#93C5FD" />
        <rect x="21" y="11" width="8" height="8" rx="1" fill="#FFFFFF" />
        <rect x="11" y="21" width="18" height="8" rx="1" fill="#60A5FA" />
      </svg>
    );
  }
  if (file.category === 'Code') {
    return (
      <svg viewBox="0 0 40 40" className="w-10 h-10 drop-shadow-md" aria-hidden="true">
        <rect x="7" y="5" width="26" height="30" rx="3" fill="#0F766E" />
        <path d="M15 16l-4 4 4 4M25 16l4 4-4 4" stroke="#CCFBF1" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (file.category === 'Shortcuts') {
    return (
      <svg viewBox="0 0 40 40" className="w-10 h-10 drop-shadow-md" aria-hidden="true">
        <rect x="7" y="6" width="26" height="28" rx="4" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.5" />
        <path d="M13 26l11-11M17 15h7v7" stroke="#38BDF8" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" className="w-10 h-10 drop-shadow-md" aria-hidden="true">
      <path d="M9 5h15l7 7v23a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="#F8FAFC" />
      <path d="M24 5v7h7" fill="#CBD5E1" />
      <rect x="12" y="18" width="14" height="2.5" rx="1" fill="#EF4444" />
      <rect x="12" y="23" width="11" height="2.5" rx="1" fill="#64748B" />
    </svg>
  );
};

const AppModuleGlyph: React.FC<{ tab: NavTab }> = ({ tab }) => {
  const iconProps = { className: 'w-5 h-5 text-white' };
  const toneMap: Record<NavTab, string> = {
    dashboard: 'from-sky-500 to-blue-700 border-sky-300/40',
    scanner: 'from-amber-500 to-orange-600 border-amber-300/40',
    duplicates: 'from-violet-500 to-indigo-700 border-violet-300/40',
    rules: 'from-teal-500 to-emerald-700 border-teal-300/40',
    ledger: 'from-slate-600 to-slate-800 border-slate-400/40',
    installer: 'from-blue-600 to-indigo-800 border-blue-300/40',
    assistant: 'from-fuchsia-500 to-purple-700 border-fuchsia-300/40',
    benchmark: 'from-rose-500 to-red-700 border-rose-300/40',
  };

  const IconComp =
    tab === 'dashboard'
      ? LayoutDashboard
      : tab === 'scanner'
        ? FolderSearch
        : tab === 'duplicates'
          ? CopyCheck
          : tab === 'rules'
            ? SlidersHorizontal
            : tab === 'ledger'
              ? ScrollText
              : tab === 'installer'
                ? Package
                : tab === 'assistant'
                  ? Bot
                  : Gauge;

  return (
    <div
      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${toneMap[tab]} border flex items-center justify-center shadow-lg`}
    >
      <IconComp {...iconProps} />
    </div>
  );
};

export const SlottedDesktopCanvas: React.FC<SlottedDesktopCanvasProps> = ({
  files,
  rules,
  clutterCount,
  duplicateCount,
  eligibleIds,
  isMessyLanding,
  onLightClick,
  onOpenAppTab,
  onAutoOrganize,
  onToggleFileDecision,
  onRescanDesktop,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [bounds, setBounds] = useState({ width: 1280, height: 720 });
  const [slotMap, setSlotMap] = useState<Record<string, number>>(() => loadSavedSlotMap());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [morphingFromMessy, setMorphingFromMessy] = useState(false);

  const [dragState, setDragState] = useState<{
    id: string;
    sourceSlot: number;
    originX: number;
    originY: number;
    startClientX: number;
    startClientY: number;
    dx: number;
    dy: number;
    moved: boolean;
    hoverSlot: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBounds({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gridMetrics = useMemo(() => {
    const cols = Math.max(4, Math.floor((bounds.width - PAD_X * 2) / SLOT_W));
    const rows = Math.max(4, Math.floor((bounds.height - PAD_Y * 2) / SLOT_H));
    const totalSlots = cols * rows;
    return { cols, rows, totalSlots };
  }, [bounds]);

  // Build unified desktop items (System icons + LitDesktop modules + Desktop clutter files/folders)
  const items = useMemo<DesktopSlotItem[]>(() => {
    const base: DesktopSlotItem[] = [
      {
        id: 'sys-this-pc',
        kind: 'system',
        label: 'This PC',
        defaultSlot: 0,
        messyX: 5,
        messyY: 8,
        messyTilt: 0,
      },
      {
        id: 'sys-recycle-bin',
        kind: 'system',
        label: 'Recycle Bin',
        defaultSlot: 1,
        messyX: 5,
        messyY: 22,
        messyTilt: 0,
      },
      ...APP_SHORTCUTS.map((a) => ({
        id: a.id,
        kind: 'app' as const,
        label: a.label,
        appTab: a.tab,
        defaultSlot: a.slot,
        messyX: a.messyX,
        messyY: a.messyY,
        messyTilt: a.messyTilt,
      })),
      {
        id: 'app-organize',
        kind: 'organize',
        label: eligibleIds.length > 0 ? `Light & Move (${eligibleIds.length})` : 'LitDesktop',
        defaultSlot: 10,
        messyX: 50,
        messyY: 79,
        messyTilt: 0,
      },
    ];

    const clutterFiles = files.filter((f) => f.status === 'clutter').slice(0, 32);
    clutterFiles.forEach((f, idx) => {
      const mc = MESSY_COORDS[idx % MESSY_COORDS.length];
      base.push({
        id: `file-${f.id}`,
        kind: 'file',
        label: f.name,
        file: f,
        defaultSlot: 11 + idx,
        messyX: mc.x + ((idx % 3) - 1) * 1.4,
        messyY: mc.y + (((idx + 1) % 3) - 1) * 1.6,
        messyTilt: mc.tilt,
      });
    });

    return base;
  }, [files, eligibleIds.length]);

  // Resolve collision-free integer slot assignments for every item
  const resolvedSlots = useMemo(() => {
    const out = new Map<string, number>();
    const occupied = new Set<number>();

    const claimFirstFree = (preferred: number): number => {
      let s = Math.max(0, preferred);
      while (occupied.has(s)) s += 1;
      occupied.add(s);
      return s;
    };

    // First pass: honor user-dragged custom slot positions
    for (const item of items) {
      const saved = slotMap[item.id];
      if (typeof saved === 'number' && !occupied.has(saved)) {
        out.set(item.id, saved);
        occupied.add(saved);
      }
    }
    // Second pass: assign remaining items to their default or next open slot
    for (const item of items) {
      if (!out.has(item.id)) {
        out.set(item.id, claimFirstFree(item.defaultSlot));
      }
    }
    return out;
  }, [items, slotMap]);

  const getSlotCoords = (slotIdx: number) => {
    const col = slotIdx % gridMetrics.cols;
    const row = Math.floor(slotIdx / gridMetrics.cols);
    return {
      x: PAD_X + col * SLOT_W,
      y: PAD_Y + row * SLOT_H,
      col,
      row,
    };
  };

  const triggerLightMorph = () => {
    setMorphingFromMessy(true);
    onLightClick();
    window.setTimeout(() => {
      setMorphingFromMessy(false);
    }, 1250);
  };

  const handleActivateItem = (item: DesktopSlotItem) => {
    if (item.kind === 'app' && item.appTab) {
      onOpenAppTab(item.appTab);
      return;
    }
    if (item.kind === 'organize') {
      onAutoOrganize(eligibleIds);
      return;
    }
    if (item.kind === 'system') {
      onOpenAppTab(item.id === 'sys-this-pc' ? 'rules' : 'duplicates');
      return;
    }
    if (item.kind === 'file') {
      setSelectedId((prev) => (prev === item.id ? null : item.id));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, item: DesktopSlotItem) => {
    if (isMessyLanding) return;
    if (e.button !== 0) return;
    e.stopPropagation();
    const slot = resolvedSlots.get(item.id) ?? item.defaultSlot;
    const { x, y } = getSlotCoords(slot);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragState({
      id: item.id,
      sourceSlot: slot,
      originX: x,
      originY: y,
      startClientX: e.clientX,
      startClientY: e.clientY,
      dx: 0,
      dy: 0,
      moved: false,
      hoverSlot: slot,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startClientX;
    const dy = e.clientY - dragState.startClientY;
    const moved = dragState.moved || Math.hypot(dx, dy) >= 6;
    const centerX = dragState.originX + dx + SLOT_W / 2;
    const centerY = dragState.originY + dy + SLOT_H / 2;
    const col = Math.max(0, Math.min(gridMetrics.cols - 1, Math.floor((centerX - PAD_X) / SLOT_W)));
    const row = Math.max(0, Math.min(gridMetrics.rows - 1, Math.floor((centerY - PAD_Y) / SLOT_H)));
    const hoverSlot = row * gridMetrics.cols + col;
    setDragState((prev) =>
      prev ? { ...prev, dx, dy, moved, hoverSlot } : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>, item: DesktopSlotItem) => {
    if (!dragState || dragState.id !== item.id) return;
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }

    const wasMoved = dragState.moved;
    const sourceSlot = dragState.sourceSlot;
    const targetSlot = dragState.hoverSlot;
    setDragState(null);

    if (!wasMoved) {
      handleActivateItem(item);
      return;
    }

    // Check if dropped directly on a special action slot (Auto-Organize or Recycle Bin)
    let occupantId: string | null = null;
    for (const [id, slot] of resolvedSlots.entries()) {
      if (slot === targetSlot && id !== item.id) {
        occupantId = id;
        break;
      }
    }

    if (item.kind === 'file' && item.file && occupantId === 'app-organize') {
      onAutoOrganize([item.file.id]);
      return;
    }
    if (item.kind === 'file' && item.file && occupantId === 'sys-recycle-bin') {
      onOpenAppTab('duplicates');
      return;
    }

    if (targetSlot === sourceSlot) return;

    // Snap dragged item into targetSlot (and swap occupant back into sourceSlot cleanly)
    const nextMap: Record<string, number> = {};
    for (const [id, slot] of resolvedSlots.entries()) {
      nextMap[id] = slot;
    }
    nextMap[item.id] = targetSlot;
    if (occupantId) {
      nextMap[occupantId] = sourceSlot;
    }
    setSlotMap(nextMap);
    saveSlotMap(nextMap);
  };

  const handleResetSlots = () => {
    setSlotMap({});
    saveSlotMap({});
  };

  const selectedFileItem = useMemo(
    () => items.find((it) => it.id === selectedId && it.kind === 'file' && it.file),
    [items, selectedId]
  );

  const visibleGridSlotCount = gridMetrics.cols * gridMetrics.rows;
  const hoverCoords = dragState ? getSlotCoords(dragState.hoverSlot) : null;

  return (
    <div
      ref={containerRef}
      onClick={() => setSelectedId(null)}
      className="relative w-full h-full overflow-hidden select-none"
    >
      {/* Subtle Desktop Grid Slot Indicators Shown While Dragging */}
      {dragState && !isMessyLanding && (
        <div className="absolute inset-0 pointer-events-none z-0">
          {Array.from({ length: Math.min(visibleGridSlotCount, 72) }).map((_, idx) => {
            const c = getSlotCoords(idx);
            const isHovered = dragState.hoverSlot === idx;
            return (
              <div
                key={idx}
                style={{
                  transform: `translate3d(${c.x}px, ${c.y}px, 0)`,
                  width: SLOT_W - 6,
                  height: SLOT_H - 6,
                }}
                className={`absolute top-0 left-0 rounded-xl transition-colors duration-100 ${
                  isHovered
                    ? 'border-2 border-sky-300/90 bg-sky-400/20 shadow-[0_0_16px_rgba(56,189,248,0.35)]'
                    : 'border border-dashed border-white/15 bg-white/[0.03]'
                }`}
              />
            );
          })}
        </div>
      )}

      {/* Top-Right Compact Desktop Slot Controls (Visible after Light Click) */}
      {!isMessyLanding && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-3 right-4 z-20 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={onRescanDesktop}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-950/60 hover:bg-slate-950/80 backdrop-blur-md border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rescan Desktop</span>
          </button>
          <button
            type="button"
            onClick={handleResetSlots}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-950/60 hover:bg-slate-950/80 backdrop-blur-md border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Align Slots</span>
          </button>
        </div>
      )}

      {/* All Desktop Items (Cluttered Messy Landing -> Snap Into Movable Grid Slots) */}
      {items.map((item, idx) => {
        const slot = resolvedSlots.get(item.id) ?? item.defaultSlot;
        const { x, y } = getSlotCoords(slot);
        const isDraggingThis = dragState?.id === item.id;
        const isSelected = selectedId === item.id;

        // During messy landing, center LitDesktop button sits in its own hero position at bottom-center
        if (isMessyLanding && item.id === 'app-organize') {
          return null;
        }

        const messyPxX = (item.messyX / 100) * bounds.width - SLOT_W / 2;
        const messyPxY = (item.messyY / 100) * bounds.height - SLOT_H / 2;

        const targetX = isMessyLanding
          ? messyPxX
          : isDraggingThis
            ? dragState.originX + dragState.dx
            : x;
        const targetY = isMessyLanding
          ? messyPxY
          : isDraggingThis
            ? dragState.originY + dragState.dy
            : y;

        const rotateDeg = isMessyLanding ? item.messyTilt : 0;
        const scaleVal = isDraggingThis ? 1.07 : 1;

        const isLeaveFile =
          item.file &&
          (item.file.userDecision === 'leave' ||
            (item.file.pinned && item.file.userDecision !== 'move'));

        const staggerMs = morphingFromMessy ? Math.min(260, idx * 14) : 0;

        return (
          <div
            key={item.id}
            onPointerDown={(e) => handlePointerDown(e, item)}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => handlePointerUp(e, item)}
            style={{
              width: SLOT_W - 6,
              height: SLOT_H - 6,
              transform: `translate3d(${Math.round(targetX)}px, ${Math.round(targetY)}px, 0) rotate(${rotateDeg}deg) scale(${scaleVal})`,
              transition: isDraggingThis
                ? 'none'
                : morphingFromMessy
                  ? `transform 980ms cubic-bezier(0.22, 1, 0.36, 1) ${staggerMs}ms`
                  : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              willChange: 'transform',
              touchAction: 'none',
            }}
            className={`absolute top-0 left-0 flex flex-col items-center justify-center gap-1.5 p-2 rounded-xl cursor-grab active:cursor-grabbing ${
              isDraggingThis
                ? 'z-40 bg-slate-900/75 border border-sky-300/70 shadow-2xl backdrop-blur-md'
                : isSelected
                  ? 'z-20 bg-sky-500/30 border border-sky-300/75 backdrop-blur-sm shadow-lg'
                  : 'z-10 hover:bg-white/15 border border-transparent hover:border-white/20'
            }`}
            title={
              item.file
                ? `${item.file.name} (${formatBytes(item.file.sizeBytes)}) — Drag to move slot or click to inspect`
                : `${item.label} — Drag to move slot or click to open`
            }
          >
            <div className="relative flex items-center justify-center">
              {item.id === 'sys-this-pc' && (
                <div className="w-10 h-10 rounded-xl bg-sky-500/30 border border-sky-300/50 flex items-center justify-center shadow-md">
                  <Monitor className="w-6 h-6 text-sky-100" />
                </div>
              )}
              {item.id === 'sys-recycle-bin' && (
                <div className="w-10 h-10 rounded-xl bg-slate-200/20 border border-white/35 flex items-center justify-center shadow-md">
                  <Trash2 className="w-6 h-6 text-slate-100" />
                </div>
              )}
              {item.kind === 'app' && item.appTab && (
                <AppModuleGlyph tab={item.appTab} />
              )}
              {item.kind === 'organize' && (
                <LitJointIcon className="w-10 h-10 drop-shadow-lg" animated />
              )}
              {item.kind === 'file' && item.file && (
                <FileCategoryGlyph file={item.file} />
              )}

              {/* Live Badge Counts for App Modules */}
              {item.appTab === 'scanner' && clutterCount > 0 && (
                <span className="absolute -top-1.5 -right-2 px-1.5 py-0.5 rounded-full bg-amber-500 text-[10px] font-mono font-bold text-slate-950 shadow">
                  {clutterCount}
                </span>
              )}
              {item.appTab === 'duplicates' && duplicateCount > 0 && (
                <span className="absolute -top-1.5 -right-2 px-1.5 py-0.5 rounded-full bg-violet-400 text-[10px] font-mono font-bold text-slate-950 shadow">
                  {duplicateCount}
                </span>
              )}
              {isLeaveFile && (
                <span
                  title="Marked Leave on Desktop"
                  className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow"
                >
                  <Pin className="w-2.5 h-2.5" />
                </span>
              )}
            </div>

            <span className="w-full text-[11px] font-medium text-white text-center leading-tight line-clamp-2 break-words drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] px-0.5">
              {item.label}
            </span>
          </div>
        );
      })}

      {/* Drop-Slot Hint Pill While Dragging Over Target */}
      {dragState && hoverCoords && (
        <div className="pointer-events-none fixed bottom-16 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-lg bg-slate-950/75 border border-white/20 text-[11px] font-mono text-sky-200 backdrop-blur-md">
          Slot Row {hoverCoords.row + 1}, Col {hoverCoords.col + 1}
        </div>
      )}

      {/* Glowing Lower-Center LitDesktop Icon ("Click me.Light me") When Cluttered */}
      {isMessyLanding && (
        <div className="absolute left-1/2 bottom-[10%] -translate-x-1/2 z-30 flex flex-col items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerLightMorph();
            }}
            className="group relative flex flex-col items-center focus:outline-none cursor-pointer"
            aria-label="Click me.Light me — Organize icons into interactive desktop slots"
          >
            <div className="relative flex items-center justify-center w-28 h-28">
              <span
                aria-hidden="true"
                className="lit-aura-pulse absolute -inset-4 rounded-full bg-[radial-gradient(circle,rgba(251,146,60,0.78)_0%,rgba(249,115,22,0.38)_45%,transparent_72%)] pointer-events-none"
              />
              <span
                aria-hidden="true"
                className="lit-ring-spin absolute -inset-1 rounded-full bg-[conic-gradient(from_0deg,rgba(254,240,138,0.95),rgba(249,115,22,0.18),rgba(254,215,170,0.9),rgba(249,115,22,0.18),rgba(254,240,138,0.95))] p-[2px] opacity-95 pointer-events-none"
                style={{
                  WebkitMask:
                    'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
                  mask: 'radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))',
                }}
              />
              <div className="relative z-10 transition-transform duration-200 group-hover:scale-110 group-active:scale-95">
                <LitJointIcon
                  className="w-20 h-20 drop-shadow-[0_0_24px_rgba(249,115,22,0.95)]"
                  animated
                />
              </div>
            </div>

            <div className="mt-2 px-4 py-1.5 rounded-lg bg-slate-950/75 backdrop-blur-sm border border-orange-400/50 shadow-lg transition-transform duration-200 group-hover:scale-105">
              <span className="text-sm font-semibold tracking-tight text-amber-50 font-display whitespace-nowrap">
                Click me.Light me
              </span>
            </div>
          </button>
        </div>
      )}

      {/* Selected Desktop File / Folder Quick Action Dock */}
      {!isMessyLanding && selectedFileItem && selectedFileItem.file && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,680px)] bg-slate-950/85 backdrop-blur-xl border border-white/20 rounded-2xl p-4 text-slate-100 shadow-2xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <FileCategoryGlyph file={selectedFileItem.file} />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">
                  {selectedFileItem.file.name}
                </div>
                <div className="text-[11px] font-mono text-slate-300 truncate">
                  {selectedFileItem.file.category} · {formatBytes(selectedFileItem.file.sizeBytes)} · SHA {formatShortHash(selectedFileItem.file.sha256)}
                </div>
                <div className="text-[11px] font-mono text-sky-300 truncate mt-0.5">
                  Target: {buildDestinationPath(selectedFileItem.file, rules)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const isLeave =
                    selectedFileItem.file!.userDecision === 'leave' ||
                    (selectedFileItem.file!.pinned &&
                      selectedFileItem.file!.userDecision !== 'move');
                  onToggleFileDecision(selectedFileItem.file!.id, isLeave ? 'move' : 'leave');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {selectedFileItem.file.userDecision === 'leave' ||
                (selectedFileItem.file.pinned && selectedFileItem.file.userDecision !== 'move') ? (
                  <>
                    <PinOff className="w-3.5 h-3.5" />
                    <span>Mark Move</span>
                  </>
                ) : (
                  <>
                    <Pin className="w-3.5 h-3.5" />
                    <span>Leave</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const id = selectedFileItem.file!.id;
                  setSelectedId(null);
                  onAutoOrganize([id]);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#0067C0] hover:bg-[#0056A3] text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Move Item</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenAppTab('scanner')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Scanner</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close file inspector"
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {!isMessyLanding && files.filter((f) => f.status === 'clutter').length > 32 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-3 left-4 z-20 px-3 py-1.5 rounded-lg bg-slate-950/65 backdrop-blur-md border border-white/15 text-[11px] text-slate-200 flex items-center gap-2"
        >
          <Sparkles className="w-3.5 h-3.5 text-orange-400" />
          <span>
            Showing 32 desktop slots ({files.filter((f) => f.status === 'clutter').length.toLocaleString()} total clutter items).
          </span>
          <button
            type="button"
            onClick={() => onOpenAppTab('scanner')}
            className="text-sky-300 hover:text-sky-200 font-semibold underline cursor-pointer"
          >
            Open Desktop Scan
          </button>
        </div>
      )}
    </div>
  );
};
