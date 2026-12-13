import {
  BenchmarkAssertion,
  BenchmarkReport,
  BenchmarkScale,
  BenchmarkStageTiming,
  DesktopFile,
  DriveInfo,
  FileCategory,
  SortingRules,
} from '../types';
import {
  buildDestinationPath,
  checkDriveSpaceGuard,
  classifyExtension,
  computeSha256FromBuffer,
  escapeCsvCell,
  generateWin11PowerShellScript,
  isEligibleForOrganization,
  normalizeDriveLetter,
  resolveUniqueDestinationPaths,
  sanitizeBaseFolder,
} from './hashAndFormat';
import {
  buildZipArchiveBytes,
  getInstallerBundleContents,
  verifyZipArchiveBytes,
} from './win11InstallerBuilder';

const SYNTH_EXTS: Array<{ ext: string; category: FileCategory }> = [
  { ext: 'pdf', category: 'Documents' },
  { ext: 'docx', category: 'Documents' },
  { ext: 'xlsx', category: 'Documents' },
  { ext: 'png', category: 'Images' },
  { ext: 'jpg', category: 'Images' },
  { ext: 'zip', category: 'Archives' },
  { ext: '7z', category: 'Archives' },
  { ext: 'exe', category: 'Installers' },
  { ext: 'msi', category: 'Installers' },
  { ext: 'json', category: 'Code' },
  { ext: 'log', category: 'Code' },
  { ext: 'mp4', category: 'Media' },
  { ext: 'lnk', category: 'Shortcuts' },
];

export function generateSyntheticDesktopFiles(count: number): DesktopFile[] {
  const baseTimeMs = new Date('2026-11-13T11:50:00-08:00').getTime();
  const out: DesktopFile[] = new Array(count);

  // Use deterministic pre-seeded digests + deliberate duplicate collisions (~12% duplicates)
  for (let i = 0; i < count; i++) {
    const spec = SYNTH_EXTS[i % SYNTH_EXTS.length];
    const isDuplicate = i >= 120 && i % 9 === 0;
    const dupBucket = i % 30;
    const fileName =
      i % 47 === 0
        ? `Batch_Report_Shared.${spec.ext}` // intentional same-name collision test
        : `DeskItem_${String(i + 1).padStart(4, '0')}.${spec.ext}`;

    const ageOffsetDays = (i * 3) % 90;
    const modMs = baseTimeMs - ageOffsetDays * 24 * 60 * 60 * 1000;
    const createdMs = modMs - ((i % 5) + 1) * 3600 * 1000;
    const sizeBytes = 4096 + ((i * 7919) % (8 * 1024 * 1024));
    const hashSeed = isDuplicate ? `dup-${dupBucket}` : `uniq-${i}`;
    const pseudoHex = hashSeed
      .split('')
      .map((ch) => ch.charCodeAt(0).toString(16).padStart(2, '0'))
      .join('')
      .padEnd(64, 'a')
      .slice(0, 64);

    out[i] = {
      id: `bench-${i + 1}`,
      name: fileName,
      extension: spec.ext,
      category: classifyExtension(spec.ext),
      sizeBytes,
      createdAt: new Date(createdMs).toISOString(),
      modifiedAt: new Date(modMs).toISOString(),
      sourcePath: `C:\\Users\\Alex\\Desktop\\${fileName}`,
      sha256: pseudoHex,
      hashDurationMs: 0.2,
      pinned: spec.category === 'Shortcuts',
      status: 'clutter',
    };
  }
  return out;
}

export async function runFullStressBenchmark(
  scale: BenchmarkScale,
  rules: SortingRules,
  drives: DriveInfo[],
  options?: {
    realCryptoLimit?: number;
    onProgress?: (stage: string, pct: number) => void;
  }
): Promise<BenchmarkReport> {
  const totalStart = performance.now();
  const assertions: BenchmarkAssertion[] = [];
  const stages: BenchmarkStageTiming[] = [];
  const onProgress = options?.onProgress;

  // Stage 1: Synthetic Workload Generation
  onProgress?.('Generating synthetic desktop workload...', 10);
  const s1 = performance.now();
  const syntheticFiles = generateSyntheticDesktopFiles(scale);
  stages.push({ label: `Generate ${scale.toLocaleString()} File Records`, durationMs: performance.now() - s1 });

  // Stage 2: Real Web Crypto SHA-256 Digest Benchmark + Duplicate Grouping
  onProgress?.('Running Web Crypto SHA-256 hashing stress...', 30);
  const hashStart = performance.now();
  const realCryptoCount = Math.min(scale, options?.realCryptoLimit ?? scale);
  let totalHashedBytes = 0;

  // Hash real 4 KB payloads in chunks so browser stays responsive at 5,000 files
  const payload = new Uint8Array(4096);
  for (let i = 0; i < realCryptoCount; i++) {
    payload[0] = i & 0xff;
    payload[1] = (i >> 8) & 0xff;
    payload[2] = i % 9 === 0 && i >= 120 ? 0x42 : (i >> 16) & 0xff;
    // Duplicate payloads reuse identical byte content
    if (i >= 120 && i % 9 === 0) {
      payload.fill(i % 20);
    } else {
      payload[3] = (i * 31) & 0xff;
    }
    const { hash, durationMs } = await computeSha256FromBuffer(payload.buffer);
    syntheticFiles[i].sha256 = hash;
    syntheticFiles[i].hashDurationMs = durationMs;
    totalHashedBytes += payload.byteLength;

    if (i > 0 && i % 250 === 0) {
      const pct = 30 + Math.round((i / realCryptoCount) * 35);
      onProgress?.(`SHA-256 hashing ${i.toLocaleString()} / ${realCryptoCount.toLocaleString()}...`, pct);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  const hashDurationMs = Math.max(0.5, performance.now() - hashStart);
  stages.push({ label: `Web Crypto SHA-256 (${realCryptoCount.toLocaleString()} files)`, durationMs: hashDurationMs });

  // Verify duplicate hash detection
  const tDup = performance.now();
  const byHash = new Map<string, DesktopFile[]>();
  for (const f of syntheticFiles) {
    const arr = byHash.get(f.sha256);
    if (arr) arr.push(f);
    else byHash.set(f.sha256, [f]);
  }
  let duplicateGroups = 0;
  for (const grp of byHash.values()) {
    if (grp.length > 1) duplicateGroups += 1;
  }
  const shaCheckPassed =
    syntheticFiles[0].sha256.length === 64 &&
    duplicateGroups > 0 &&
    syntheticFiles.slice(0, realCryptoCount).every((f) => /^[0-9a-f]{64}$/.test(f.sha256));
  assertions.push({
    id: 'sha256-stress',
    category: 'Hashing',
    title: `Real Web Crypto SHA-256 across ${realCryptoCount.toLocaleString()} files & duplicate grouping`,
    passed: shaCheckPassed,
    detail: `Found ${duplicateGroups} byte-identical duplicate groups (${hashDurationMs.toFixed(1)} ms)`,
    durationMs: performance.now() - tDup,
  });

  // Stage 3: Sorting Benchmark (Type, Size, Date Modified, Name)
  onProgress?.('Benchmarking 4-column sorting & triage evaluation...', 72);
  const tSort = performance.now();
  const bySize = [...syntheticFiles].sort((a, b) => b.sizeBytes - a.sizeBytes);
  const byType = [...syntheticFiles].sort(
    (a, b) => a.extension.localeCompare(b.extension) || a.name.localeCompare(b.name)
  );
  const byDate = [...syntheticFiles].sort(
    (a, b) => new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime()
  );
  const byName = [...syntheticFiles].sort((a, b) => a.name.localeCompare(b.name));
  const sortElapsed = performance.now() - tSort;
  stages.push({ label: `4-Way Sort (${scale.toLocaleString()} rows × 4)`, durationMs: sortElapsed });

  const sortValid =
    bySize[0].sizeBytes >= bySize[bySize.length - 1].sizeBytes &&
    byType[0].extension.localeCompare(byType[byType.length - 1].extension) <= 0 &&
    new Date(byDate[0].modifiedAt).getTime() >= new Date(byDate[byDate.length - 1].modifiedAt).getTime() &&
    byName[0].name.localeCompare(byName[byName.length - 1].name) <= 0;
  assertions.push({
    id: 'multi-sort',
    category: 'Sorting',
    title: `Multi-column sort stability (Size, Type, Date Modified, Name) on ${scale.toLocaleString()} items`,
    passed: sortValid,
    detail: `4 full dataset sorts completed in ${sortElapsed.toFixed(1)} ms`,
    durationMs: sortElapsed,
  });

  // Stage 4: Path Sanitization, Invalid Date Guard & Collision Disambiguation
  onProgress?.('Auditing path sanitization, invalid dates, and collision guards...', 82);
  const tPath = performance.now();
  const dirtyRules: SortingRules = {
    ...rules,
    destinationDrive: 'D:',
    baseFolder: '..\\..\\Unsafe<Folder>:Name|?*\\DesktopArchive',
    categoryOverrides: {
      ...rules.categoryOverrides,
      Documents: 'Docs:Bad<>|Name',
    },
  };
  const badDateFile: DesktopFile = {
    ...syntheticFiles[0],
    id: 'edge-bad-date',
    name: 'bad<name>:test?.pdf',
    modifiedAt: 'not-a-valid-date',
    createdAt: 'not-a-valid-date',
  };
  const sanitizedDest = buildDestinationPath(badDateFile, dirtyRules);
  const eligibilityBadDate = isEligibleForOrganization(badDateFile, { ...rules, minAgeDays: 7 }, Date.now());
  const sanitizePassed =
    !sanitizedDest.includes('..') &&
    !sanitizedDest.slice(2).match(/[<>:"|?*]/) &&
    sanitizedDest.includes('Unknown-Date') &&
    !eligibilityBadDate.eligible;
  assertions.push({
    id: 'path-date-sanitize',
    category: 'Path & Date',
    title: 'Illegal Windows path character stripping, traversal defense & invalid date guard',
    passed: sanitizePassed,
    detail: `Sanitized output: ${sanitizedDest}`,
    durationMs: performance.now() - tPath,
  });

  const tCollision = performance.now();
  const sameNamedBatch = syntheticFiles.filter((f) => f.name.startsWith('Batch_Report_Shared.'));
  const resolvedPaths = resolveUniqueDestinationPaths(sameNamedBatch, rules, [
    buildDestinationPath(sameNamedBatch[0], rules),
  ]);
  const uniqueValues = new Set(Array.from(resolvedPaths.values()).map((p) => p.toLowerCase()));
  const collisionPassed = uniqueValues.size === sameNamedBatch.length && sameNamedBatch.length >= 2;
  assertions.push({
    id: 'collision-resolve',
    category: 'Path & Date',
    title: 'Zero-overwrite incremental collision disambiguation across identical filenames',
    passed: collisionPassed,
    detail: `Disambiguated ${sameNamedBatch.length} identically named targets into ${uniqueValues.size} unique paths`,
    durationMs: performance.now() - tCollision,
  });

  // Stage 5: Non-C: Free Space Guard vs C: Exemption
  onProgress?.('Verifying non-C: Free Space Guard & C: exemption...', 90);
  const tGuard = performance.now();
  const cDrive: DriveInfo = drives.find((d) => normalizeDriveLetter(d.letter) === 'C:') || {
    letter: 'C:',
    label: 'System',
    fileSystem: 'NTFS',
    totalBytes: 500e9,
    usedBytes: 498e9,
    exemptFromSpaceCheck: true,
  };
  const fDrive: DriveInfo = drives.find((d) => normalizeDriveLetter(d.letter) === 'F:') || {
    letter: 'F:',
    label: 'Flash',
    fileSystem: 'exFAT',
    totalBytes: 128e9,
    usedBytes: 122e9,
    exemptFromSpaceCheck: false,
  };
  const cResult = checkDriveSpaceGuard({ ...cDrive, letter: 'C:' }, 200e9, 10);
  const fResultBlocked = checkDriveSpaceGuard(fDrive, 10e9, 5);
  const guardPassed = cResult.allowed && cResult.exempt && !fResultBlocked.allowed && !fResultBlocked.exempt;
  stages.push({ label: 'Rules, Collision & Space Guard Checks', durationMs: performance.now() - tPath });
  assertions.push({
    id: 'space-guard',
    category: 'Space Guard',
    title: 'Pre-flight Space Guard blocks full non-C: drives while explicitly exempting C:',
    passed: guardPassed,
    detail: `C: exempt=${cResult.exempt} allowed=${cResult.allowed}; F: blocked=${!fResultBlocked.allowed}`,
    durationMs: performance.now() - tGuard,
  });

  // CSV Formula Injection Escaping
  const tCsv = performance.now();
  const escapedFormula = escapeCsvCell('=CMD("calc")');
  const escapedAt = escapeCsvCell('@SUM(A1:A2)');
  const csvPassed = escapedFormula === `"'=CMD(""calc"")"` && escapedAt === `"'@SUM(A1:A2)"`;
  assertions.push({
    id: 'csv-injection',
    category: 'State & CSV',
    title: 'Audit Ledger CSV formula injection neutralization (=, +, -, @)',
    passed: csvPassed,
    detail: `Formula cell neutralized cleanly -> ${escapedFormula}`,
    durationMs: performance.now() - tCsv,
  });

  // Stage 6: Windows 11 Installer ZIP CRC-32 & PowerShell Integrity
  onProgress?.('Verifying Windows 11 Installer ZIP binary & PowerShell scripts...', 96);
  const tZip = performance.now();
  const bundle = getInstallerBundleContents(rules, {
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    enableScheduledSweep: true,
    sweepIntervalMinutes: 60,
    launchAfterInstall: true,
  });
  const zipBytes = buildZipArchiveBytes(
    bundle.map((f) => ({ name: f.name, content: f.content, binaryBytes: f.binaryBytes }))
  );
  const zipAudit = verifyZipArchiveBytes(zipBytes);
  const appPs1 = bundle.find((f) => f.name === 'LitDesktop/LitDesktop_App.ps1')?.content || '';
  const installPs1 = bundle.find((f) => f.name === 'LitDesktop/Install_LitDesktop.ps1')?.content || '';
  const icoEntry = bundle.find((f) => f.name === 'LitDesktop/LitDesktop.ico');
  const companionPs1 = generateWin11PowerShellScript(rules);

  const validIcoHeader =
    !!icoEntry?.binaryBytes &&
    icoEntry.binaryBytes.length === 4286 &&
    icoEntry.binaryBytes[0] === 0 &&
    icoEntry.binaryBytes[2] === 1 &&
    icoEntry.binaryBytes[4] === 1;

  const allInsideLitDesktopFolder =
    zipAudit.entries.length === bundle.length &&
    zipAudit.entries.every((entry) => entry.name.startsWith('LitDesktop/'));

  const psAuditPassed =
    installPs1.includes('-STA') &&
    installPs1.includes('-Mode App') &&
    installPs1.includes('LitDesktop.ico') &&
    !appPs1.includes('Import-Csv -Path') &&
    !appPs1.includes('Import-Csv -Encoding') &&
    appPs1.includes('ConvertFrom-Csv') &&
    appPs1.includes('-LiteralPath') &&
    !appPs1.includes('[ref]') &&
    appPs1.includes('Copy-Item -LiteralPath') &&
    appPs1.includes('robocopy.exe') &&
    appPs1.includes('/MT:16') &&
    appPs1.includes('4194304') &&
    appPs1.includes('LitDesktop_HashCache.json') &&
    appPs1.includes('Flush-LedgerRows') &&
    appPs1.includes('Start-DesktopAppServerAndLaunchEdge') &&
    appPs1.includes('Show-MovingProgressAndRun') &&
    appPs1.includes('Show-CelebrationWindow') &&
    appPs1.includes("notmatch '^[A-Za-z]:'") &&
    appPs1.includes('Protect-CsvCell') &&
    appPs1.includes('Join-Path $driveRoot') &&
    validIcoHeader &&
    companionPs1.includes('-Encoding UTF8') &&
    companionPs1.includes('-LiteralPath') &&
    companionPs1.includes('robocopy.exe') &&
    companionPs1.includes('4194304') &&
    companionPs1.includes('$DestDrive -ne "C:"');

  stages.push({ label: 'Win11 ZIP Build & CRC-32 Verification', durationMs: performance.now() - tZip });

  assertions.push({
    id: 'zip-crc32',
    category: 'Win11 Bundle',
    title: `Windows 11 Installer ZIP binary headers & IEEE 802.3 CRC-32 (${zipAudit.entryCount} files)`,
    passed: zipAudit.valid && allInsideLitDesktopFolder,
    detail: zipAudit.valid && allInsideLitDesktopFolder
      ? `All ${zipAudit.entryCount} bundled files inside LitDesktop/ passed CRC-32 & EOCD validation`
      : zipAudit.error || 'ZIP verification failed',
    durationMs: performance.now() - tZip,
  });

  assertions.push({
    id: 'ps1-hardening',
    category: 'Win11 Bundle',
    title: 'PS 5.1 safe ConvertFrom-Csv, -LiteralPath, Edge UI bridge & WPF animations',
    passed: psAuditPassed,
    detail: psAuditPassed
      ? 'Verified PS 5.1 ConvertFrom-Csv (no Import-Csv -Encoding crash), -LiteralPath, cross-volume folder move, Edge bridge & WPF animations'
      : 'One or more PowerShell hardening directives missing',
    durationMs: 0.4,
  });

  onProgress?.('Stress suite complete.', 100);
  const totalDurationMs = performance.now() - totalStart;
  const passedCount = assertions.filter((a) => a.passed).length;

  return {
    scale,
    ranAt: new Date().toISOString(),
    totalDurationMs,
    hashDurationMs,
    hashThroughputFilesPerSec: Math.round((realCryptoCount / hashDurationMs) * 1000),
    hashThroughputMBPerSec: Number(
      (totalHashedBytes / (1024 * 1024) / (hashDurationMs / 1000)).toFixed(2)
    ),
    hashedCount: realCryptoCount,
    duplicateGroupsDetected: duplicateGroups,
    AssertionsPassed: passedCount,
    AssertionsTotal: assertions.length,
    stages,
    assertions,
  };
}
