import type { SortingRules } from '../types.ts';
import { normalizeDriveLetter, sanitizeBaseFolder, sanitizeWindowsSegment } from './hashAndFormat.ts';

export interface InstallerOptions {
  createDesktopShortcut: boolean;
  createStartMenuShortcut: boolean;
  enableScheduledSweep: boolean;
  sweepIntervalMinutes: number;
  launchAfterInstall: boolean;
}

export interface InstallerFilePreview {
  name: string;
  sizeBytes: number;
  description: string;
  content: string;
  binaryBytes?: Uint8Array;
}

export interface ZipVerificationResult {
  valid: boolean;
  entryCount: number;
  entries: Array<{ name: string; sizeBytes: number; crc32: number; crcMatch: boolean }>;
  error?: string;
}

// Standard IEEE 802.3 CRC-32 lookup table
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Generates a valid 32x32 32-bit BGRA Windows .ico file depicting
 * a lit joint inside an orange circle.
 */
export function buildLitDesktopIcoBytes(): Uint8Array {
  const w = 32;
  const h = 32;
  const xorSize = w * h * 4;
  const andSize = (w / 8) * h; // 128 bytes
  const bmpHeaderSize = 40;
  const bytesInRes = bmpHeaderSize + xorSize + andSize;
  const imageOffset = 6 + 16; // 22

  const out = new Uint8Array(imageOffset + bytesInRes);
  const view = new DataView(out.buffer);

  // ICONDIR (6 bytes)
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, 1, true);

  // ICONDIRENTRY (16 bytes)
  out[6] = w;
  out[7] = h;
  out[8] = 0;
  out[9] = 0;
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, bytesInRes, true);
  view.setUint32(18, imageOffset, true);

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(22, bmpHeaderSize, true);
  view.setInt32(26, w, true);
  view.setInt32(30, h * 2, true); // XOR + AND mask height
  view.setUint16(34, 1, true);
  view.setUint16(36, 32, true);
  view.setUint32(38, 0, true); // BI_RGB
  view.setUint32(42, xorSize + andSize, true);

  const distSeg = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
    const vx = bx - ax;
    const vy = by - ay;
    const lenSq = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
    const dx = px - (ax + t * vx);
    const dy = py - (ay + t * vy);
    return { dist: Math.hypot(dx, dy), t };
  };

  const pixelBase = imageOffset + bmpHeaderSize;
  const andBase = pixelBase + xorSize;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cx = x - 15.5;
      const cy = y - 15.5;
      const r = Math.hypot(cx, cy);

      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;

      if (r <= 14.8) {
        alpha = r > 13.8 ? Math.round((14.8 - r) * 255) : 255;
        const light = Math.max(0, 1 - Math.hypot(x - 11.5, y - 10.5) / 22);
        if (r > 13.1) {
          red = 194;
          green = 65;
          blue = 12;
        } else {
          red = Math.round(234 + light * 20);
          green = Math.round(88 + light * 62);
          blue = Math.round(12 + light * 48);
        }

        const s1 = distSeg(x, y, 22.8, 10.2, 23.8, 5.2).dist;
        const s2 = distSeg(x, y, 25.0, 11.4, 25.8, 6.4).dist;
        if (s1 < 1.05 || s2 < 0.95) {
          red = Math.round(red * 0.4 + 255 * 0.6);
          green = Math.round(green * 0.4 + 247 * 0.6);
          blue = Math.round(blue * 0.4 + 237 * 0.6);
        }

        const cherryDist = Math.hypot(x - 23.8, y - 13.2);
        if (cherryDist < 3.6) {
          const glow = Math.max(0, 1 - cherryDist / 3.6) * 0.65;
          red = Math.min(255, Math.round(red * (1 - glow) + 254 * glow));
          green = Math.min(255, Math.round(green * (1 - glow) + 230 * glow));
          blue = Math.min(255, Math.round(blue * (1 - glow) + 120 * glow));
        }

        const body = distSeg(x, y, 7.5, 22.8, 23.2, 13.4);
        const halfWidth = 1.15 + body.t * 0.95;
        if (body.dist <= halfWidth) {
          if (body.t < 0.24) {
            red = 231;
            green = 216;
            blue = 185;
          } else if (body.t < 0.9) {
            red = 255;
            green = 251;
            blue = 235;
          } else {
            red = 71;
            green = 85;
            blue = 105;
          }
        }

        if (cherryDist < 1.85) {
          if (cherryDist < 1.0) {
            red = 254;
            green = 240;
            blue = 138;
          } else {
            red = 220;
            green = 38;
            blue = 38;
          }
        }
      }

      const bmpY = h - 1 - y;
      const pOff = pixelBase + (bmpY * w + x) * 4;
      out[pOff] = blue;
      out[pOff + 1] = green;
      out[pOff + 2] = red;
      out[pOff + 3] = alpha;

      if (alpha === 0) {
        const byteIdx = andBase + bmpY * 4 + (x >> 3);
        out[byteIdx] |= 1 << (7 - (x & 7));
      }
    }
  }

  return out;
}

export function buildZipArchive(
  files: Array<{ name: string; content: string; binaryBytes?: Uint8Array }>
): Blob {
  const bytes = buildZipArchiveBytes(files);
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Blob([copy], { type: 'application/zip' });
}

export function buildZipArchiveBytes(
  files: Array<{ name: string; content: string; binaryBytes?: Uint8Array }>
): Uint8Array {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = file.binaryBytes
      ? file.binaryBytes
      : encoder.encode(file.content.replace(/\r?\n/g, '\r\n'));
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralDirSize = centralChunks.reduce((sum, c) => sum + c.length, 0);

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralDirSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const chunk of localChunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  out.set(eocd, cursor);
  return out;
}

export function verifyZipArchiveBytes(zipBytes: Uint8Array): ZipVerificationResult {
  if (zipBytes.length < 22) {
    return { valid: false, entryCount: 0, entries: [], error: 'Archive shorter than 22-byte EOCD record' };
  }

  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const eocdOffset = zipBytes.length - 22;
  const eocdSig = view.getUint32(eocdOffset, true);
  if (eocdSig !== 0x06054b50) {
    return { valid: false, entryCount: 0, entries: [], error: 'Missing EOCD signature 0x06054b50' };
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralSize = view.getUint32(eocdOffset + 12, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);

  if (centralOffset + centralSize !== eocdOffset) {
    return { valid: false, entryCount: 0, entries: [], error: 'Central directory offset/size mismatch' };
  }

  const decoder = new TextDecoder();
  const entries: ZipVerificationResult['entries'] = [];
  let cdCursor = centralOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (cdCursor + 46 > eocdOffset) {
      return { valid: false, entryCount: entries.length, entries, error: 'Truncated central directory header' };
    }
    const cdSig = view.getUint32(cdCursor, true);
    if (cdSig !== 0x02014b50) {
      return { valid: false, entryCount: entries.length, entries, error: `Invalid central header signature at entry ${i}` };
    }

    const expectedCrc = view.getUint32(cdCursor + 16, true);
    const uncompressedSize = view.getUint32(cdCursor + 24, true);
    const nameLen = view.getUint16(cdCursor + 28, true);
    const extraLen = view.getUint16(cdCursor + 30, true);
    const commentLen = view.getUint16(cdCursor + 32, true);
    const localOffset = view.getUint32(cdCursor + 42, true);

    const name = decoder.decode(zipBytes.subarray(cdCursor + 46, cdCursor + 46 + nameLen));
    cdCursor += 46 + nameLen + extraLen + commentLen;

    if (localOffset + 30 > centralOffset) {
      return { valid: false, entryCount: entries.length, entries, error: `Invalid local header offset for ${name}` };
    }
    const localSig = view.getUint32(localOffset, true);
    if (localSig !== 0x04034b50) {
      return { valid: false, entryCount: entries.length, entries, error: `Missing local signature for ${name}` };
    }

    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + uncompressedSize;
    if (dataEnd > centralOffset) {
      return { valid: false, entryCount: entries.length, entries, error: `Truncated payload for ${name}` };
    }

    const actualCrc = crc32(zipBytes.subarray(dataStart, dataEnd));
    const crcMatch = actualCrc === expectedCrc;
    entries.push({ name, sizeBytes: uncompressedSize, crc32: actualCrc, crcMatch });
    if (!crcMatch) {
      return { valid: false, entryCount: entries.length, entries, error: `CRC-32 mismatch for ${name}` };
    }
  }

  return { valid: true, entryCount: entries.length, entries };
}

function buildConfigJson(rules: SortingRules): string {
  return JSON.stringify(
    {
      destinationDrive: normalizeDriveLetter(rules.destinationDrive),
      baseFolder: sanitizeBaseFolder(rules.baseFolder),
      dateBasis: rules.dateBasis,
      datePattern: rules.datePattern,
      includeCategorySubfolder: rules.includeCategorySubfolder,
      minAgeDays: rules.minAgeDays,
      preserveShortcuts: rules.preserveShortcuts,
      safetyMarginPercent: rules.safetyMarginPercent,
      promptForDestinationBeforeMove: rules.promptForDestinationBeforeMove,
      categoryOverrides: {
        Documents: sanitizeWindowsSegment(rules.categoryOverrides.Documents, 'Documents'),
        Images: sanitizeWindowsSegment(rules.categoryOverrides.Images, 'Pictures'),
        Archives: sanitizeWindowsSegment(rules.categoryOverrides.Archives, 'Archives'),
        Installers: sanitizeWindowsSegment(rules.categoryOverrides.Installers, 'Installers'),
        Code: sanitizeWindowsSegment(rules.categoryOverrides.Code, 'Scripts & Logs'),
        Media: sanitizeWindowsSegment(rules.categoryOverrides.Media, 'Media'),
        Shortcuts: 'Shortcuts',
        Folders: sanitizeWindowsSegment(rules.categoryOverrides.Folders || 'Folders', 'Folders'),
        Other: sanitizeWindowsSegment(rules.categoryOverrides.Other, 'Misc'),
      },
    },
    null,
    2
  );
}

function buildInstallCmd(): string {
  return `@echo off
setlocal
title LitDesktop Windows 11 Installer
echo.
echo Installing LitDesktop for Windows 11...
echo.
powershell.exe -STA -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install_LitDesktop.ps1"
if errorlevel 1 (
    echo.
    echo Installation encountered an error. Press any key to close.
    pause >nul
)
`;
}

function buildUninstallCmd(): string {
  return `@echo off
setlocal
title LitDesktop Windows 11 Uninstaller
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Uninstall_LitDesktop.ps1"
pause
`;
}

function buildInstallPs1(options: InstallerOptions): string {
  return `$ErrorActionPreference = "Stop"

$InstallDir = Join-Path $env:LOCALAPPDATA "LitDesktop"
$SourceDir  = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Installing LitDesktop to $InstallDir ..." -ForegroundColor Cyan
if (-not (Test-Path -LiteralPath $InstallDir)) {
    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
}

Copy-Item -LiteralPath (Join-Path $SourceDir "LitDesktop_App.ps1") -Destination (Join-Path $InstallDir "LitDesktop_App.ps1") -Force
Copy-Item -LiteralPath (Join-Path $SourceDir "LitDesktop_Config.json") -Destination (Join-Path $InstallDir "LitDesktop_Config.json") -Force
Copy-Item -LiteralPath (Join-Path $SourceDir "Uninstall_LitDesktop.ps1") -Destination (Join-Path $InstallDir "Uninstall_LitDesktop.ps1") -Force
if (Test-Path -LiteralPath (Join-Path $SourceDir "LitDesktop.ico")) {
    Copy-Item -LiteralPath (Join-Path $SourceDir "LitDesktop.ico") -Destination (Join-Path $InstallDir "LitDesktop.ico") -Force
}
if (Test-Path -LiteralPath (Join-Path $SourceDir "LitDesktop_UI.html")) {
    Copy-Item -LiteralPath (Join-Path $SourceDir "LitDesktop_UI.html") -Destination (Join-Path $InstallDir "LitDesktop_UI.html") -Force
}

$IconPath = Join-Path $InstallDir "LitDesktop.ico"
$ShortcutIcon = if (Test-Path -LiteralPath $IconPath) { $IconPath } else { "$env:SystemRoot\\System32\\shell32.dll,3" }

$LauncherCmd = @"
@echo off
start "" /min powershell.exe -STA -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%LOCALAPPDATA%\\LitDesktop\\LitDesktop_App.ps1" -Mode App
"@
Set-Content -Path (Join-Path $InstallDir "Launch_LitDesktop.cmd") -Value $LauncherCmd -Encoding ASCII

$WpfLauncherCmd = @"
@echo off
start "" /min powershell.exe -STA -NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File "%LOCALAPPDATA%\\LitDesktop\\LitDesktop_App.ps1" -Mode Gui
"@
Set-Content -Path (Join-Path $InstallDir "Launch_LitDesktop_WPF.cmd") -Value $WpfLauncherCmd -Encoding ASCII

$WshShell = New-Object -ComObject WScript.Shell

${
  options.createStartMenuShortcut
    ? `$StartMenuDir = Join-Path $env:APPDATA "Microsoft\\Windows\\Start Menu\\Programs"
$StartShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuDir "LitDesktop.lnk"))
$StartShortcut.TargetPath = "powershell.exe"
$StartShortcut.Arguments = "-STA -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstallDir\\LitDesktop_App.ps1\`" -Mode App"
$StartShortcut.WorkingDirectory = $InstallDir
$StartShortcut.IconLocation = $ShortcutIcon
$StartShortcut.Description = "LitDesktop - Windows 11 Desktop Organizer & SHA-256 Deduplicator"
$StartShortcut.Save()
Write-Host "Created Start Menu shortcut." -ForegroundColor Green`
    : '# Start Menu shortcut skipped by user preference'
}

${
  options.createDesktopShortcut
    ? `$DesktopDir = [Environment]::GetFolderPath("Desktop")
$DeskShortcut = $WshShell.CreateShortcut((Join-Path $DesktopDir "LitDesktop.lnk"))
$DeskShortcut.TargetPath = "powershell.exe"
$DeskShortcut.Arguments = "-STA -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstallDir\\LitDesktop_App.ps1\`" -Mode App"
$DeskShortcut.WorkingDirectory = $InstallDir
$DeskShortcut.IconLocation = $ShortcutIcon
$DeskShortcut.Description = "LitDesktop - Windows 11 Desktop Organizer & SHA-256 Deduplicator"
$DeskShortcut.Save()
Write-Host "Created Desktop shortcut." -ForegroundColor Green`
    : '# Desktop shortcut skipped by user preference'
}

${
  options.enableScheduledSweep
    ? `$TaskName = "LitDesktop_AutoOrganize"
$TaskAction = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstallDir\\LitDesktop_App.ps1\`" -Mode Organize"
$TaskTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes ${options.sweepIntervalMinutes})
$TaskSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName $TaskName -Action $TaskAction -Trigger $TaskTrigger -Settings $TaskSettings -Description "Automated LitDesktop Windows 11 Desktop cleanup" -Force | Out-Null
Write-Host "Registered background sweep task every ${options.sweepIntervalMinutes} minutes." -ForegroundColor Green`
    : '# Background scheduled task skipped by user preference'
}

Write-Host ""
Write-Host "LitDesktop installed successfully!" -ForegroundColor Green
${
  options.launchAfterInstall
    ? `Start-Process powershell.exe -ArgumentList "-STA -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstallDir\\LitDesktop_App.ps1\`" -Mode App"`
    : ''
}
`;
}

function buildUninstallPs1(): string {
  return `$ErrorActionPreference = "SilentlyContinue"
$InstallDir = Join-Path $env:LOCALAPPDATA "LitDesktop"

Unregister-ScheduledTask -TaskName "LitDesktop_AutoOrganize" -Confirm:$false

$StartShortcut = Join-Path $env:APPDATA "Microsoft\\Windows\\Start Menu\\Programs\\LitDesktop.lnk"
if (Test-Path -LiteralPath $StartShortcut) { Remove-Item -LiteralPath $StartShortcut -Force }

$DeskShortcut = Join-Path ([Environment]::GetFolderPath("Desktop")) "LitDesktop.lnk"
if (Test-Path -LiteralPath $DeskShortcut) { Remove-Item -LiteralPath $DeskShortcut -Force }

if (Test-Path -LiteralPath $InstallDir) {
    Remove-Item -LiteralPath $InstallDir -Recurse -Force
}

Write-Host "LitDesktop has been uninstalled. Your organized folders and files were untouched." -ForegroundColor Green
`;
}

function buildLitDesktopAppPs1(): string {
  return `param(
    [ValidateSet("App", "Gui", "Organize", "Deduplicate")]
    [string]$Mode = "App"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName Microsoft.VisualBasic

$AppDir     = Split-Path -Parent $MyInvocation.MyCommand.Path
$ConfigPath = Join-Path $AppDir "LitDesktop_Config.json"
$LedgerPath = Join-Path $AppDir "LitDesktop_Audit.csv"
$StatsPath  = Join-Path $AppDir "LitDesktop_Stats.json"
$UiHtmlPath    = Join-Path $AppDir "LitDesktop_UI.html"
$IcoPath       = Join-Path $AppDir "LitDesktop.ico"
$HashCachePath = Join-Path $AppDir "LitDesktop_HashCache.json"
$script:HashCacheMem = $null

function Get-Config {
    if (Test-Path -LiteralPath $ConfigPath) {
        try {
            $parsed = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($null -ne $parsed) {
                if (-not ($parsed.categoryOverrides.PSObject.Properties.Name -contains 'Folders')) {
                    $parsed.categoryOverrides | Add-Member -NotePropertyName 'Folders' -NotePropertyValue 'Folders' -Force
                }
                return $parsed
            }
        } catch {}
    }
    return [PSCustomObject]@{
        destinationDrive = "D:"
        baseFolder = "OrganizedDesktop"
        dateBasis = "modifiedAt"
        datePattern = "YYYY/MM-Month"
        includeCategorySubfolder = $true
        minAgeDays = 0
        preserveShortcuts = $true
        autoCleanEnabled = $true
        safetyMarginPercent = 5
        promptForDestinationBeforeMove = $true
        categoryOverrides = [PSCustomObject]@{
            Documents = "Documents"; Images = "Pictures"; Archives = "Archives";
            Installers = "Installers"; Code = "Scripts & Logs"; Media = "Media";
            Shortcuts = "Shortcuts"; Folders = "Folders"; Other = "Misc"
        }
    }
}

function Save-Config($ConfigObj) {
    $ConfigObj | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $ConfigPath -Encoding UTF8
}

function Get-JobStats {
    if (Test-Path -LiteralPath $StatsPath) {
        try {
            $s = Get-Content -LiteralPath $StatsPath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($null -ne $s) {
                return [PSCustomObject]@{
                    jobsCompletedCount = [int]$s.jobsCompletedCount
                    lifetimeFiles = [long]$s.lifetimeFiles
                    lifetimeBytes = [long]$s.lifetimeBytes
                }
            }
        } catch {}
    }
    return [PSCustomObject]@{
        jobsCompletedCount = 0
        lifetimeFiles = [long]0
        lifetimeBytes = [long]0
    }
}

function Update-JobStats([string]$JobType, [int]$DeclutteredCount, [long]$DeclutteredBytes, [string]$DestSummary) {
    $cur = Get-JobStats
    $next = [PSCustomObject]@{
        jobsCompletedCount = $cur.jobsCompletedCount + 1
        lifetimeFiles = $cur.lifetimeFiles + $DeclutteredCount
        lifetimeBytes = $cur.lifetimeBytes + $DeclutteredBytes
    }
    $next | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $StatsPath -Encoding UTF8

    $estMins = [math]::Max(5, [math]::Round(($DeclutteredCount * 0.8) + ($DeclutteredBytes / 52428800.0) + $(if ($JobType -eq "deduplicate") { 4 } else { 2 })))
    return [PSCustomObject]@{
        jobType = $JobType
        filesDecluttered = $DeclutteredCount
        bytesDecluttered = $DeclutteredBytes
        jobNumber = $next.jobsCompletedCount
        lifetimeFiles = $next.lifetimeFiles
        lifetimeBytes = $next.lifetimeBytes
        estimatedMinutesSaved = $estMins
        destinationSummary = $DestSummary
        completedAt = (Get-Date).ToString("o")
    }
}

function Get-ReadyDrives {
    $drives = @()
    foreach ($d in ([System.IO.DriveInfo]::GetDrives())) {
        try {
            if (-not $d.IsReady) { continue }
            if ($d.DriveType -notin [System.IO.DriveType]::Fixed, [System.IO.DriveType]::Removable) { continue }
            $letter = $d.Name.TrimEnd('\\').ToUpper()
            $label = if ([string]::IsNullOrWhiteSpace($d.VolumeLabel)) {
                if ($letter -eq "C:") { "Windows System Drive" } else { "Local Drive" }
            } else { $d.VolumeLabel }
            $drives += [PSCustomObject]@{
                letter = $letter
                label = $label
                fileSystem = $d.DriveFormat
                totalBytes = [long]$d.TotalSize
                usedBytes = [long]($d.TotalSize - $d.AvailableFreeSpace)
                exemptFromSpaceCheck = ($letter -eq "C:")
            }
        } catch {}
    }
    return @($drives)
}

function Format-ByteSize([long]$Bytes) {
    if ($Bytes -ge 1GB) { return "$([math]::Round($Bytes / 1GB, 2)) GB" }
    if ($Bytes -ge 1MB) { return "$([math]::Round($Bytes / 1MB, 2)) MB" }
    if ($Bytes -ge 1KB) { return "$([math]::Round($Bytes / 1KB, 1)) KB" }
    return "$Bytes B"
}

function Select-DestinationFolder($CurrentConfig) {
    $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
    $dlg.Description = "Choose any local drive folder where organized Desktop files, archives, folders & shortcuts will move"
    $dlg.ShowNewFolderButton = $true
    $driveRoot = "$($CurrentConfig.destinationDrive.TrimEnd('\\'))\\"
    $currentRoot = Join-Path $driveRoot $CurrentConfig.baseFolder
    if (Test-Path -LiteralPath $currentRoot) { $dlg.SelectedPath = $currentRoot }
    elseif (Test-Path -LiteralPath $driveRoot) { $dlg.SelectedPath = $driveRoot }
    else { $dlg.SelectedPath = "C:\\" }

    if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
        $picked = $dlg.SelectedPath.Trim()
        if ($picked -notmatch '^[A-Za-z]:') {
            [System.Windows.MessageBox]::Show(
                "Please choose a local drive folder (for example C:\\OrganizedDesktop or D:\\OrganizedDesktop). Network UNC paths cannot be inspected for free disk space.",
                "Unsupported Destination Path",
                [System.Windows.MessageBoxButton]::OK,
                [System.Windows.MessageBoxImage]::Warning
            ) | Out-Null
            return $false
        }
        $drivePart = $picked.Substring(0, 2).ToUpper()
        $folderPart = $picked.Substring(2).TrimStart('\\', '/')
        if ([string]::IsNullOrWhiteSpace($folderPart)) { $folderPart = "OrganizedDesktop" }
        $CurrentConfig.destinationDrive = $drivePart
        $CurrentConfig.baseFolder = $folderPart
        Save-Config $CurrentConfig
        return $true
    }
    return $false
}

function Get-CategoryKey([string]$Ext, [bool]$IsFolder) {
    if ($IsFolder) { return "Folders" }
    $c = $Ext.ToLower().TrimStart('.')
    if ($c -in 'pdf','docx','doc','docm','xlsx','xls','xlsm','xlsb','pptx','ppt','pptm','txt','md','csv','tsv','rtf','odt','ods','odp','epub','pages','numbers','key','one') { return "Documents" }
    if ($c -in 'png','jpg','jpeg','webp','gif','svg','bmp','heic','heif','raw','cr2','nef','arw','dng','ico','tif','tiff','psd','ai','eps') { return "Images" }
    if ($c -in 'zip','rar','7z','tar','gz','tgz','bz2','tbz2','xz','txz','zst','iso','img','cab','wim','ace','arj','lzh','z') { return "Archives" }
    if ($c -in 'exe','msi','msix','msixbundle','appx','appxbundle','bat','cmd','vbs','reg','inf') { return "Installers" }
    if ($c -in 'ts','tsx','js','jsx','mjs','cjs','py','ps1','psm1','psd1','sh','bash','json','xml','sql','yaml','yml','toml','ini','cfg','conf','html','htm','css','scss','log','c','cpp','h','hpp','cs','java','go','rs','php','rb','ipynb') { return "Code" }
    if ($c -in 'mp4','mov','mkv','avi','wmv','flv','webm','m4v','mp3','wav','flac','aac','ogg','wma','m4a','opus','mid','midi') { return "Media" }
    if ($c -in 'lnk','url','webloc','desktop') { return "Shortcuts" }
    return "Other"
}

function Get-CategoryFolderName([string]$Ext, [bool]$IsFolder, $Config) {
    $key = Get-CategoryKey $Ext $IsFolder
    $val = $Config.categoryOverrides.$key
    if ([string]::IsNullOrWhiteSpace($val)) {
        if ($key -eq "Other") { return "Misc" }
        if ($key -eq "Code") { return "Scripts & Logs" }
        if ($key -eq "Images") { return "Pictures" }
        return $key
    }
    return $val
}

function Get-SafeStringSha256([string]$Text) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
        $hashBytes = $sha.ComputeHash($bytes)
        return ([System.BitConverter]::ToString($hashBytes) -replace '-', '').ToLower()
    } finally {
        $sha.Dispose()
    }
}

function Test-IsCloudOnlyPlaceholder($Item) {
    # Skip content reads for OneDrive Files On-Demand cloud-only placeholders (Offline=0x1000, RecallOnDataAccess=0x00400000)
    $attrVal = [int]$Item.Attributes
    return (($attrVal -band 0x00401000) -ne 0)
}

function Load-HashCache {
    if ($null -ne $script:HashCacheMem) { return $script:HashCacheMem }
    $map = @{}
    if (Test-Path -LiteralPath $HashCachePath) {
        try {
            $parsed = Get-Content -LiteralPath $HashCachePath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($null -ne $parsed) {
                foreach ($prop in $parsed.PSObject.Properties) {
                    $map[$prop.Name] = [string]$prop.Value
                }
            }
        } catch {}
    }
    $script:HashCacheMem = $map
    return $script:HashCacheMem
}

function Save-HashCache($CacheMap) {
    try {
        if ($CacheMap.Count -gt 4000) {
            # Trim oversized cache cleanly
            $trimmed = @{}
            $i = 0
            foreach ($k in $CacheMap.Keys) {
                $trimmed[$k] = $CacheMap[$k]
                $i++
                if ($i -ge 2500) { break }
            }
            $CacheMap = $trimmed
            $script:HashCacheMem = $trimmed
        }
        $CacheMap | ConvertTo-Json -Depth 3 -Compress | Set-Content -LiteralPath $HashCachePath -Encoding UTF8
    } catch {}
}

function Get-ItemSizeFast($Item) {
    if ($Item.PSIsContainer) {
        $total = [long]0
        $cnt = 0
        try {
            $dirInfo = [System.IO.DirectoryInfo]::new($Item.FullName)
            foreach ($fi in $dirInfo.EnumerateFiles("*", [System.IO.SearchOption]::AllDirectories)) {
                $total += $fi.Length
                $cnt++
            }
        } catch {
            $subFiles = @(Get-ChildItem -LiteralPath $Item.FullName -File -Recurse -Force -ErrorAction SilentlyContinue)
            $sum = ($subFiles | Measure-Object -Property Length -Sum).Sum
            $total = if ($null -ne $sum) { [long]$sum } else { [long]0 }
            $cnt = $subFiles.Count
        }
        return [PSCustomObject]@{ SizeBytes = $total; ChildCount = $cnt }
    }
    $len = if ($null -ne $Item.Length) { [long]$Item.Length } else { [long]0 }
    return [PSCustomObject]@{ SizeBytes = $len; ChildCount = 0 }
}

function Get-ItemFingerprint($Item, [bool]$AllowFullDiskHash = $true) {
    if ($Item.PSIsContainer) {
        $metrics = Get-ItemSizeFast $Item
        $h = Get-SafeStringSha256 "FOLDER|$($Item.FullName)|$($metrics.SizeBytes)|$($Item.LastWriteTimeUtc.Ticks)"
        return [PSCustomObject]@{ Hash = $h; SizeBytes = $metrics.SizeBytes; ChildCount = $metrics.ChildCount }
    }
    $len = if ($null -ne $Item.Length) { [long]$Item.Length } else { [long]0 }
    $cache = Load-HashCache
    $cacheKey = "$($Item.FullName.ToLower())|$len|$($Item.LastWriteTimeUtc.Ticks)"
    if ($cache.ContainsKey($cacheKey)) {
        return [PSCustomObject]@{ Hash = $cache[$cacheKey]; SizeBytes = $len; ChildCount = 0 }
    }
    if (-not $AllowFullDiskHash -or (Test-IsCloudOnlyPlaceholder $Item)) {
        $h = Get-SafeStringSha256 "FAST|$len|$($Item.LastWriteTimeUtc.Ticks)|$($Item.Name)"
        return [PSCustomObject]@{ Hash = $h; SizeBytes = $len; ChildCount = 0 }
    }
    try {
        $h = (Get-FileHash -LiteralPath $Item.FullName -Algorithm SHA256).Hash.ToLower()
        $cache[$cacheKey] = $h
        return [PSCustomObject]@{ Hash = $h; SizeBytes = $len; ChildCount = 0 }
    } catch {
        $h = Get-SafeStringSha256 "LOCKED|$($Item.FullName)|$len|$($Item.LastWriteTimeUtc.Ticks)"
        return [PSCustomObject]@{ Hash = $h; SizeBytes = $len; ChildCount = 0 }
    }
}

function Test-IsProtectedDesktopSystemItem($Item) {
    $n = $Item.Name.ToLower()
    if ($n -in 'desktop.ini','thumbs.db','$recycle.bin','system volume information') { return $true }
    if ($Item.PSIsContainer -and (($Item.Attributes -band [System.IO.FileAttributes]::System) -ne 0)) { return $true }
    return $false
}

function Test-DestinationSpace($DestDrive, $RequiredBytes, $SafetyPct) {
    $normDrive = $DestDrive.Trim().TrimEnd('\\').ToUpper()
    if ($normDrive -match '^[A-Z]$') { $normDrive = "$($normDrive):" }
    # Exempt C: drive per LitDesktop specification
    if ($normDrive -eq "C:") {
        return [PSCustomObject]@{ Allowed = $true; Message = "C: drive exempt from space guard check." }
    }
    try {
        $drive = [System.IO.DriveInfo]::new($normDrive)
        if (-not $drive.IsReady) {
            return [PSCustomObject]@{ Allowed = $false; Message = "Destination drive $normDrive is not ready or missing on this PC. Choose C: or another connected drive." }
        }
        $minFree = [math]::Round($drive.TotalSize * ($SafetyPct / 100))
        $afterFree = $drive.AvailableFreeSpace - $RequiredBytes
        if ($afterFree -lt $minFree) {
            $freeGb = [math]::Round($drive.AvailableFreeSpace / 1GB, 2)
            $reqGb  = [math]::Round($RequiredBytes / 1GB, 2)
            return [PSCustomObject]@{ Allowed = $false; Message = "Space Guard blocked transfer: $normDrive has $freeGb GB free (needs $reqGb GB + $SafetyPct% buffer)." }
        }
        return [PSCustomObject]@{ Allowed = $true; Message = "Space Guard passed on $normDrive." }
    } catch {
        return [PSCustomObject]@{ Allowed = $false; Message = "Drive $normDrive unavailable ($($_.Exception.Message)). Pick C: or an active drive." }
    }
}

function Protect-CsvCell([string]$Text) {
    if ([string]::IsNullOrEmpty($Text)) { return "" }
    if ($Text -match '^[=+\\-@]') { return "'$Text" }
    return $Text
}

function New-LedgerRowObject($Action, $FileName, $Category, $SizeBytes, $Sha256, $SourcePath, $DestPath, $Reason, $DurationMs) {
    return [PSCustomObject]@{
        Timestamp       = (Get-Date).ToString("o")
        Action          = Protect-CsvCell $Action
        FileName        = Protect-CsvCell $FileName
        Category        = Protect-CsvCell $Category
        SizeBytes       = $SizeBytes
        SHA256          = $Sha256
        SourcePath      = Protect-CsvCell $SourcePath
        DestinationPath = Protect-CsvCell $DestPath
        Reason          = Protect-CsvCell $Reason
        DurationMs      = $DurationMs
    }
}

function Flush-LedgerRows($Rows) {
    if (-not $Rows -or $Rows.Count -eq 0) { return }
    $Rows | Export-Csv -Path $LedgerPath -Append -NoTypeInformation -Encoding UTF8
}

function Write-LedgerRow($Action, $FileName, $Category, $SizeBytes, $Sha256, $SourcePath, $DestPath, $Reason, $DurationMs) {
    $row = New-LedgerRowObject $Action $FileName $Category $SizeBytes $Sha256 $SourcePath $DestPath $Reason $DurationMs
    $row | Export-Csv -Path $LedgerPath -Append -NoTypeInformation -Encoding UTF8
}

# PowerShell 5.1 safe UTF-8 CSV reader (Import-Csv does not support -Encoding in PS 5.1)
function Read-LedgerRows {
    if (-not (Test-Path -LiteralPath $LedgerPath)) { return @() }
    try {
        $lines = @(Get-Content -LiteralPath $LedgerPath -Encoding UTF8)
        if ($lines.Count -le 1) { return @() }
        return @($lines | ConvertFrom-Csv)
    } catch {
        return @()
    }
}

function Invoke-SecureWipe($FilePath) {
    if (Test-Path -LiteralPath $FilePath -PathType Container) {
        Remove-Item -LiteralPath $FilePath -Recurse -Force
        return
    }
    $len = (Get-Item -LiteralPath $FilePath -Force).Length
    if ($len -gt 0) {
        $fs = [System.IO.File]::Open($FilePath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Write)
        $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        try {
            $buf = New-Object byte[] ([math]::Min($len, 65536))
            $fs.Position = 0
            for ($pos = 0; $pos -lt $len; $pos += $buf.Length) {
                $count = [math]::Min($buf.Length, $len - $pos)
                $fs.Write($buf, 0, $count)
            }
            $fs.Flush()
            for ($i = 0; $i -lt $buf.Length; $i++) { $buf[$i] = 0xFF }
            $fs.Position = 0
            for ($pos = 0; $pos -lt $len; $pos += $buf.Length) {
                $count = [math]::Min($buf.Length, $len - $pos)
                $fs.Write($buf, 0, $count)
            }
            $fs.Flush()
            $fs.Position = 0
            for ($pos = 0; $pos -lt $len; $pos += $buf.Length) {
                $rng.GetBytes($buf)
                $count = [math]::Min($buf.Length, $len - $pos)
                $fs.Write($buf, 0, $count)
            }
            $fs.Flush()
        } finally {
            $rng.Dispose()
            $fs.Close()
        }
    }
    Remove-Item -LiteralPath $FilePath -Force
}

function Copy-FileBufferedFast([string]$SourcePath, [string]$DestPath) {
    $bufSize = 4194304 # 4 MB sequential buffer for multi-GB transfers
    $buffer = New-Object byte[] $bufSize
    $inStream = [System.IO.FileStream]::new($SourcePath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read, $bufSize, [System.IO.FileOptions]::SequentialScan)
    $outStream = [System.IO.FileStream]::new($DestPath, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None, $bufSize)
    try {
        while (($read = $inStream.Read($buffer, 0, $bufSize)) -gt 0) {
            $outStream.Write($buffer, 0, $read)
        }
        $outStream.Flush()
    } finally {
        $outStream.Dispose()
        $inStream.Dispose()
    }
    [System.IO.File]::SetCreationTimeUtc($DestPath, [System.IO.File]::GetCreationTimeUtc($SourcePath))
    [System.IO.File]::SetLastWriteTimeUtc($DestPath, [System.IO.File]::GetLastWriteTimeUtc($SourcePath))
}

function Move-ItemFaultTolerant($Item, [string]$DestPath) {
    $srcRoot = [System.IO.Path]::GetPathRoot($Item.FullName).ToUpper()
    $dstRoot = [System.IO.Path]::GetPathRoot($DestPath).ToUpper()

    if (-not $Item.PSIsContainer) {
        if (($Item.Attributes -band [System.IO.FileAttributes]::ReadOnly) -ne 0) {
            $Item.Attributes = $Item.Attributes -band (-bnot [System.IO.FileAttributes]::ReadOnly)
        }
        if ($srcRoot -eq $dstRoot) {
            # Instant O(1) NTFS metadata move on same volume (even for 2 GB+ files)
            [System.IO.File]::Move($Item.FullName, $DestPath)
        } else {
            # High-speed 4 MB sequential FileStream copy + delete across volumes
            Copy-FileBufferedFast $Item.FullName $DestPath
            Remove-Item -LiteralPath $Item.FullName -Force
        }
        return
    }

    if ($srcRoot -eq $dstRoot) {
        [System.IO.Directory]::Move($Item.FullName, $DestPath)
    } else {
        # Multi-threaded Win32 robocopy /MT:16 /MOVE /E (10x-30x faster than PowerShell Copy-Item -Recurse on GBs of folders)
        $robocopyExe = Join-Path $env:SystemRoot "System32\\robocopy.exe"
        $movedWithRobocopy = $false
        if (Test-Path -LiteralPath $robocopyExe) {
            $proc = Start-Process -FilePath $robocopyExe -ArgumentList @(
                "\`"$($Item.FullName)\`"",
                "\`"$DestPath\`"",
                "/MOVE", "/E", "/MT:16", "/R:1", "/W:1", "/NP", "/NFL", "/NDL", "/NJH", "/NJS"
            ) -WindowStyle Hidden -Wait -PassThru
            if ($proc.ExitCode -lt 8) {
                if (Test-Path -LiteralPath $Item.FullName) {
                    Remove-Item -LiteralPath $Item.FullName -Recurse -Force -ErrorAction SilentlyContinue
                }
                $movedWithRobocopy = $true
            }
        }
        if (-not $movedWithRobocopy) {
            Copy-Item -LiteralPath $Item.FullName -Destination $DestPath -Recurse -Force
            if (Test-Path -LiteralPath $DestPath) {
                Remove-Item -LiteralPath $Item.FullName -Recurse -Force
            }
        }
    }
}

function Get-DesktopFilesPayload($Config) {
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $desktop = [Environment]::GetFolderPath("Desktop")
    $rawItems = @(Get-ChildItem -LiteralPath $desktop -Force | Where-Object { -not (Test-IsProtectedDesktopSystemItem $_) })

    # Size-first collision map: only files sharing exact byte length can be SHA-256 duplicates
    $sizeCounts = @{}
    foreach ($it in $rawItems) {
        if (-not $it.PSIsContainer) {
            $k = [string]$it.Length
            $sizeCounts[$k] = $(if ($sizeCounts.ContainsKey($k)) { $sizeCounts[$k] + 1 } else { 1 })
        }
    }

    $cache = Load-HashCache
    $cacheBefore = $cache.Count
    $out = New-Object System.Collections.Generic.List[object]

    foreach ($it in $rawItems) {
        $tItem = [System.Diagnostics.Stopwatch]::StartNew()
        $shouldHash = $false
        if (-not $it.PSIsContainer) {
            $lenVal = if ($null -ne $it.Length) { [long]$it.Length } else { [long]0 }
            $shouldHash = ($sizeCounts[[string]$lenVal] -gt 1 -or $lenVal -le 8388608)
        }
        $fp = Get-ItemFingerprint $it $shouldHash
        $tItem.Stop()

        $isFolder = [bool]$it.PSIsContainer
        $ext = if ($isFolder) { "folder" } else { $it.Extension.TrimStart('.').ToLower() }
        $catKey = Get-CategoryKey $ext $isFolder
        $isShortcut = ($catKey -eq "Shortcuts")

        $out.Add([PSCustomObject]@{
            id = "win-$($it.FullName.ToLower().GetHashCode().ToString('X'))-$($out.Count)"
            name = $it.Name
            extension = $ext
            category = $catKey
            sizeBytes = $fp.SizeBytes
            createdAt = $it.CreationTime.ToString("o")
            modifiedAt = $it.LastWriteTime.ToString("o")
            sourcePath = $it.FullName
            sha256 = $fp.Hash
            hashDurationMs = [math]::Max(0.1, [math]::Round($tItem.Elapsed.TotalMilliseconds, 2))
            pinned = $isShortcut
            isFolder = $isFolder
            childCount = $fp.ChildCount
            status = "clutter"
            isRealLocalFile = $true
        }) | Out-Null
    }

    if ($cache.Count -gt $cacheBefore) {
        Save-HashCache $cache
    }

    $sw.Stop()
    return [PSCustomObject]@{
        desktopPath = $desktop
        scanDurationMs = [math]::Max(1.0, [math]::Round($sw.Elapsed.TotalMilliseconds, 2))
        files = @($out)
    }
}

function Run-OrganizeDesktopItems([string[]]$OnlyFullNames = $null, [scriptblock]$OnItemMoved = $null) {
    $cfg = Get-Config
    $desktop = [Environment]::GetFolderPath("Desktop")
    $dateProp = if ($cfg.dateBasis -eq "createdAt") { "CreationTime" } else { "LastWriteTime" }

    $items = @(Get-ChildItem -LiteralPath $desktop -Force | Where-Object {
        if (Test-IsProtectedDesktopSystemItem $_) { return $false }
        if ($OnlyFullNames -and $OnlyFullNames.Count -gt 0) {
            return ($_.FullName -in $OnlyFullNames)
        }
        if ($cfg.preserveShortcuts -and -not $_.PSIsContainer -and ($_.Extension.ToLower() -in '.lnk','.url','.webloc')) { return $false }
        $age = ((Get-Date) - $_.$dateProp).TotalDays
        return ($age -ge [double]$cfg.minAgeDays)
    })

    if ($items.Count -eq 0) {
        return [PSCustomObject]@{
            movedCount = 0; skippedCount = 0; skippedDetails = @(); totalBytes = [long]0;
            destinationSummary = "$($cfg.destinationDrive)\\$($cfg.baseFolder)";
            guardBlocked = $false; message = "No Desktop files, folders, or shortcuts matched your selection."
        }
    }

    # Zero-hash fast size pass (never reads 2 GB off disk just to check free space)
    $itemSizes = @{}
    $totalBytes = [long]0
    foreach ($it in $items) {
        $m = Get-ItemSizeFast $it
        $itemSizes[$it.FullName] = $m.SizeBytes
        $totalBytes += $m.SizeBytes
    }

    $ledgerBatch = New-Object System.Collections.Generic.List[object]

    $guard = Test-DestinationSpace $cfg.destinationDrive $totalBytes $cfg.safetyMarginPercent
    if (-not $guard.Allowed) {
        foreach ($it in $items) {
            $fp = Get-ItemFingerprint $it $false
            $sz = $itemSizes[$it.FullName]
            $catKey = Get-CategoryKey $(if ($it.PSIsContainer) { "" } else { $it.Extension }) ([bool]$it.PSIsContainer)
            $ledgerBatch.Add((New-LedgerRowObject "Skipped (Space Guard)" $it.Name $catKey $sz $fp.Hash $it.FullName "$($cfg.destinationDrive)\\$($cfg.baseFolder)" $guard.Message 0.4)) | Out-Null
        }
        Flush-LedgerRows $ledgerBatch
        return [PSCustomObject]@{
            movedCount = 0; skippedCount = $items.Count; skippedDetails = @($guard.Message); totalBytes = $totalBytes;
            destinationSummary = "$($cfg.destinationDrive)\\$($cfg.baseFolder)";
            guardBlocked = $true; guardMessage = $guard.Message; message = $guard.Message
        }
    }

    $driveRoot = "$($cfg.destinationDrive.TrimEnd('\\'))\\"
    $destRoot = Join-Path $driveRoot $cfg.baseFolder
    $movedCount = 0
    $movedBytes = [long]0
    $skippedDetails = @()
    $createdDirs = @{}

    foreach ($it in $items) {
        $tOne = [System.Diagnostics.Stopwatch]::StartNew()
        $sz = $itemSizes[$it.FullName]
        # Use cached SHA-256 or fast metadata signature during Move (no multi-GB blocking disk reads!)
        $fp = Get-ItemFingerprint $it $false
        $hash = $fp.Hash
        $isFolder = [bool]$it.PSIsContainer
        $ext = if ($isFolder) { "" } else { $it.Extension }
        $catKey = Get-CategoryKey $ext $isFolder
        $catFolder = Get-CategoryFolderName $ext $isFolder $cfg
        $dt = $it.$dateProp

        switch ($cfg.datePattern) {
            "YYYY/MM-Month"    { $dateSeg = "$($dt.ToString('yyyy'))\\$($dt.ToString('MM-MMMM'))" }
            "YYYY/YYYY-MM-DD"  { $dateSeg = "$($dt.ToString('yyyy'))\\$($dt.ToString('yyyy-MM-dd'))" }
            "YYYY/Quarter"     { $dateSeg = "$($dt.ToString('yyyy'))\\Q$([math]::Ceiling($dt.Month / 3))" }
            "YYYY"             { $dateSeg = "$($dt.ToString('yyyy'))" }
            "Category/YYYY-MM" { $dateSeg = "$catFolder\\$($dt.ToString('yyyy-MM'))" }
            default            { $dateSeg = "$($dt.ToString('yyyy'))\\$($dt.ToString('MM-MMMM'))" }
        }

        if ($cfg.datePattern -eq "Category/YYYY-MM") {
            $targetDir = Join-Path $destRoot $dateSeg
        } elseif ($cfg.includeCategorySubfolder) {
            $targetDir = Join-Path (Join-Path $destRoot $dateSeg) $catFolder
        } else {
            $targetDir = Join-Path $destRoot $dateSeg
        }

        try {
            if (-not $createdDirs.ContainsKey($targetDir)) {
                if (-not (Test-Path -LiteralPath $targetDir)) { New-Item -ItemType Directory -Path $targetDir -Force | Out-Null }
                $createdDirs[$targetDir] = $true
            }
            $destItem = Join-Path $targetDir $it.Name
            if (Test-Path -LiteralPath $destItem) {
                $base = if ($isFolder) { $it.Name } else { [System.IO.Path]::GetFileNameWithoutExtension($it.Name) }
                $dotExt = if ($isFolder) { "" } else { $it.Extension }
                $idx = 1
                do {
                    $destItem = Join-Path $targetDir "$base ($idx)$dotExt"
                    $idx++
                } while (Test-Path -LiteralPath $destItem)
            }

            Move-ItemFaultTolerant $it $destItem
            $tOne.Stop()
            $ms = [math]::Max(0.3, [math]::Round($tOne.Elapsed.TotalMilliseconds, 2))
            $ledgerBatch.Add((New-LedgerRowObject "Moved" $it.Name $catKey $sz $hash $it.FullName $destItem "Sorted by $($cfg.dateBasis) ($($cfg.datePattern))" $ms)) | Out-Null
            $movedCount++
            $movedBytes += $sz
            if ($OnItemMoved) { & $OnItemMoved $it.Name $movedCount $items.Count }
        } catch {
            $tOne.Stop()
            $errMsg = $_.Exception.Message
            $skippedDetails += "$($it.Name): $errMsg"
            $ledgerBatch.Add((New-LedgerRowObject "Skipped (Space Guard)" $it.Name $catKey $sz $hash $it.FullName $targetDir "Could not move: $errMsg" 0.5)) | Out-Null
        }
    }

    # Single-flush CSV append for maximum throughput
    Flush-LedgerRows $ledgerBatch

    $msg = if ($skippedDetails.Count -gt 0) {
        "Moved $movedCount item(s) to $destRoot ($($skippedDetails.Count) locked/skipped)."
    } else {
        "Moved all $movedCount selected item(s) into $destRoot."
    }

    return [PSCustomObject]@{
        movedCount = $movedCount
        skippedCount = $skippedDetails.Count
        skippedDetails = @($skippedDetails)
        totalBytes = $movedBytes
        destinationSummary = $destRoot
        guardBlocked = $false
        message = $msg
    }
}

function Get-DuplicateGroups {
    $desktop = [Environment]::GetFolderPath("Desktop")
    $files = @(Get-ChildItem -LiteralPath $desktop -File -Force | Where-Object { -not (Test-IsProtectedDesktopSystemItem $_) -and -not (Test-IsCloudOnlyPlaceholder $_) })
    # Size-first filtering: skip hashing files whose byte length is unique
    $sizeGroups = @($files | Group-Object -Property Length | Where-Object { $_.Count -gt 1 })
    if ($sizeGroups.Count -eq 0) { return @() }
    $hashed = foreach ($sg in $sizeGroups) {
        foreach ($f in $sg.Group) {
            $fp = Get-ItemFingerprint $f $true
            [PSCustomObject]@{
                File = $f
                SHA256 = $fp.Hash
            }
        }
    }
    Save-HashCache (Load-HashCache)
    return @($hashed | Group-Object -Property SHA256 | Where-Object { $_.Count -gt 1 })
}

function Build-FullBridgeState {
    $cfg = Get-Config
    $scan = Get-DesktopFilesPayload $cfg
    $drives = Get-ReadyDrives
    $stats = Get-JobStats
    $rawLedger = @(Read-LedgerRows)
    if ($rawLedger.Count -gt 1) { [array]::Reverse($rawLedger) }

    $ledgerOut = @()
    $idx = 0
    foreach ($row in $rawLedger) {
        $idx++
        $src = [string]$row.SourcePath
        $dst = [string]$row.DestinationPath
        $act = [string]$row.Action
        $ledgerOut += [PSCustomObject]@{
            id = "win-led-$idx"
            timestamp = [string]$row.Timestamp
            action = $act
            fileId = "win-hist-$idx"
            fileName = [string]$row.FileName
            category = if ([string]::IsNullOrWhiteSpace($row.Category)) { "Other" } else { [string]$row.Category }
            sizeBytes = [long]$(try { $row.SizeBytes } catch { 0 })
            sha256 = [string]$row.SHA256
            sourcePath = $src
            destinationPath = $dst
            reason = [string]$row.Reason
            durationMs = [double]$(try { $row.DurationMs } catch { 1.0 })
            reversible = (($act -eq "Moved") -and (-not [string]::IsNullOrWhiteSpace($dst)) -and (Test-Path -LiteralPath $dst))
            undone = $false
        }
    }

    return [PSCustomObject]@{
        isDesktopBridge = $true
        desktopPath = $scan.desktopPath
        scanDurationMs = $scan.scanDurationMs
        files = @($scan.files)
        drives = @($drives)
        rules = $cfg
        ledger = @($ledgerOut)
        jobStats = $stats
    }
}

function Find-EdgePath {
    $candidates = @(
        "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe",
        "\${env:ProgramFiles(x86)}\\Microsoft\\Edge\\Application\\msedge.exe",
        "$env:LOCALAPPDATA\\Microsoft\\Edge\\Application\\msedge.exe"
    )
    foreach ($p in $candidates) {
        if (-not [string]::IsNullOrWhiteSpace($p) -and (Test-Path -LiteralPath $p)) { return $p }
    }
    return $null
}

function Get-FreeTcpPort {
    $tcp = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
    $tcp.Start()
    $p = ([System.Net.IPEndPoint]$tcp.LocalEndpoint).Port
    $tcp.Stop()
    return $p
}

function Send-HttpResponse($Response, [int]$StatusCode, [string]$ContentType, [byte[]]$Bytes) {
    $Response.StatusCode = $StatusCode
    $Response.ContentType = $ContentType
    $Response.Headers.Add("Cache-Control", "no-store")
    $Response.ContentLength64 = $Bytes.Length
    $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    $Response.OutputStream.Close()
}

function Send-JsonResponse($Response, [int]$StatusCode, $ObjectPayload) {
    $json = $ObjectPayload | ConvertTo-Json -Depth 10 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    Send-HttpResponse $Response $StatusCode "application/json; charset=utf-8" $bytes
}

function Read-RequestJson($Request) {
    if (-not $Request.HasEntityBody) { return $null }
    $sr = New-Object System.IO.StreamReader($Request.InputStream, [System.Text.Encoding]::UTF8)
    try {
        $raw = $sr.ReadToEnd()
        if ([string]::IsNullOrWhiteSpace($raw)) { return $null }
        return ($raw | ConvertFrom-Json)
    } finally {
        $sr.Close()
    }
}

function Start-DesktopAppServerAndLaunchEdge {
    $edgeExe = Find-EdgePath
    if (-not $edgeExe -or -not (Test-Path -LiteralPath $UiHtmlPath)) {
        return $false
    }

    $port = Get-FreeTcpPort
    $prefix = "http://127.0.0.1:$port/"
    $listener = New-Object System.Net.HttpListener
    $listener.Prefixes.Add($prefix)
    $listener.Start()

    $rawHtml = Get-Content -LiteralPath $UiHtmlPath -Raw -Encoding UTF8
    $bridgeScript = "<script>window.__LITDESKTOP_BRIDGE__ = true;</script>"
    $servedHtml = if ($rawHtml.Contains("</head>")) {
        $rawHtml.Replace("</head>", "$bridgeScript</head>")
    } else {
        "$bridgeScript$rawHtml"
    }
    $htmlBytes = [System.Text.Encoding]::UTF8.GetBytes($servedHtml)

    $profileDir = Join-Path $AppDir "EdgeAppProfile"
    if (-not (Test-Path -LiteralPath $profileDir)) { New-Item -ItemType Directory -Path $profileDir -Force | Out-Null }
    $edgeArgs = "--app=\`"$prefix\`" --user-data-dir=\`"$profileDir\`" --new-window --window-size=1320,860"
    $edgeProc = Start-Process -FilePath $edgeExe -ArgumentList $edgeArgs -PassThru

    try {
        $pendingAsync = $listener.BeginGetContext($null, $null)
        while ($listener.IsListening) {
            if ($edgeProc -and $edgeProc.HasExited) { break }
            if (-not $pendingAsync.AsyncWaitHandle.WaitOne(250)) {
                [System.Windows.Forms.Application]::DoEvents()
                continue
            }

            $ctx = $null
            try {
                $ctx = $listener.EndGetContext($pendingAsync)
            } catch {
                break
            }
            $pendingAsync = $listener.BeginGetContext($null, $null)

            $req = $ctx.Request
            $resp = $ctx.Response
            $urlPath = $req.Url.AbsolutePath.ToLower()

            try {
                if ($req.HttpMethod -eq "GET" -and ($urlPath -eq "/" -or $urlPath -eq "/index.html")) {
                    Send-HttpResponse $resp 200 "text/html; charset=utf-8" $htmlBytes
                }
                elseif ($req.HttpMethod -eq "GET" -and $urlPath -eq "/api/local/state") {
                    Send-JsonResponse $resp 200 (Build-FullBridgeState)
                }
                elseif ($req.HttpMethod -eq "POST" -and $urlPath -eq "/api/local/scan") {
                    Send-JsonResponse $resp 200 (Build-FullBridgeState)
                }
                elseif ($req.HttpMethod -eq "POST" -and $urlPath -eq "/api/local/rules") {
                    $body = Read-RequestJson $req
                    if ($null -ne $body -and $null -ne $body.rules) {
                        Save-Config $body.rules
                    }
                    Send-JsonResponse $resp 200 (Build-FullBridgeState)
                }
                elseif ($req.HttpMethod -eq "POST" -and $urlPath -eq "/api/local/pick-destination") {
                    $cfg = Get-Config
                    $picked = Select-DestinationFolder $cfg
                    $updated = Get-Config
                    Send-JsonResponse $resp 200 ([PSCustomObject]@{
                        cancelled = (-not $picked)
                        destinationDrive = $updated.destinationDrive
                        baseFolder = $updated.baseFolder
                        state = (Build-FullBridgeState)
                    })
                }
                elseif ($req.HttpMethod -eq "POST" -and $urlPath -eq "/api/local/organize") {
                    $body = Read-RequestJson $req
                    $cfg = Get-Config
                    if ($null -ne $body) {
                        if (-not [string]::IsNullOrWhiteSpace($body.destinationDrive)) { $cfg.destinationDrive = $body.destinationDrive }
                        if (-not [string]::IsNullOrWhiteSpace($body.baseFolder)) { $cfg.baseFolder = $body.baseFolder }
                        if ($null -ne $body.promptNextTime) { $cfg.promptForDestinationBeforeMove = [bool]$body.promptNextTime }
                        if ($body.saveAsDefault -eq $true -or $null -ne $body.promptNextTime) { Save-Config $cfg }
                    }
                    $paths = @()
                    if ($null -ne $body -and $null -ne $body.paths) { $paths = @($body.paths | ForEach-Object { [string]$_ }) }
                    $res = Run-OrganizeDesktopItems $paths
                    $cel = $null
                    if ($res.movedCount -gt 0) {
                        $cel = Update-JobStats "organize" $res.movedCount $res.totalBytes $res.destinationSummary
                    }
                    Send-JsonResponse $resp 200 ([PSCustomObject]@{
                        movedCount = $res.movedCount
                        skippedCount = $res.skippedCount
                        skippedDetails = @($res.skippedDetails)
                        totalBytes = $res.totalBytes
                        destinationSummary = $res.destinationSummary
                        guardBlocked = $res.guardBlocked
                        guardMessage = $res.guardMessage
                        celebrationStats = $cel
                        state = (Build-FullBridgeState)
                    })
                }
                elseif ($req.HttpMethod -eq "POST" -and $urlPath -eq "/api/local/deduplicate") {
                    $body = Read-RequestJson $req
                    $modeStr = if ($body -and $body.mode -eq "secure_wipe") { "secure_wipe" } else { "recycle" }
                    $paths = if ($body -and $body.paths) { @($body.paths | ForEach-Object { [string]$_ }) } else { @() }
                    $removed = 0; $skipped = 0; $freed = [long]0
                    foreach ($p in $paths) {
                        if (-not (Test-Path -LiteralPath $p)) { $skipped++; continue }
                        try {
                            $it = Get-Item -LiteralPath $p -Force
                            $fp = Get-ItemFingerprint $it $true
                            $sz = $fp.SizeBytes
                            $h = $fp.Hash
                            $catKey = Get-CategoryKey $(if ($it.PSIsContainer) { "" } else { $it.Extension }) ([bool]$it.PSIsContainer)
                            if ($modeStr -eq "recycle" -and -not $it.PSIsContainer) {
                                [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($it.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
                                Write-LedgerRow "Recycled" $it.Name $catKey $sz $h $it.FullName "Windows Recycle Bin" "SHA-256 duplicate moved to Recycle Bin" 2.5
                            } elseif ($modeStr -eq "recycle" -and $it.PSIsContainer) {
                                [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($it.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
                                Write-LedgerRow "Recycled" $it.Name $catKey $sz $h $it.FullName "Windows Recycle Bin" "Duplicate folder moved to Recycle Bin" 2.5
                            } else {
                                Invoke-SecureWipe $it.FullName
                                Write-LedgerRow "Secure Deleted" $it.Name $catKey $sz $h $it.FullName "3-Pass Secure Wipe" "SHA-256 duplicate securely wiped" 8.0
                            }
                            $removed++
                            $freed += $sz
                        } catch {
                            $skipped++
                        }
                    }
                    $summary = if ($modeStr -eq "secure_wipe") { "3-Pass Secure Wipe" } else { "Windows Recycle Bin" }
                    $cel = if ($removed -gt 0) { Update-JobStats "deduplicate" $removed $freed $summary } else { $null }
                    Send-JsonResponse $resp 200 ([PSCustomObject]@{
                        removedCount = $removed
                        skippedCount = $skipped
                        totalBytes = $freed
                        destinationSummary = $summary
                        celebrationStats = $cel
                        state = (Build-FullBridgeState)
                    })
                }
                elseif ($req.HttpMethod -eq "POST" -and $urlPath -eq "/api/local/restore") {
                    $body = Read-RequestJson $req
                    $destPath = [string]$body.destinationPath
                    $origSource = [string]$body.sourcePath
                    if (-not (Test-Path -LiteralPath $destPath)) {
                        Send-JsonResponse $resp 404 ([PSCustomObject]@{ error = "Moved item no longer exists at $destPath" })
                    } else {
                        $it = Get-Item -LiteralPath $destPath -Force
                        $fp = Get-ItemFingerprint $it $false
                        $sz = $fp.SizeBytes
                        $h = $fp.Hash
                        $catKey = Get-CategoryKey $(if ($it.PSIsContainer) { "" } else { $it.Extension }) ([bool]$it.PSIsContainer)
                        $restoreTarget = $origSource
                        if (Test-Path -LiteralPath $restoreTarget) {
                            $dir = Split-Path -Parent $origSource
                            $restoreTarget = Join-Path $dir ("Restored_" + $it.Name)
                        }
                        Move-ItemFaultTolerant $it $restoreTarget
                        Write-LedgerRow "Restored" $it.Name $catKey $sz $h $destPath $restoreTarget "Restored back to Desktop" 1.5
                        Send-JsonResponse $resp 200 ([PSCustomObject]@{
                            restored = $true
                            message = "Restored $($it.Name) back to Desktop."
                            state = (Build-FullBridgeState)
                        })
                    }
                }
                elseif ($req.HttpMethod -eq "POST" -and $urlPath -eq "/api/chat") {
                    Send-JsonResponse $resp 401 ([PSCustomObject]@{
                        error = "Offline Desktop mode has no Gemini API key loaded locally. Open LitDesktop in your browser URL to chat with Gemini AI."
                    })
                }
                else {
                    Send-JsonResponse $resp 404 ([PSCustomObject]@{ error = "Unknown bridge endpoint: $urlPath" })
                }
            } catch {
                Send-JsonResponse $resp 500 ([PSCustomObject]@{ error = $_.Exception.Message })
            }
        }
    } finally {
        if ($listener.IsListening) { $listener.Stop() }
        $listener.Close()
    }
    return $true
}

function Show-MovingProgressAndRun([object[]]$ItemsToMove, $Config) {
    $count = $ItemsToMove.Count
    $totalBytes = [long]0
    foreach ($it in $ItemsToMove) { $totalBytes += [long]$it.SizeBytes }
    $destLabel = "$($Config.destinationDrive)\\$($Config.baseFolder)"

    [xml]$moveXaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="LitDesktop - Moving Items" Width="460" Height="340"
        WindowStartupLocation="CenterScreen" WindowStyle="None" AllowsTransparency="True" Background="Transparent" Topmost="True">
  <Border Background="#161F30" BorderBrush="#334155" BorderThickness="1.5" CornerRadius="14" Padding="24">
    <StackPanel HorizontalAlignment="Center" VerticalAlignment="Center">
      <Canvas Name="CapStage" Width="130" Height="130" Margin="0,0,0,12" HorizontalAlignment="Center">
        <Canvas Name="BottleCapGroup" Width="130" Height="130">
          <Canvas.RenderTransform>
            <TransformGroup>
              <ScaleTransform x:Name="CapScale" ScaleX="0.2" ScaleY="0.2" CenterX="65" CenterY="65"/>
              <RotateTransform x:Name="CapRotate" Angle="-540" CenterX="65" CenterY="65"/>
            </TransformGroup>
          </Canvas.RenderTransform>
          <Ellipse Width="106" Height="106" Canvas.Left="12" Canvas.Top="12" Fill="#EA580C" Stroke="#C2410C" StrokeThickness="2" StrokeDashArray="2 1.2"/>
          <Ellipse Width="96" Height="96" Canvas.Left="17" Canvas.Top="17" Fill="#F97316" Stroke="#C2410C" StrokeThickness="2"/>
          <Ellipse Width="82" Height="82" Canvas.Left="24" Canvas.Top="24" Fill="Transparent" Stroke="#FED7AA" StrokeOpacity="0.55" StrokeThickness="1.5" StrokeDashArray="3 2"/>
        </Canvas>
        <Canvas Name="JointGroup" Width="130" Height="130" Opacity="0">
          <Polygon Points="28,85 42,76 47,84 32,92" Fill="#E7D8B9"/>
          <Polygon Points="42,76 88,48 94,58 47,84" Fill="#FFFBEB"/>
          <Polygon Points="88,48 93,45 98,55 94,58" Fill="#475569"/>
          <Ellipse Name="CherryGlow" Width="22" Height="22" Canvas.Left="86" Canvas.Top="40" Fill="#F97316" Opacity="0.45"/>
          <Ellipse Width="10" Height="10" Canvas.Left="92" Canvas.Top="46" Fill="#FEF08A" Stroke="#DC2626" StrokeThickness="2"/>
          <Ellipse Name="Smoke1" Width="7" Height="7" Canvas.Left="92" Canvas.Top="34" Fill="#FFF7ED" Opacity="0.7"/>
          <Ellipse Name="Smoke2" Width="5" Height="5" Canvas.Left="98" Canvas.Top="24" Fill="#FFEDD5" Opacity="0.5"/>
        </Canvas>
      </Canvas>
      <TextBlock Text="Moving $count item(s)..." FontSize="17" FontWeight="Bold" Foreground="#F8FAFC" HorizontalAlignment="Center"/>
      <TextBlock Text="Sorting $(Format-ByteSize $totalBytes) to $destLabel" FontSize="12" Foreground="#94A3B8" HorizontalAlignment="Center" Margin="0,4,0,12"/>
      <ProgressBar Name="MoveProgressBar" Width="360" Height="8" Minimum="0" Maximum="100" Value="8" Foreground="#F97316" Background="#0F172A" BorderThickness="0"/>
      <TextBlock Name="CurrentFileLabel" Text="Preparing destination folders..." FontSize="11" FontFamily="Consolas" Foreground="#60A5FA" HorizontalAlignment="Center" Margin="0,8,0,0" TextTrimming="CharacterEllipsis" MaxWidth="360"/>
    </StackPanel>
  </Border>
</Window>
"@

    $mr = (New-Object System.Xml.XmlNodeReader $moveXaml)
    $mw = [Windows.Markup.XamlReader]::Load($mr)
    $capScale  = $mw.FindName("CapScale")
    $capRotate = $mw.FindName("CapRotate")
    $jointGrp  = $mw.FindName("JointGroup")
    $glow      = $mw.FindName("CherryGlow")
    $smoke1    = $mw.FindName("Smoke1")
    $smoke2    = $mw.FindName("Smoke2")
    $pbar      = $mw.FindName("MoveProgressBar")
    $curLabel  = $mw.FindName("CurrentFileLabel")

    $mw.Show()
    $swAnim = [System.Diagnostics.Stopwatch]::StartNew()
    $paths = @($ItemsToMove | ForEach-Object { $_.FullName })

    # Phase 1: Bottle cap spins & pops in + joint lights up (~0.85s visual spin)
    while ($swAnim.ElapsedMilliseconds -lt 850) {
        $p = [math]::Min(1.0, $swAnim.ElapsedMilliseconds / 720.0)
        $ease = 1.0 - [math]::Pow(1.0 - $p, 3)
        $capScale.ScaleX = 0.2 + 0.8 * $ease
        $capScale.ScaleY = 0.2 + 0.8 * $ease
        $capRotate.Angle = -540.0 * (1.0 - $ease)
        if ($swAnim.ElapsedMilliseconds -gt 520) {
            $jp = [math]::Min(1.0, ($swAnim.ElapsedMilliseconds - 520) / 260.0)
            $jointGrp.Opacity = $jp
        }
        $pbar.Value = 8 + 25 * $p
        [System.Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 22
    }
    $capScale.ScaleX = 1.0; $capScale.ScaleY = 1.0; $capRotate.Angle = 0; $jointGrp.Opacity = 1.0

    $res = Run-OrganizeDesktopItems $paths {
        param($itemName, $done, $tot)
        $pct = 35 + [math]::Round(($done / [math]::Max(1, $tot)) * 65)
        $pbar.Value = [math]::Min(100, $pct)
        $curLabel.Text = "$itemName ($done / $tot)"
        $t = $swAnim.ElapsedMilliseconds / 140.0
        $glow.Opacity = 0.45 + 0.35 * [math]::Sin($t)
        [Canvas]::SetTop($smoke1, 34 - (($swAnim.ElapsedMilliseconds % 700) / 38.0))
        [Canvas]::SetTop($smoke2, 24 - ((($swAnim.ElapsedMilliseconds + 320) % 700) / 38.0))
        [System.Windows.Forms.Application]::DoEvents()
    }

    # Ensure animation finishes smoothly for at least 1.4s total
    while ($swAnim.ElapsedMilliseconds -lt 1400) {
        $pbar.Value = 100
        $t = $swAnim.ElapsedMilliseconds / 140.0
        $glow.Opacity = 0.45 + 0.35 * [math]::Sin($t)
        [Canvas]::SetTop($smoke1, 34 - (($swAnim.ElapsedMilliseconds % 700) / 38.0))
        [System.Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 24
    }

    $mw.Close()
    return $res
}

function Show-CelebrationWindow($CelStats) {
    $mins = $CelStats.estimatedMinutesSaved
    $jointMins = [math]::Max(4, [math]::Round($mins * 0.65))
    $girlMins  = [math]::Max(2, [math]::Round($mins * 0.35))
    $runSize   = Format-ByteSize $CelStats.bytesDecluttered
    $lifeSize  = Format-ByteSize $CelStats.lifetimeBytes

    [xml]$celXaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="LitDesktop - Job Well Done!" Width="580" Height="470"
        WindowStartupLocation="CenterScreen" Background="#161F30" FontFamily="Segoe UI">
  <Grid Margin="22">
    <Grid.RowDefinitions>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="Auto"/>
    </Grid.RowDefinitions>

    <StackPanel Grid.Row="0" Margin="0,0,0,14">
      <TextBlock Text="Job Well Done! Cleanup #$($CelStats.jobNumber) Complete" FontSize="19" FontWeight="Bold" Foreground="#F8FAFC"/>
      <TextBlock Text="Sorted cleanly to $($CelStats.destinationSummary)" FontSize="12" Foreground="#94A3B8" Margin="0,2,0,0"/>
    </StackPanel>

    <StackPanel Grid.Row="1" Margin="0,0,0,14">
      <TextBlock Text="Time saved to -" FontSize="12.5" FontWeight="SemiBold" Foreground="#E2E8F0" HorizontalAlignment="Center" Margin="0,0,0,8"/>
      <Border Background="#020617" BorderBrush="#1E293B" BorderThickness="1" CornerRadius="10" Height="156">
        <Grid>
          <Grid.ColumnDefinitions>
            <ColumnDefinition Width="*"/>
            <ColumnDefinition Width="1"/>
            <ColumnDefinition Width="*"/>
          </Grid.ColumnDefinitions>

          <StackPanel Grid.Column="0" VerticalAlignment="Center" HorizontalAlignment="Center">
            <Canvas Width="160" Height="80">
              <Polygon Points="22,56 44,52 46,60 24,63" Fill="#D6C7A9"/>
              <Polygon Points="44,52 124,38 127,50 46,60" Fill="#F8FAFC"/>
              <Polygon Points="124,38 134,37 136,49 126,50" Fill="#475569"/>
              <Ellipse Name="CelGlow" Width="28" Height="28" Canvas.Left="121" Canvas.Top="29" Fill="#F97316" Opacity="0.65"/>
              <Ellipse Width="11" Height="13" Canvas.Left="129" Canvas.Top="36" Fill="#FEF08A" Stroke="#EF4444" StrokeThickness="2"/>
              <Ellipse Name="CelSmoke1" Width="12" Height="12" Canvas.Left="125" Canvas.Top="16" Fill="#CBD5E1" Opacity="0.6"/>
              <Ellipse Name="CelSmoke2" Width="9" Height="9" Canvas.Left="135" Canvas.Top="8" Fill="#E2E8F0" Opacity="0.5"/>
            </Canvas>
            <TextBlock Text="light a joint and chill (~$jointMins min)" FontSize="12" FontWeight="SemiBold" Foreground="#FCD34D" HorizontalAlignment="Center" Margin="0,6,0,0"/>
          </StackPanel>

          <Rectangle Grid.Column="1" Fill="#1E293B" Margin="0,18"/>

          <StackPanel Grid.Column="2" VerticalAlignment="Center" HorizontalAlignment="Center">
            <Canvas Width="160" Height="80">
              <Ellipse Width="48" Height="48" Canvas.Left="56" Canvas.Top="16" Fill="#4C0519" Stroke="#FB7185" StrokeThickness="1.5"/>
              <TextBlock Name="CelHeart" Text="&#x2764;" FontSize="24" Foreground="#FB7185" Canvas.Left="70" Canvas.Top="24"/>
              <TextBlock Name="Kiss1" Text="&#x2764;" FontSize="14" Foreground="#F43F5E" Canvas.Left="32" Canvas.Top="26"/>
              <TextBlock Name="Kiss2" Text="&#x2764;" FontSize="15" Foreground="#FDA4AF" Canvas.Left="114" Canvas.Top="20"/>
              <TextBlock Name="Kiss3" Text="&#x2764;" FontSize="13" Foreground="#FB7185" Canvas.Left="74" Canvas.Top="4"/>
            </Canvas>
            <TextBlock Text="kiss your girl (~$girlMins min)" FontSize="12" FontWeight="SemiBold" Foreground="#FDA4AF" HorizontalAlignment="Center" Margin="0,6,0,0"/>
          </StackPanel>
        </Grid>
      </Border>
    </StackPanel>

    <Grid Grid.Row="2" Margin="0,0,0,12">
      <Grid.ColumnDefinitions>
        <ColumnDefinition Width="*"/>
        <ColumnDefinition Width="*"/>
        <ColumnDefinition Width="*"/>
      </Grid.ColumnDefinitions>
      <Border Grid.Column="0" Background="#0F172A" BorderBrush="#1E293B" BorderThickness="1" CornerRadius="8" Padding="10" Margin="0,0,6,0">
        <StackPanel>
          <TextBlock Text="This Declutter Run" FontSize="11" Foreground="#94A3B8"/>
          <TextBlock Text="$($CelStats.filesDecluttered) items" FontSize="16" FontWeight="Bold" Foreground="#F8FAFC" Margin="0,2,0,0"/>
          <TextBlock Text="$runSize cleared" FontSize="11" Foreground="#60A5FA" FontFamily="Consolas"/>
        </StackPanel>
      </Border>
      <Border Grid.Column="1" Background="#0F172A" BorderBrush="#1E293B" BorderThickness="1" CornerRadius="8" Padding="10" Margin="3,0">
        <StackPanel>
          <TextBlock Text="All-Time Progress" FontSize="11" Foreground="#94A3B8"/>
          <TextBlock Text="$($CelStats.jobNumber) jobs done" FontSize="16" FontWeight="Bold" Foreground="#F8FAFC" Margin="0,2,0,0"/>
          <TextBlock Text="$($CelStats.lifetimeFiles) items - $lifeSize" FontSize="11" Foreground="#34D399" FontFamily="Consolas"/>
        </StackPanel>
      </Border>
      <Border Grid.Column="2" Background="#0F172A" BorderBrush="#1E293B" BorderThickness="1" CornerRadius="8" Padding="10" Margin="6,0,0,0">
        <StackPanel>
          <TextBlock Text="Time Saved Bonus" FontSize="11" Foreground="#94A3B8"/>
          <TextBlock Text="~$mins min saved" FontSize="16" FontWeight="Bold" Foreground="#F8FAFC" Margin="0,2,0,0"/>
          <TextBlock Text="light a joint and chill - kiss your girl" FontSize="10.5" Foreground="#CBD5E1" TextTrimming="CharacterEllipsis"/>
        </StackPanel>
      </Border>
    </Grid>

    <TextBlock Grid.Row="3" TextWrapping="Wrap" FontSize="12" Foreground="#CBD5E1" Margin="0,0,0,16"
               Text="You've decluttered your Desktop $($CelStats.jobNumber) time(s), clearing $($CelStats.filesDecluttered) item(s) ($runSize) on this run ($lifeSize total) - saving roughly $mins minutes so you can light a joint and chill &amp; kiss your girl!"/>

    <Button Grid.Row="4" Name="BtnSpark" Content="Spark Joint &amp; Pop Kisses" Width="210" Height="36"
            HorizontalAlignment="Center" Background="#0067C0" Foreground="#FFFFFF" BorderThickness="0" FontWeight="SemiBold"/>
  </Grid>
</Window>
"@

    $cr = (New-Object System.Xml.XmlNodeReader $celXaml)
    $cw = [Windows.Markup.XamlReader]::Load($cr)
    if (Test-Path -LiteralPath $IcoPath) {
        $cw.Icon = [System.Windows.Media.Imaging.BitmapFrame]::Create([Uri]::new($IcoPath))
    }

    $celGlow   = $cw.FindName("CelGlow")
    $celSmoke1 = $cw.FindName("CelSmoke1")
    $celSmoke2 = $cw.FindName("CelSmoke2")
    $kiss1     = $cw.FindName("Kiss1")
    $kiss2     = $cw.FindName("Kiss2")
    $kiss3     = $cw.FindName("Kiss3")
    $btnSpark  = $cw.FindName("BtnSpark")

    $timer = New-Object System.Windows.Threading.DispatcherTimer
    $timer.Interval = [TimeSpan]::FromMilliseconds(40)
    $tickSw = [System.Diagnostics.Stopwatch]::StartNew()
    $timer.Add_Tick({
        $ms = $tickSw.ElapsedMilliseconds
        $celGlow.Opacity = 0.55 + 0.35 * [math]::Sin($ms / 180.0)
        $s1 = ($ms % 1600) / 1600.0
        $s2 = (($ms + 750) % 1600) / 1600.0
        [Canvas]::SetTop($celSmoke1, 24 - 22 * $s1)
        $celSmoke1.Opacity = [math]::Sin($s1 * [math]::PI) * 0.75
        [Canvas]::SetTop($celSmoke2, 20 - 20 * $s2)
        $celSmoke2.Opacity = [math]::Sin($s2 * [math]::PI) * 0.65

        $k1 = ($ms % 1400) / 1400.0
        $k2 = (($ms + 450) % 1400) / 1400.0
        $k3 = (($ms + 900) % 1400) / 1400.0
        [Canvas]::SetTop($kiss1, 34 - 28 * $k1)
        $kiss1.Opacity = [math]::Sin($k1 * [math]::PI)
        [Canvas]::SetTop($kiss2, 34 - 28 * $k2)
        $kiss2.Opacity = [math]::Sin($k2 * [math]::PI)
        [Canvas]::SetTop($kiss3, 22 - 20 * $k3)
        $kiss3.Opacity = [math]::Sin($k3 * [math]::PI)
    })
    $timer.Start()

    $btnSpark.Add_Click({ $cw.Close() })
    $cw.Add_Closed({ $timer.Stop() })
    $cw.ShowDialog() | Out-Null
}

if ($Mode -eq "Organize") {
    $res = Run-OrganizeDesktopItems
    Write-Host $res.message
    exit 0
}

if ($Mode -eq "App") {
    $launchedEdge = Start-DesktopAppServerAndLaunchEdge
    if ($launchedEdge) { exit 0 }
}

# Launch Upgraded Native Windows 11 WPF Desktop GUI (matches LitDesktop layout & animations)
[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="LitDesktop - Windows 11 Desktop Organizer" Height="680" Width="1040"
        WindowStartupLocation="CenterScreen" Background="#F3F4F6" FontFamily="Segoe UI">
  <Grid>
    <Grid.RowDefinitions>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="*"/>
    </Grid.RowDefinitions>

    <Border Grid.Row="0" Background="#0B0F17" Padding="20,14">
      <DockPanel>
        <StackPanel Orientation="Horizontal" DockPanel.Dock="Left" VerticalAlignment="Center">
          <Canvas Width="38" Height="38" Margin="0,0,12,0">
            <Ellipse Width="36" Height="36" Canvas.Left="1" Canvas.Top="1" Fill="#F97316" Stroke="#C2410C" StrokeThickness="1.5"/>
            <Polygon Points="8,25 13,22 14.5,25 9.5,28" Fill="#E7D8B9"/>
            <Polygon Points="13,22 25.5,14.5 27.5,18 14.5,25" Fill="#FFFBEB"/>
            <Polygon Points="25.5,14.5 27.5,13.5 29.5,17 27.5,18" Fill="#475569"/>
            <Ellipse Width="5" Height="5" Canvas.Left="26" Canvas.Top="12.5" Fill="#FEF08A" Stroke="#DC2626" StrokeThickness="1"/>
          </Canvas>
          <StackPanel>
            <TextBlock Text="LitDesktop" FontSize="20" FontWeight="Bold" Foreground="#F8FAFC"/>
            <TextBlock Name="SubtitleText" Text="Windows 11 Organizer (All Files, Archives, Folders &amp; Shortcuts)" FontSize="11.5" Foreground="#94A3B8"/>
          </StackPanel>
        </StackPanel>
        <StackPanel Orientation="Horizontal" DockPanel.Dock="Right" HorizontalAlignment="Right" VerticalAlignment="Center">
          <Button Name="BtnScan" Content="Rescan Desktop" Padding="12,8" Margin="0,0,8,0" Background="#1E293B" BorderBrush="#334155" Foreground="#F8FAFC"/>
          <Button Name="BtnSelectAll" Content="Select All" Padding="12,8" Margin="0,0,8,0" Background="#1E293B" BorderBrush="#334155" Foreground="#F8FAFC"/>
          <Button Name="BtnPickDest" Content="Destination Folder..." Padding="12,8" Margin="0,0,8,0" Background="#1E293B" BorderBrush="#334155" Foreground="#F8FAFC"/>
          <Button Name="BtnDedupe" Content="Clean SHA-256 Duplicates" Padding="12,8" Margin="0,0,8,0" Background="#DC2626" BorderBrush="#DC2626" Foreground="#FFFFFF"/>
          <Button Name="BtnOrganize" Content="Move Selected Items" Padding="16,8" Background="#0067C0" BorderBrush="#0067C0" Foreground="#FFFFFF" FontWeight="SemiBold"/>
        </StackPanel>
      </DockPanel>
    </Border>

    <Grid Grid.Row="1" Margin="20">
      <Grid.RowDefinitions>
        <RowDefinition Height="Auto"/>
        <RowDefinition Height="*"/>
        <RowDefinition Height="Auto"/>
      </Grid.RowDefinitions>

      <Border Grid.Row="0" Background="#FFFFFF" BorderBrush="#E5E7EB" BorderThickness="1" CornerRadius="8" Padding="12" Margin="0,0,0,12">
        <DockPanel>
          <StackPanel DockPanel.Dock="Left" VerticalAlignment="Center">
            <TextBlock Name="StatusBanner" Text="Ready. Recycle Bin and This PC are always kept safe on Desktop." FontSize="12.5" Foreground="#1F2937" TextWrapping="Wrap"/>
            <CheckBox Name="ChkIncludeShortcuts" Content="Include Desktop Shortcuts (.lnk, .url) by default when scanning" IsChecked="False" FontSize="11" Foreground="#4B5563" Margin="0,5,0,0"/>
          </StackPanel>
          <StackPanel Orientation="Horizontal" DockPanel.Dock="Right" HorizontalAlignment="Right" VerticalAlignment="Center">
            <TextBlock Text="Search Present &amp; Moved:" FontSize="11.5" Foreground="#6B7280" VerticalAlignment="Center" Margin="12,0,8,0"/>
            <TextBox Name="TxtSearch" Width="230" Padding="8,5" FontSize="12" BorderBrush="#D1D5DB" VerticalContentAlignment="Center"/>
          </StackPanel>
        </DockPanel>
      </Border>

      <TabControl Grid.Row="1" Background="#FFFFFF" BorderBrush="#E5E7EB">
        <TabItem Header="Desktop Files, Folders &amp; Shortcuts (Check Move to Organize)">
          <DataGrid Name="GridDesktop" AutoGenerateColumns="False" CanUserSortColumns="True" HeadersVisibility="Column" GridLinesVisibility="Horizontal" Background="#FFFFFF" BorderThickness="0" RowHeight="28">
            <DataGrid.Columns>
              <DataGridCheckBoxColumn Header="Move" Binding="{Binding MoveSelected, UpdateSourceTrigger=PropertyChanged}" Width="58"/>
              <DataGridTextColumn Header="Name" Binding="{Binding Name}" IsReadOnly="True" Width="230"/>
              <DataGridTextColumn Header="Type" Binding="{Binding ExtType}" IsReadOnly="True" Width="85"/>
              <DataGridTextColumn Header="Category" Binding="{Binding Category}" IsReadOnly="True" Width="95"/>
              <DataGridTextColumn Header="Date Modified" Binding="{Binding Modified}" IsReadOnly="True" Width="130"/>
              <DataGridTextColumn Header="Size" Binding="{Binding SizeDisplay}" SortMemberPath="SizeBytes" IsReadOnly="True" Width="85"/>
              <DataGridTextColumn Header="SHA-256" Binding="{Binding ShortHash}" IsReadOnly="True" Width="135"/>
              <DataGridTextColumn Header="Full Path" Binding="{Binding FullName}" IsReadOnly="True" Width="*"/>
            </DataGrid.Columns>
          </DataGrid>
        </TabItem>
        <TabItem Header="Action Ledger">
          <DataGrid Name="GridLedger" AutoGenerateColumns="False" IsReadOnly="True" HeadersVisibility="Column" GridLinesVisibility="Horizontal" Background="#FFFFFF" BorderThickness="0" RowHeight="28">
            <DataGrid.Columns>
              <DataGridTextColumn Header="Timestamp" Binding="{Binding Timestamp}" Width="145"/>
              <DataGridTextColumn Header="Action" Binding="{Binding Action}" Width="125"/>
              <DataGridTextColumn Header="File / Folder" Binding="{Binding FileName}" Width="200"/>
              <DataGridTextColumn Header="Destination" Binding="{Binding DestinationPath}" Width="*"/>
              <DataGridTextColumn Header="SHA-256" Binding="{Binding SHA256}" Width="140"/>
            </DataGrid.Columns>
          </DataGrid>
        </TabItem>
      </TabControl>

      <DockPanel Grid.Row="2" Margin="0,12,0,0">
        <TextBlock Name="ConfigSummary" DockPanel.Dock="Left" FontSize="11.5" Foreground="#6B7280" VerticalAlignment="Center"/>
        <Button Name="BtnOpenLedger" DockPanel.Dock="Right" Content="Open Ledger CSV" Padding="12,6" Background="#FFFFFF" BorderBrush="#D1D5DB" HorizontalAlignment="Right"/>
      </DockPanel>
    </Grid>
  </Grid>
</Window>
"@

$reader = (New-Object System.Xml.XmlNodeReader $xaml)
$window = [Windows.Markup.XamlReader]::Load($reader)
if (Test-Path -LiteralPath $IcoPath) {
    $window.Icon = [System.Windows.Media.Imaging.BitmapFrame]::Create([Uri]::new($IcoPath))
}

$StatusBanner        = $window.FindName("StatusBanner")
$ChkIncludeShortcuts = $window.FindName("ChkIncludeShortcuts")
$TxtSearch           = $window.FindName("TxtSearch")
$GridDesktop         = $window.FindName("GridDesktop")
$GridLedger          = $window.FindName("GridLedger")
$ConfigSummary       = $window.FindName("ConfigSummary")
$BtnScan             = $window.FindName("BtnScan")
$BtnSelectAll        = $window.FindName("BtnSelectAll")
$BtnPickDest         = $window.FindName("BtnPickDest")
$BtnOrganize         = $window.FindName("BtnOrganize")
$BtnDedupe           = $window.FindName("BtnDedupe")
$BtnOpenLedger       = $window.FindName("BtnOpenLedger")

$script:AllDesktopItems = @()
$script:AllLedgerRows   = @()

function Apply-SearchFilter {
    $q = if ($TxtSearch.Text) { $TxtSearch.Text.Trim().ToLower() } else { "" }
    if ([string]::IsNullOrWhiteSpace($q)) {
        $GridDesktop.ItemsSource = @($script:AllDesktopItems)
        $GridLedger.ItemsSource  = @($script:AllLedgerRows)
    } else {
        $GridDesktop.ItemsSource = @($script:AllDesktopItems | Where-Object {
            $_.Name.ToLower().Contains($q) -or $_.ExtType.ToLower().Contains($q) -or $_.Category.ToLower().Contains($q) -or $_.FullName.ToLower().Contains($q) -or $_.ShortHash.ToLower().Contains($q)
        })
        $GridLedger.ItemsSource = @($script:AllLedgerRows | Where-Object {
            $_.FileName.ToLower().Contains($q) -or $_.DestinationPath.ToLower().Contains($q) -or $_.Action.ToLower().Contains($q) -or $_.SHA256.ToLower().Contains($q)
        })
    }
}

function Refresh-Views {
    $cfg = Get-Config
    $ChkIncludeShortcuts.IsChecked = (-not [bool]$cfg.preserveShortcuts)
    $desktop = [Environment]::GetFolderPath("Desktop")
    $dateProp = if ($cfg.dateBasis -eq "createdAt") { "CreationTime" } else { "LastWriteTime" }

    $raw = @(Get-ChildItem -LiteralPath $desktop -Force | Where-Object { -not (Test-IsProtectedDesktopSystemItem $_) })
    $items = @()
    foreach ($entry in $raw) {
        $fp = Get-ItemFingerprint $entry $false
        $sz = $fp.SizeBytes
        $h = $fp.Hash
        $isFolder = [bool]$entry.PSIsContainer
        $ext = if ($isFolder) { "[Folder]" } elseif ($entry.Extension) { $entry.Extension.ToLower() } else { "file" }
        $isLink = (-not $isFolder) -and ($entry.Extension.ToLower() -in '.lnk','.url','.webloc')
        $age = ((Get-Date) - $entry.$dateProp).TotalDays
        $defaultMove = (-not ($cfg.preserveShortcuts -and $isLink)) -and ($age -ge [double]$cfg.minAgeDays)
        $items += [PSCustomObject]@{
            MoveSelected = $defaultMove
            Name = $entry.Name
            ExtType = $ext
            Category = (Get-CategoryKey $(if ($isFolder) { "" } else { $entry.Extension }) $isFolder)
            Modified = $entry.LastWriteTime.ToString("yyyy-MM-dd HH:mm")
            SizeBytes = $sz
            SizeDisplay = (Format-ByteSize $sz)
            ShortHash = "$($h.Substring(0,8))...$($h.Substring($h.Length-6))"
            FullName = $entry.FullName
        }
    }
    $script:AllDesktopItems = @($items)

    $rows = @(Read-LedgerRows)
    if ($rows.Count -gt 1) { [array]::Reverse($rows) }
    $script:AllLedgerRows = @($rows)

    Apply-SearchFilter
    $ConfigSummary.Text = "Target: $($cfg.destinationDrive)\\$($cfg.baseFolder) | Rule: $($cfg.datePattern) | Recycle Bin & This PC protected"
}

$TxtSearch.Add_TextChanged({ Apply-SearchFilter })

$ChkIncludeShortcuts.Add_Click({
    $cfg = Get-Config
    $cfg.preserveShortcuts = (-not [bool]$ChkIncludeShortcuts.IsChecked)
    Save-Config $cfg
    Refresh-Views
})

$BtnScan.Add_Click({
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    Refresh-Views
    $sw.Stop()
    $StatusBanner.Text = "Scanned $($script:AllDesktopItems.Count) Desktop items (files, folders, shortcuts) in $([math]::Round($sw.Elapsed.TotalMilliseconds, 1)) ms."
})

$BtnSelectAll.Add_Click({
    $allChecked = ($script:AllDesktopItems.Count -gt 0) -and (@($script:AllDesktopItems | Where-Object { -not $_.MoveSelected }).Count -eq 0)
    $targetVal = (-not $allChecked)
    foreach ($item in $script:AllDesktopItems) {
        $item.MoveSelected = $targetVal
    }
    Apply-SearchFilter
    $StatusBanner.Text = if ($targetVal) { "Checked all $($script:AllDesktopItems.Count) Desktop files, folders & shortcuts (Recycle Bin & This PC untouched)." } else { "Unchecked all items." }
})

$BtnPickDest.Add_Click({
    $cfg = Get-Config
    if (Select-DestinationFolder $cfg) {
        Refresh-Views
        $StatusBanner.Text = "Updated destination folder to $($cfg.destinationDrive)\\$($cfg.baseFolder)."
    }
})

$BtnOrganize.Add_Click({
    $checkedItems = @($script:AllDesktopItems | Where-Object { $_.MoveSelected })
    if ($checkedItems.Count -eq 0) {
        $StatusBanner.Text = "No items checked for Move. Click Select All or check rows first."
        return
    }
    $cfg = Get-Config
    if ($cfg.promptForDestinationBeforeMove -ne $false) {
        $prompt = [System.Windows.MessageBox]::Show(
            "Move $($checkedItems.Count) checked item(s) to $($cfg.destinationDrive)\\$($cfg.baseFolder)?\`n\`nYes = Move Now\`nNo = Pick a Different Destination Folder\`nCancel = Abort",
            "Choose Destination Folder",
            [System.Windows.MessageBoxButton]::YesNoCancel,
            [System.Windows.MessageBoxImage]::Question
        )
        if ($prompt -eq [System.Windows.MessageBoxResult]::Cancel) { return }
        if ($prompt -eq [System.Windows.MessageBoxResult]::No) {
            if (-not (Select-DestinationFolder $cfg)) { return }
            $cfg = Get-Config
        }
    }

    $result = Show-MovingProgressAndRun $checkedItems $cfg
    Refresh-Views
    $StatusBanner.Text = $result.message
    if ($result.movedCount -gt 0) {
        $celStats = Update-JobStats "organize" $result.movedCount $result.totalBytes $result.destinationSummary
        Show-CelebrationWindow $celStats
    } elseif ($result.guardBlocked) {
        $pickFallback = [System.Windows.MessageBox]::Show(
            "$($result.guardMessage)\`n\`nWould you like to choose another drive or folder (such as C:\\OrganizedDesktop) right now?",
            "Destination Drive Unavailable",
            [System.Windows.MessageBoxButton]::YesNo,
            [System.Windows.MessageBoxImage]::Warning
        )
        if ($pickFallback -eq [System.Windows.MessageBoxResult]::Yes) {
            if (Select-DestinationFolder $cfg) {
                $cfg2 = Get-Config
                $result2 = Show-MovingProgressAndRun $checkedItems $cfg2
                Refresh-Views
                $StatusBanner.Text = $result2.message
                if ($result2.movedCount -gt 0) {
                    $celStats2 = Update-JobStats "organize" $result2.movedCount $result2.totalBytes $result2.destinationSummary
                    Show-CelebrationWindow $celStats2
                }
            }
        }
    }
})

$BtnDedupe.Add_Click({
    $groups = @(Get-DuplicateGroups)
    if ($groups.Count -eq 0) {
        $StatusBanner.Text = "No SHA-256 duplicate files found on Desktop."
        return
    }
    $redundant = @()
    foreach ($g in $groups) {
        $sorted = $g.Group | Sort-Object { $_.File.CreationTime }
        $redundant += $sorted | Select-Object -Skip 1
    }
    $confirm = [System.Windows.MessageBox]::Show(
        "Found $($groups.Count) SHA-256 duplicate group(s) ($($redundant.Count) redundant files).\`n\`nYes = Move duplicates to Recycle Bin\`nNo = 3-Pass Secure Wipe (Irreversible)\`nCancel = Abort",
        "LitDesktop Duplicate Cleaner",
        [System.Windows.MessageBoxButton]::YesNoCancel,
        [System.Windows.MessageBoxImage]::Warning
    )
    if ($confirm -eq [System.Windows.MessageBoxResult]::Cancel) { return }
    if ($confirm -eq [System.Windows.MessageBoxResult]::Yes) {
        $recycleAsk = [System.Windows.MessageBox]::Show(
            "Are you sure you want to throw $($redundant.Count) duplicate file(s) into the Windows Recycle Bin?",
            "Confirm Move to Recycle Bin",
            [System.Windows.MessageBoxButton]::YesNo,
            [System.Windows.MessageBoxImage]::Question
        )
        if ($recycleAsk -ne [System.Windows.MessageBoxResult]::Yes) { return }
    }
    $freed = [long]0
    $doneCount = 0
    foreach ($item in $redundant) {
        try {
            $catKey = Get-CategoryKey $item.File.Extension $false
            if ($confirm -eq [System.Windows.MessageBoxResult]::Yes) {
                [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($item.File.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
                Write-LedgerRow "Recycled" $item.File.Name $catKey $item.File.Length $item.SHA256 $item.File.FullName "Windows Recycle Bin" "SHA-256 duplicate moved to Recycle Bin" 2.5
            } else {
                Invoke-SecureWipe $item.File.FullName
                Write-LedgerRow "Secure Deleted" $item.File.Name $catKey $item.File.Length $item.SHA256 $item.File.FullName "3-Pass Secure Wipe" "SHA-256 duplicate securely wiped" 8.0
            }
            $freed += $item.File.Length
            $doneCount++
        } catch {}
    }
    Refresh-Views
    $StatusBanner.Text = "Removed $doneCount SHA-256 duplicate file(s) and updated Ledger."
    if ($doneCount -gt 0) {
        $summary = if ($confirm -eq [System.Windows.MessageBoxResult]::Yes) { "Windows Recycle Bin" } else { "3-Pass Secure Wipe" }
        $celStats = Update-JobStats "deduplicate" $doneCount $freed $summary
        Show-CelebrationWindow $celStats
    }
})

$BtnOpenLedger.Add_Click({
    if (Test-Path -LiteralPath $LedgerPath) {
        Start-Process $LedgerPath
    } else {
        $StatusBanner.Text = "Ledger CSV has not been created yet. Run Move or Duplicate cleanup first."
    }
})

Refresh-Views
$window.ShowDialog() | Out-Null
`;
}

function buildReadmeTxt(rules: SortingRules, options: InstallerOptions, hasUiBundle: boolean): string {
  const drive = normalizeDriveLetter(rules.destinationDrive);
  const baseFolder = sanitizeBaseFolder(rules.baseFolder);
  return `LitDesktop — Windows 11 Personal Installer Bundle
=================================================

What is included:
1. Install_LitDesktop.cmd   - Double-click to install LitDesktop for your Windows user account.
2. Install_LitDesktop.ps1   - Configures shortcuts, optional Task Scheduler sweep, and config.
3. LitDesktop_App.ps1       - Windows 11 Desktop Bridge + Native WPF GUI engine (All types: .rar/.7z/.zip/folders/shortcuts).
4. LitDesktop_Config.json   - Your saved sorting rules (${drive}\\${baseFolder}, ${rules.datePattern}).
5. Uninstall_LitDesktop.cmd - Cleanly removes LitDesktop without touching your organized files.
6. LitDesktop.ico           - Orange-circle lit-joint Windows 11 app icon.${hasUiBundle ? '\n7. LitDesktop_UI.html       - Offline LitDesktop UI launched in native Edge app window.' : ''}

How to Install on Windows 11:
1. Extract this entire ZIP folder (Right-click -> Extract All...).
2. Open the "LitDesktop" folder inside the extracted directory.
3. Double-click "Install_LitDesktop.cmd".
4. If Windows SmartScreen asks for confirmation, click "More info" -> "Run anyway".
5. Launch "LitDesktop" anytime from your Start Menu${options.createDesktopShortcut ? ' or Desktop shortcut' : ''}.

Install Configuration Baked In:
- Destination: ${drive}\\${baseFolder}
- File Coverage: All file types (.rar, .7z, .zip, documents, media, unknown/extensionless), folders & shortcuts (Recycle Bin & This PC always protected)
- Date Pattern: ${rules.datePattern} (based on ${rules.dateBasis})
- Free Space Guard: Active on D:, E:, F: (${rules.safetyMarginPercent}% buffer) | C: Drive Exempt
- SHA-256 Deduplicator: Built-in (Recycle Bin or 3-Pass Secure Wipe)
- Scheduled Background Sweep: ${options.enableScheduledSweep ? `Every ${options.sweepIntervalMinutes} minutes` : 'Disabled (manual run via app)'}
`;
}

export function getInstallerBundleContents(
  rules: SortingRules,
  options: InstallerOptions,
  desktopUiHtml?: string
): InstallerFilePreview[] {
  const files: Array<{
    name: string;
    description: string;
    content: string;
    binaryBytes?: Uint8Array;
  }> = [
    {
      name: 'LitDesktop/Install_LitDesktop.cmd',
      description: 'Double-click Windows 11 setup launcher (no admin rights required)',
      content: buildInstallCmd(),
    },
    {
      name: 'LitDesktop/Install_LitDesktop.ps1',
      description: 'Installs app & UI bundle to %LocalAppData%\\LitDesktop, creates shortcuts',
      content: buildInstallPs1(options),
    },
    {
      name: 'LitDesktop/LitDesktop_App.ps1',
      description: 'Windows 11 Local HTTP Bridge (Edge App Mode) + Animated WPF Fallback Engine',
      content: buildLitDesktopAppPs1(),
    },
    {
      name: 'LitDesktop/LitDesktop_Config.json',
      description: 'Your customized date sorting rules & drive safety buffer settings',
      content: buildConfigJson(rules),
    },
    {
      name: 'LitDesktop/Uninstall_LitDesktop.cmd',
      description: 'Clean uninstaller launcher',
      content: buildUninstallCmd(),
    },
    {
      name: 'LitDesktop/Uninstall_LitDesktop.ps1',
      description: 'Removes shortcuts, scheduled task, and app directory cleanly',
      content: buildUninstallPs1(),
    },
    {
      name: 'LitDesktop/LitDesktop.ico',
      description: '32x32 Windows 11 app icon (lit joint inside an orange circle)',
      content: '; Binary Windows .ico icon (32x32 32-bit BGRA — lit joint inside an orange circle)',
      binaryBytes: buildLitDesktopIcoBytes(),
    },
    {
      name: 'LitDesktop/README.txt',
      description: 'Quick-start setup and usage instructions',
      content: buildReadmeTxt(rules, options, Boolean(desktopUiHtml)),
    },
  ];

  if (desktopUiHtml && desktopUiHtml.length > 0) {
    files.push({
      name: 'LitDesktop/LitDesktop_UI.html',
      description: 'Self-contained offline LitDesktop UI rendered inside native Edge App window',
      content: desktopUiHtml,
    });
  }

  const encoder = new TextEncoder();
  return files.map((f) => ({
    ...f,
    sizeBytes: f.binaryBytes
      ? f.binaryBytes.length
      : encoder.encode(f.content.replace(/\r?\n/g, '\r\n')).length,
  }));
}
