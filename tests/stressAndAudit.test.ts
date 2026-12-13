import assert from 'node:assert/strict';
import {
  DEFAULT_SORTING_RULES,
  INITIAL_DRIVES,
  buildInitialDesktopFiles,
} from '../src/data/initialDesktop';
import {
  buildDestinationPath,
  checkDriveSpaceGuard,
  classifyExtension,
  computeSha256FromText,
  escapeCsvCell,
  formatBytes,
  formatDateOnly,
  formatDateTime,
  generateWin11PowerShellScript,
  isEligibleForOrganization,
  normalizeDriveLetter,
  resolveUniqueDestinationPaths,
  sanitizeBaseFolder,
} from '../src/utils/hashAndFormat';
import {
  buildZipArchiveBytes,
  getInstallerBundleContents,
  verifyZipArchiveBytes,
} from '../src/utils/win11InstallerBuilder';
import { runFullStressBenchmark } from '../src/utils/stressAndBenchmark';
import { DesktopFile } from '../src/types';

async function main() {
  const startAll = performance.now();
  let passed = 0;

  const test = async (name: string, fn: () => Promise<void> | void) => {
    const t0 = performance.now();
    await fn();
    passed += 1;
    console.log(`  PASS  ${name} (${(performance.now() - t0).toFixed(1)} ms)`);
  };

  console.log('\nLitDesktop Automated CLI Audit & Stress Suite');
  console.log('=============================================');

  await test('Seeded desktop dataset computes real SHA-256 duplicate groups', async () => {
    const seeded = await buildInitialDesktopFiles();
    assert.equal(seeded.length, 20);
    const byHash = new Map<string, DesktopFile[]>();
    for (const f of seeded) {
      assert.match(f.sha256, /^[0-9a-f]{64}$/);
      const list = byHash.get(f.sha256) || [];
      list.push(f);
      byHash.set(f.sha256, list);
    }
    const dupGroups = Array.from(byHash.values()).filter((g) => g.length > 1);
    assert.equal(dupGroups.length, 4, 'Expected 4 duplicate hash groups (PDF, PNG, MSI, JSON)');
  });

  await test('SHA-256 produces identical hashes for renamed byte-identical content', async () => {
    const a = await computeSha256FromText('IDENTICAL_BYTES_PAYLOAD');
    const b = await computeSha256FromText('IDENTICAL_BYTES_PAYLOAD');
    const c = await computeSha256FromText('DIFFERENT_BYTES_PAYLOAD');
    assert.equal(a.hash, b.hash);
    assert.notEqual(a.hash, c.hash);
  });

  await test('Sanitizes illegal Windows path characters and blocks directory traversal', () => {
    assert.equal(sanitizeBaseFolder('..\\..\\Win<Bad>:Folder|*?\\Archive'), 'Win_Bad__Folder___\\Archive');
    assert.equal(sanitizeBaseFolder('   ...   '), 'OrganizedDesktop');
    assert.equal(normalizeDriveLetter('c:\\'), 'C:');

    const dest = buildDestinationPath(
      {
        id: 'x1',
        name: 'my:bad<file>.pdf',
        extension: 'pdf',
        category: 'Documents',
        sizeBytes: 1024,
        createdAt: '2026-10-14T09:15:00-08:00',
        modifiedAt: '2026-10-14T09:15:00-08:00',
        sourcePath: 'C:\\Users\\Alex\\Desktop\\my:bad<file>.pdf',
        sha256: 'a'.repeat(64),
        hashDurationMs: 0.1,
        status: 'clutter',
      },
      {
        ...DEFAULT_SORTING_RULES,
        baseFolder: '..\\Unsafe<Dir>',
        categoryOverrides: { ...DEFAULT_SORTING_RULES.categoryOverrides, Documents: 'Docs|Bad*' },
      }
    );
    assert.ok(dest.startsWith('D:\\Unsafe_Dir_\\'), `Unexpected path: ${dest}`);
    assert.ok(!dest.slice(2).match(/[<>:"|?*]/));
    assert.ok(!dest.includes('..'));
  });

  await test('Handles invalid date strings cleanly without NaN folders', () => {
    assert.equal(formatDateTime('garbage-date'), 'Invalid date');
    assert.equal(formatDateOnly('garbage-date'), 'Invalid date');
    const badFile: DesktopFile = {
      id: 'bad-dt',
      name: 'corrupt.pdf',
      extension: 'pdf',
      category: 'Documents',
      sizeBytes: 512,
      createdAt: 'invalid',
      modifiedAt: 'invalid',
      sourcePath: 'C:\\Users\\Alex\\Desktop\\corrupt.pdf',
      sha256: 'b'.repeat(64),
      hashDurationMs: 0.1,
      status: 'clutter',
    };
    const pathOut = buildDestinationPath(badFile, DEFAULT_SORTING_RULES);
    assert.ok(pathOut.includes('Unknown-Date'));
    assert.ok(!pathOut.includes('NaN'));
    const elig = isEligibleForOrganization(badFile, DEFAULT_SORTING_RULES, Date.now());
    assert.equal(elig.eligible, false);
  });

  await test('Respects Move vs Leave overrides including pinned shortcuts', () => {
    const shortcut: DesktopFile = {
      id: 'lnk-1',
      name: 'Code.lnk',
      extension: 'lnk',
      category: 'Shortcuts',
      sizeBytes: 2048,
      createdAt: '2026-01-01T00:00:00Z',
      modifiedAt: '2026-01-01T00:00:00Z',
      sourcePath: 'C:\\Users\\Alex\\Desktop\\Code.lnk',
      sha256: 'c'.repeat(64),
      hashDurationMs: 0.1,
      pinned: true,
      status: 'clutter',
    };
    assert.equal(
      isEligibleForOrganization(shortcut, DEFAULT_SORTING_RULES, Date.now()).eligible,
      false
    );
    assert.equal(
      isEligibleForOrganization({ ...shortcut, userDecision: 'move' }, DEFAULT_SORTING_RULES, Date.now()).eligible,
      true
    );
    assert.equal(
      isEligibleForOrganization({ ...shortcut, userDecision: 'leave' }, DEFAULT_SORTING_RULES, Date.now()).eligible,
      false
    );
  });

  await test('Resolves same-name batch & existing archive collisions without overwrites', () => {
    const f1: DesktopFile = {
      id: 'c1',
      name: 'notes.txt',
      extension: 'txt',
      category: 'Documents',
      sizeBytes: 100,
      createdAt: '2026-11-10T10:00:00Z',
      modifiedAt: '2026-11-10T10:00:00Z',
      sourcePath: 'C:\\Users\\Alex\\Desktop\\A\\notes.txt',
      sha256: 'd'.repeat(64),
      hashDurationMs: 0.1,
      status: 'clutter',
    };
    const f2: DesktopFile = { ...f1, id: 'c2', sourcePath: 'C:\\Users\\Alex\\Desktop\\B\\notes.txt' };
    const existing = buildDestinationPath(f1, DEFAULT_SORTING_RULES);
    const resolved = resolveUniqueDestinationPaths([f1, f2], DEFAULT_SORTING_RULES, [existing]);
    assert.notEqual(resolved.get('c1'), existing);
    assert.notEqual(resolved.get('c2'), existing);
    assert.notEqual(resolved.get('c1'), resolved.get('c2'));
    assert.ok(resolved.get('c1')!.endsWith('notes (1).txt'));
    assert.ok(resolved.get('c2')!.endsWith('notes (2).txt'));
  });

  await test('Enforces Space Guard on D:/E:/F: while explicitly exempting C:', () => {
    const cDrive = INITIAL_DRIVES.find((d) => d.letter === 'C:')!;
    const fDrive = INITIAL_DRIVES.find((d) => d.letter === 'F:')!;
    const cCheck = checkDriveSpaceGuard({ ...cDrive, usedBytes: cDrive.totalBytes - 1024 }, 500e9, 10);
    assert.equal(cCheck.allowed, true);
    assert.equal(cCheck.exempt, true);

    const fCheck = checkDriveSpaceGuard(fDrive, 6 * 1024 ** 3, 5);
    assert.equal(fCheck.allowed, false);
    assert.equal(fCheck.exempt, false);
  });

  await test('Escapes CSV formula injection triggers (=, +, -, @)', () => {
    assert.equal(escapeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);
    assert.equal(escapeCsvCell('+1+1'), `"'+1+1"`);
    assert.equal(escapeCsvCell('-cmd'), `"'-cmd"`);
    assert.equal(escapeCsvCell('@SUM'), `"'@SUM"`);
    assert.equal(escapeCsvCell('normal_file.pdf'), `"normal_file.pdf"`);
  });

  await test('Validates Win11 Installer ZIP CRC-32 checksums and PowerShell hardening', () => {
    const bundle = getInstallerBundleContents(DEFAULT_SORTING_RULES, {
      createDesktopShortcut: true,
      createStartMenuShortcut: true,
      enableScheduledSweep: true,
      sweepIntervalMinutes: 30,
      launchAfterInstall: true,
    });
    const zipBytes = buildZipArchiveBytes(
      bundle.map((f) => ({ name: f.name, content: f.content, binaryBytes: f.binaryBytes }))
    );
    const zipCheck = verifyZipArchiveBytes(zipBytes);
    assert.equal(zipCheck.valid, true, zipCheck.error);
    assert.equal(zipCheck.entryCount, 8);
    assert.ok(zipCheck.entries.every((e) => e.crcMatch));
    assert.ok(
      zipCheck.entries.every((e) => e.name.startsWith('LitDesktop/')),
      'All ZIP entries must be placed inside the LitDesktop/ folder'
    );

    const installPs1 = bundle.find((f) => f.name === 'LitDesktop/Install_LitDesktop.ps1')!.content;
    const appPs1 = bundle.find((f) => f.name === 'LitDesktop/LitDesktop_App.ps1')!.content;
    const icoBytes = bundle.find((f) => f.name === 'LitDesktop/LitDesktop.ico')?.binaryBytes;
    const companion = generateWin11PowerShellScript(DEFAULT_SORTING_RULES);

    assert.ok(icoBytes && icoBytes.length === 4286 && icoBytes[2] === 1, 'Bundle must contain valid 32x32 .ico');
    assert.ok(installPs1.includes('-STA'), 'GUI shortcuts/launchers must pass -STA');
    assert.ok(installPs1.includes('-Mode App'), 'Default shortcut must launch full LitDesktop Edge app mode');
    assert.ok(installPs1.includes('LitDesktop.ico'), 'Installer must wire LitDesktop.ico to shortcuts');
    assert.ok(!/^(?!\s*#).*\bImport-Csv\b/im.test(appPs1), 'Must avoid Import-Csv command crash in Windows PowerShell 5.1');
    assert.ok(appPs1.includes('ConvertFrom-Csv'), 'Must use PS 5.1 safe Get-Content -Encoding UTF8 | ConvertFrom-Csv');
    assert.ok(appPs1.includes('-LiteralPath'), 'Must use -LiteralPath to safely handle brackets in filenames');
    assert.ok(!/\[ref\]/i.test(appPs1), 'Must avoid fragile [ref] parameter wrapping that triggers Argument types do not match in PS 5.1');
    assert.ok(appPs1.includes('Copy-Item -LiteralPath'), 'Must keep fallback cross-volume folder copy');
    assert.ok(appPs1.includes('robocopy.exe') && appPs1.includes('/MT:16'), 'Must use multi-threaded robocopy /MT:16 for fast folder moves');
    assert.ok(appPs1.includes('4194304'), 'Must use 4 MB sequential FileStream buffer for fast multi-GB cross-drive transfers');
    assert.ok(appPs1.includes('LitDesktop_HashCache.json'), 'Must persist SHA-256 hash cache to skip redundant reads');
    assert.ok(appPs1.includes('Flush-LedgerRows'), 'Must batch-flush CSV ledger rows in one disk write');
    assert.ok(appPs1.includes('Start-DesktopAppServerAndLaunchEdge'), 'Must include Edge --app bridge server');
    assert.ok(appPs1.includes('Show-MovingProgressAndRun'), 'Must include WPF bottle-cap spin move animation');
    assert.ok(appPs1.includes('Show-CelebrationWindow'), 'Must include WPF celebration modal');
    assert.ok(appPs1.includes("notmatch '^[A-Za-z]:'"), 'Folder picker must guard UNC paths');
    assert.ok(appPs1.includes('Join-Path $driveRoot'), 'Drive root must include trailing backslash for Join-Path');
    assert.ok(appPs1.includes('Protect-CsvCell'), 'PowerShell ledger export must neutralize CSV formula injection');
    assert.ok(companion.includes('-Encoding UTF8'), 'Companion script CSV must specify UTF8');
    assert.ok(companion.includes('-LiteralPath'), 'Companion script must use -LiteralPath');
    assert.ok(companion.includes('robocopy.exe') && companion.includes('4194304'), 'Companion script must include multi-GB transfer optimizations');

    const bundleWithUi = getInstallerBundleContents(
      DEFAULT_SORTING_RULES,
      {
        createDesktopShortcut: true,
        createStartMenuShortcut: true,
        enableScheduledSweep: true,
        sweepIntervalMinutes: 30,
        launchAfterInstall: true,
      },
      '<!doctype html><html><head><title>LitDesktop</title></head><body></body></html>'
    );
    assert.equal(bundleWithUi.length, 9);
    assert.ok(bundleWithUi.some((f) => f.name === 'LitDesktop/LitDesktop_UI.html'));
  });

  await test('Utility formatting & classification edge cases (archives, unknown, extensionless, folders)', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(-50), '0 B');
    assert.equal(classifyExtension('.PDF'), 'Documents');
    assert.equal(classifyExtension('.rar'), 'Archives');
    assert.equal(classifyExtension('7z'), 'Archives');
    assert.equal(classifyExtension('zip'), 'Archives');
    assert.equal(classifyExtension('tar'), 'Archives');
    assert.equal(classifyExtension('gz'), 'Archives');
    assert.equal(classifyExtension('iso'), 'Archives');
    assert.equal(classifyExtension('lnk'), 'Shortcuts');
    assert.equal(classifyExtension('', true), 'Folders');
    assert.equal(classifyExtension('folder', true), 'Folders');
    assert.equal(classifyExtension('unknown_ext'), 'Other');
    assert.equal(classifyExtension(''), 'Other');
  });

  await test('5,000-file full stress benchmark & throughput assertion', async () => {
    const report = await runFullStressBenchmark(5000, DEFAULT_SORTING_RULES, INITIAL_DRIVES);
    assert.equal(report.scale, 5000);
    assert.equal(report.AssertionsPassed, report.AssertionsTotal);
    assert.ok(report.duplicateGroupsDetected > 0);
    assert.ok(report.totalDurationMs < 15000, `Expected <15s, took ${report.totalDurationMs.toFixed(1)}ms`);
    console.log(
      `        -> 5,000 files hashed in ${report.hashDurationMs.toFixed(1)} ms (${report.hashThroughputFilesPerSec} files/s), ${report.duplicateGroupsDetected} dup groups`
    );
  });

  console.log(`\nAll ${passed} automated audit & stress tests passed in ${(performance.now() - startAll).toFixed(1)} ms.\n`);
}

main().catch((err) => {
  console.error('\nTEST FAILURE:', err);
  process.exit(1);
});
