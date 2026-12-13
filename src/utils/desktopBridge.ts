import {
  DesktopFile,
  DriveInfo,
  DriveLetter,
  JobCelebrationStats,
  LedgerEntry,
  SortingRules,
} from '../types';

export interface DesktopBridgeStats {
  jobsCompletedCount: number;
  lifetimeFiles: number;
  lifetimeBytes: number;
}

export interface DesktopBridgeState {
  isDesktopBridge: true;
  desktopPath: string;
  scanDurationMs: number;
  files: DesktopFile[];
  drives: DriveInfo[];
  rules: SortingRules;
  ledger: LedgerEntry[];
  jobStats: DesktopBridgeStats;
}

export interface BridgeOrganizeResponse {
  movedCount: number;
  skippedCount: number;
  skippedDetails: string[];
  totalBytes: number;
  destinationSummary: string;
  guardBlocked?: boolean;
  guardMessage?: string;
  celebrationStats?: JobCelebrationStats | null;
  state: DesktopBridgeState;
}

export interface BridgeDedupeResponse {
  removedCount: number;
  skippedCount: number;
  totalBytes: number;
  destinationSummary: string;
  celebrationStats?: JobCelebrationStats | null;
  state: DesktopBridgeState;
}

export function isDesktopBridgeActive(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { __LITDESKTOP_BRIDGE__?: boolean }).__LITDESKTOP_BRIDGE__);
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const text = await resp.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Invalid JSON from local bridge (${resp.status}): ${text.slice(0, 140)}`);
  }
  if (!resp.ok) {
    const errObj = parsed as { error?: string };
    throw new Error(errObj.error || `Desktop bridge request failed (${resp.status})`);
  }
  return parsed as T;
}

export async function fetchBridgeState(): Promise<DesktopBridgeState> {
  const resp = await fetch('/api/local/state', { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error(`Failed to read local Windows Desktop state (${resp.status})`);
  }
  return (await resp.json()) as DesktopBridgeState;
}

export async function scanDesktopViaBridge(): Promise<DesktopBridgeState> {
  return postJson<DesktopBridgeState>('/api/local/scan', {});
}

export async function saveBridgeRules(rules: SortingRules): Promise<DesktopBridgeState> {
  return postJson<DesktopBridgeState>('/api/local/rules', { rules });
}

export async function pickDestinationViaBridge(): Promise<{
  cancelled: boolean;
  destinationDrive?: DriveLetter;
  baseFolder?: string;
  state?: DesktopBridgeState;
}> {
  return postJson('/api/local/pick-destination', {});
}

export async function organizeViaBridge(params: {
  paths: string[];
  destinationDrive: DriveLetter;
  baseFolder: string;
  saveAsDefault: boolean;
  promptNextTime: boolean;
}): Promise<BridgeOrganizeResponse> {
  return postJson<BridgeOrganizeResponse>('/api/local/organize', params);
}

export async function deduplicateViaBridge(params: {
  paths: string[];
  mode: 'recycle' | 'secure_wipe';
}): Promise<BridgeDedupeResponse> {
  return postJson<BridgeDedupeResponse>('/api/local/deduplicate', params);
}

export async function restoreViaBridge(params: {
  entryId: string;
  sourcePath: string;
  destinationPath: string;
  sizeBytes: number;
}): Promise<{ restored: boolean; message: string; state: DesktopBridgeState }> {
  return postJson('/api/local/restore', params);
}
