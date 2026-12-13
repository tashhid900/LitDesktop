export type FileCategory =
  | 'Documents'
  | 'Images'
  | 'Archives'
  | 'Installers'
  | 'Code'
  | 'Media'
  | 'Shortcuts'
  | 'Folders'
  | 'Other';

export type FileStatus = 'clutter' | 'organized' | 'recycled' | 'secure_deleted';

export interface DesktopFile {
  id: string;
  name: string;
  extension: string;
  category: FileCategory;
  sizeBytes: number;
  createdAt: string;
  modifiedAt: string;
  sourcePath: string;
  sha256: string;
  hashDurationMs: number;
  pinned?: boolean;
  isFolder?: boolean;
  childCount?: number;
  userDecision?: 'move' | 'leave';
  status: FileStatus;
  organizedPath?: string;
  isRealLocalFile?: boolean;
}

export type ScannerSortField = 'type' | 'size' | 'modifiedAt' | 'name';
export type SortDirection = 'asc' | 'desc';

export type DateFormatPattern =
  | 'YYYY/MM-Month'
  | 'YYYY/YYYY-MM-DD'
  | 'YYYY/Quarter'
  | 'YYYY'
  | 'Category/YYYY-MM';

export type DateBasis = 'modifiedAt' | 'createdAt';

export type DriveLetter = 'C:' | 'D:' | 'E:' | 'F:' | (string & {});

export interface SortingRules {
  destinationDrive: DriveLetter;
  baseFolder: string;
  dateBasis: DateBasis;
  datePattern: DateFormatPattern;
  includeCategorySubfolder: boolean;
  minAgeDays: number;
  preserveShortcuts: boolean;
  categoryOverrides: Record<FileCategory, string>;
  autoCleanEnabled: boolean;
  safetyMarginPercent: number;
  promptForDestinationBeforeMove: boolean;
}

export interface DriveInfo {
  letter: DriveLetter;
  label: string;
  fileSystem: string;
  totalBytes: number;
  usedBytes: number;
  exemptFromSpaceCheck: boolean;
}

export type LedgerAction =
  | 'Moved'
  | 'Recycled'
  | 'Secure Deleted'
  | 'Skipped (Space Guard)'
  | 'Restored';

export interface LedgerEntry {
  id: string;
  timestamp: string;
  action: LedgerAction;
  fileId: string;
  fileName: string;
  category: FileCategory;
  sizeBytes: number;
  sha256: string;
  sourcePath: string;
  destinationPath: string;
  reason: string;
  durationMs: number;
  reversible: boolean;
  undone?: boolean;
}

export type NavTab =
  | 'dashboard'
  | 'scanner'
  | 'duplicates'
  | 'rules'
  | 'ledger'
  | 'installer'
  | 'benchmark'
  | 'assistant';

export type BenchmarkScale = 1000 | 2500 | 5000;

export interface BenchmarkAssertion {
  id: string;
  category: 'Hashing' | 'Path & Date' | 'Sorting' | 'Space Guard' | 'State & CSV' | 'Win11 Bundle';
  title: string;
  passed: boolean;
  detail: string;
  durationMs: number;
}

export interface BenchmarkStageTiming {
  label: string;
  durationMs: number;
}

export interface BenchmarkReport {
  scale: BenchmarkScale;
  ranAt: string;
  totalDurationMs: number;
  hashDurationMs: number;
  hashThroughputFilesPerSec: number;
  hashThroughputMBPerSec: number;
  hashedCount: number;
  duplicateGroupsDetected: number;
  AssertionsPassed: number;
  AssertionsTotal: number;
  stages: BenchmarkStageTiming[];
  assertions: BenchmarkAssertion[];
}

export interface JobCelebrationStats {
  jobType: 'organize' | 'deduplicate';
  filesDecluttered: number;
  bytesDecluttered: number;
  jobNumber: number;
  lifetimeFiles: number;
  lifetimeBytes: number;
  estimatedMinutesSaved: number;
  destinationSummary: string;
  completedAt: string;
}

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-argon'
  | 'gemini-4-carbon';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: GeminiModelId;
  timestamp: string;
  error?: boolean;
}
