import type {
  DesktopFile,
  DriveInfo,
  FileCategory,
  SortingRules,
} from '../types.ts';

const MONTH_NAMES = [
  '01-January',
  '02-February',
  '03-March',
  '04-April',
  '05-May',
  '06-June',
  '07-July',
  '08-August',
  '09-September',
  '10-October',
  '11-November',
  '12-December',
];

const ILLEGAL_WIN_CHARS_RE = /[<>:"|?*\x00-\x1f]/g;

export function normalizeDriveLetter(drive: string): string {
  const cleaned = (drive || '').trim().replace(/[\\/]+$/, '').toUpperCase();
  if (/^[A-Z]:$/.test(cleaned)) return cleaned;
  if (/^[A-Z]$/.test(cleaned)) return `${cleaned}:`;
  return 'D:';
}

export function sanitizeWindowsSegment(segment: string, fallback = 'Misc'): string {
  const cleaned = (segment || '')
    .replace(ILLEGAL_WIN_CHARS_RE, '_')
    .replace(/[\\/]+/g, '_')
    .replace(/^\.+|\.+$/g, '')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback;
  return cleaned;
}

export function sanitizeBaseFolder(baseFolder: string): string {
  const rawParts = (baseFolder || '')
    .replace(/\//g, '\\')
    .split('\\')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== '.' && part !== '..');

  const safeParts = rawParts
    .map((part) =>
      part
        .replace(ILLEGAL_WIN_CHARS_RE, '_')
        .replace(/\.+$/g, '')
        .trim()
    )
    .filter((part) => part.length > 0 && part !== '.' && part !== '..');

  return safeParts.length > 0 ? safeParts.join('\\') : 'OrganizedDesktop';
}

export function sanitizeFileName(fileName: string): string {
  const cleaned = (fileName || '')
    .replace(ILLEGAL_WIN_CHARS_RE, '_')
    .replace(/[\\/]+/g, '_')
    .trim()
    .replace(/\.+$/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'unnamed_file';
  return cleaned;
}

export function escapeCsvCell(val: string | number): string {
  const raw = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export async function computeSha256FromBuffer(buffer: ArrayBuffer): Promise<{ hash: string; durationMs: number }> {
  const start = performance.now();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(digest));
  const hash = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  const durationMs = Math.max(0.1, performance.now() - start);
  return { hash, durationMs };
}

export async function computeSha256FromText(content: string): Promise<{ hash: string; durationMs: number }> {
  const encoder = new TextEncoder();
  return computeSha256FromBuffer(encoder.encode(content).buffer);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(Math.abs(bytes)) / Math.log(1024)));
  const value = bytes / Math.pow(1024, exp);
  const decimals = exp === 0 ? 0 : exp === 1 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[exp]}`;
}

export function formatShortHash(sha256: string): string {
  if (!sha256 || sha256.length < 16) return sha256;
  return `${sha256.slice(0, 8)}...${sha256.slice(-6)}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function formatDateOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function classifyExtension(ext: string, isFolder = false): FileCategory {
  if (isFolder) return 'Folders';
  const clean = ext.toLowerCase().replace(/^\./, '');
  if (
    [
      'pdf', 'docx', 'doc', 'docm', 'xlsx', 'xls', 'xlsm', 'xlsb',
      'pptx', 'ppt', 'pptm', 'txt', 'md', 'csv', 'tsv', 'rtf',
      'odt', 'ods', 'odp', 'epub', 'pages', 'numbers', 'key', 'one',
    ].includes(clean)
  ) {
    return 'Documents';
  }
  if (
    [
      'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'heic',
      'heif', 'raw', 'cr2', 'nef', 'arw', 'dng', 'ico', 'tif', 'tiff',
      'psd', 'ai', 'eps',
    ].includes(clean)
  ) {
    return 'Images';
  }
  if (
    [
      'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'tbz2', 'xz',
      'txz', 'zst', 'iso', 'img', 'cab', 'wim', 'ace', 'arj', 'lzh', 'z',
    ].includes(clean)
  ) {
    return 'Archives';
  }
  if (
    ['exe', 'msi', 'msix', 'msixbundle', 'appx', 'appxbundle', 'bat', 'cmd', 'vbs', 'reg', 'inf'].includes(clean)
  ) {
    return 'Installers';
  }
  if (
    [
      'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'ps1', 'psm1', 'psd1',
      'sh', 'bash', 'json', 'xml', 'sql', 'yaml', 'yml', 'toml', 'ini',
      'cfg', 'conf', 'html', 'htm', 'css', 'scss', 'log', 'c', 'cpp', 'h',
      'hpp', 'cs', 'java', 'go', 'rs', 'php', 'rb', 'ipynb',
    ].includes(clean)
  ) {
    return 'Code';
  }
  if (
    [
      'mp4', 'mov', 'mkv', 'avi', 'wmv', 'flv', 'webm', 'm4v',
      'mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a', 'opus', 'mid', 'midi',
    ].includes(clean)
  ) {
    return 'Media';
  }
  if (['lnk', 'url', 'webloc', 'desktop'].includes(clean)) {
    return 'Shortcuts';
  }
  return 'Other';
}

export function isEligibleForOrganization(
  file: DesktopFile,
  rules: SortingRules,
  referenceNowMs: number
): { eligible: boolean; reason: string } {
  if (file.status !== 'clutter') {
    return { eligible: false, reason: 'Already processed' };
  }
  if (file.userDecision === 'leave' || (file.pinned && file.userDecision !== 'move')) {
    return { eligible: false, reason: 'Marked Leave on Desktop' };
  }
  if (file.userDecision === 'move') {
    return { eligible: true, reason: 'Marked Move to archive' };
  }
  if (rules.preserveShortcuts && file.category === 'Shortcuts') {
    return { eligible: false, reason: 'Shortcut preserved on Desktop' };
  }
  const targetDateMs = new Date(file[rules.dateBasis]).getTime();
  if (Number.isNaN(targetDateMs)) {
    return { eligible: false, reason: 'Invalid file timestamp' };
  }
  const ageDays = Math.max(0, (referenceNowMs - targetDateMs) / (1000 * 60 * 60 * 24));
  if (ageDays < rules.minAgeDays) {
    return {
      eligible: false,
      reason: `Modified ${ageDays.toFixed(1)}d ago (rule requires >= ${rules.minAgeDays}d)`,
    };
  }
  return { eligible: true, reason: 'Matches active date & category rules' };
}

export function buildDateSegment(
  isoDate: string,
  pattern: SortingRules['datePattern'],
  categoryFolder: string
): string {
  const safeCat = sanitizeWindowsSegment(categoryFolder, 'Misc');
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    if (pattern === 'Category/YYYY-MM') return `${safeCat}\\Unknown-Date`;
    return 'Unknown-Date';
  }

  const year = String(d.getFullYear());
  const monthIdx = d.getMonth();
  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const quarter = `Q${Math.floor(monthIdx / 3) + 1}`;

  switch (pattern) {
    case 'YYYY/MM-Month':
      return `${year}\\${MONTH_NAMES[monthIdx]}`;
    case 'YYYY/YYYY-MM-DD':
      return `${year}\\${year}-${mm}-${dd}`;
    case 'YYYY/Quarter':
      return `${year}\\${quarter}`;
    case 'YYYY':
      return year;
    case 'Category/YYYY-MM':
      return `${safeCat}\\${year}-${mm}`;
  }
}

export function buildDestinationPath(file: DesktopFile, rules: SortingRules): string {
  const drive = normalizeDriveLetter(rules.destinationDrive);
  const cleanBase = sanitizeBaseFolder(rules.baseFolder);
  const categoryFolder = sanitizeWindowsSegment(
    rules.categoryOverrides[file.category] || file.category,
    file.category
  );
  const safeName = sanitizeFileName(file.name);
  const dateIso = file[rules.dateBasis];
  const dateSegment = buildDateSegment(dateIso, rules.datePattern, categoryFolder);

  if (rules.datePattern === 'Category/YYYY-MM') {
    return `${drive}\\${cleanBase}\\${dateSegment}\\${safeName}`;
  }

  if (rules.includeCategorySubfolder) {
    return `${drive}\\${cleanBase}\\${dateSegment}\\${categoryFolder}\\${safeName}`;
  }

  return `${drive}\\${cleanBase}\\${dateSegment}\\${safeName}`;
}

export function resolveUniqueDestinationPaths(
  files: DesktopFile[],
  rules: SortingRules,
  existingDestinations: Iterable<string> = []
): Map<string, string> {
  const occupied = new Set<string>();
  for (const existing of existingDestinations) {
    if (existing) occupied.add(existing.toLowerCase());
  }

  const result = new Map<string, string>();

  for (const file of files) {
    const rawPath = buildDestinationPath(file, rules);
    const lastSlash = rawPath.lastIndexOf('\\');
    const dir = lastSlash >= 0 ? rawPath.slice(0, lastSlash) : '';
    const fileName = lastSlash >= 0 ? rawPath.slice(lastSlash + 1) : rawPath;

    const dotIdx = fileName.lastIndexOf('.');
    const hasExt = dotIdx > 0;
    const stem = hasExt ? fileName.slice(0, dotIdx) : fileName;
    const ext = hasExt ? fileName.slice(dotIdx) : '';

    let candidate = rawPath;
    let suffix = 1;
    while (occupied.has(candidate.toLowerCase())) {
      const nextName = `${stem} (${suffix})${ext}`;
      candidate = dir ? `${dir}\\${nextName}` : nextName;
      suffix += 1;
    }

    occupied.add(candidate.toLowerCase());
    result.set(file.id, candidate);
  }

  return result;
}

export interface SpaceGuardResult {
  allowed: boolean;
  exempt: boolean;
  freeBytes: number;
  projectedFreeBytes: number;
  requiredMinFreeBytes: number;
  freePercentAfter: number;
  reason: string;
}

export function checkDriveSpaceGuard(
  drive: DriveInfo,
  requiredBytes: number,
  safetyMarginPercent: number
): SpaceGuardResult {
  const normalizedLetter = normalizeDriveLetter(drive.letter);
  const freeBytes = Math.max(0, drive.totalBytes - drive.usedBytes);
  const projectedFreeBytes = freeBytes - requiredBytes;
  const freePercentAfter = drive.totalBytes > 0 ? (projectedFreeBytes / drive.totalBytes) * 100 : 0;
  const requiredMinFreeBytes = Math.round((drive.totalBytes * safetyMarginPercent) / 100);

  if (drive.exemptFromSpaceCheck || normalizedLetter === 'C:') {
    return {
      allowed: true,
      exempt: true,
      freeBytes,
      projectedFreeBytes,
      requiredMinFreeBytes,
      freePercentAfter,
      reason: 'C: drive is exempt from pre-flight destination space checks per system rule.',
    };
  }

  if (requiredBytes > freeBytes) {
    return {
      allowed: false,
      exempt: false,
      freeBytes,
      projectedFreeBytes,
      requiredMinFreeBytes,
      freePercentAfter,
      reason: `Insufficient space on ${normalizedLetter} (${formatBytes(freeBytes)} free, needs ${formatBytes(requiredBytes)}).`,
    };
  }

  if (projectedFreeBytes < requiredMinFreeBytes) {
    return {
      allowed: false,
      exempt: false,
      freeBytes,
      projectedFreeBytes,
      requiredMinFreeBytes,
      freePercentAfter,
      reason: `Safety threshold triggered: ${normalizedLetter} would drop to ${freePercentAfter.toFixed(1)}% free (minimum ${safetyMarginPercent}% required).`,
    };
  }

  return {
    allowed: true,
    exempt: false,
    freeBytes,
    projectedFreeBytes,
    requiredMinFreeBytes,
    freePercentAfter,
    reason: `Verified ${formatBytes(freeBytes)} free on ${normalizedLetter} (${freePercentAfter.toFixed(1)}% remaining after transfer).`,
  };
}

export function generateWin11PowerShellScript(rules: SortingRules): string {
  const drive = normalizeDriveLetter(rules.destinationDrive);
  const baseFolder = sanitizeBaseFolder(rules.baseFolder);
  const dateProp = rules.dateBasis === 'createdAt' ? 'CreationTime' : 'LastWriteTime';
  const dateFormatExpr =
    rules.datePattern === 'YYYY/MM-Month'
      ? `"$($dt.ToString('yyyy'))\\$($dt.ToString('MM-MMMM'))"`
      : rules.datePattern === 'YYYY/YYYY-MM-DD'
        ? `"$($dt.ToString('yyyy'))\\$($dt.ToString('yyyy-MM-dd'))"`
        : rules.datePattern === 'YYYY/Quarter'
          ? `"$($dt.ToString('yyyy'))\\Q$([math]::Ceiling($dt.Month / 3))"`
          : rules.datePattern === 'YYYY'
            ? `"$($dt.ToString('yyyy'))"`
            : `"$category\\$($dt.ToString('yyyy-MM'))"`;

  const docsDir = sanitizeWindowsSegment(rules.categoryOverrides.Documents, 'Documents');
  const imgsDir = sanitizeWindowsSegment(rules.categoryOverrides.Images, 'Pictures');
  const archDir = sanitizeWindowsSegment(rules.categoryOverrides.Archives, 'Archives');
  const instDir = sanitizeWindowsSegment(rules.categoryOverrides.Installers, 'Installers');
  const codeDir = sanitizeWindowsSegment(rules.categoryOverrides.Code, 'Scripts & Logs');
  const mediaDir = sanitizeWindowsSegment(rules.categoryOverrides.Media, 'Media');
  const folderDir = sanitizeWindowsSegment(rules.categoryOverrides.Folders || 'Folders', 'Folders');
  const otherDir = sanitizeWindowsSegment(rules.categoryOverrides.Other, 'Misc');

  return `<#
  LitDesktop — Windows 11 Desktop Organizer & SHA-256 Deduplicator
  Generated for destination ${drive}\\${baseFolder}
#>

$DesktopPath = [Environment]::GetFolderPath('Desktop')
$DestDrive   = "${drive}".TrimEnd('\\').ToUpper()
$DriveRoot   = "$DestDrive\\"
$DestRoot    = Join-Path $DriveRoot "${baseFolder}"
$LedgerCsv   = Join-Path $DestRoot "LitDesktop_Audit.csv"
$MinAgeDays  = ${rules.minAgeDays}
$SafetyPct   = ${rules.safetyMarginPercent}
$KeepLinks   = $${rules.preserveShortcuts ? 'true' : 'false'}

function Get-FileCategory([string]$Ext, [bool]$IsFolder) {
    if ($IsFolder) { return "${folderDir}" }
    switch ($Ext.ToLower().TrimStart('.')) {
        { $_ -in 'pdf','docx','doc','docm','xlsx','xls','xlsm','xlsb','pptx','ppt','pptm','txt','md','csv','tsv','rtf','odt','ods','odp','epub','pages','numbers','key','one' } { return "${docsDir}" }
        { $_ -in 'png','jpg','jpeg','webp','gif','svg','bmp','heic','heif','raw','cr2','nef','arw','dng','ico','tif','tiff','psd','ai','eps' } { return "${imgsDir}" }
        { $_ -in 'zip','rar','7z','tar','gz','tgz','bz2','tbz2','xz','txz','zst','iso','img','cab','wim','ace','arj','lzh','z' } { return "${archDir}" }
        { $_ -in 'exe','msi','msix','msixbundle','appx','appxbundle','bat','cmd','vbs','reg','inf' } { return "${instDir}" }
        { $_ -in 'ts','tsx','js','jsx','mjs','cjs','py','ps1','psm1','psd1','sh','bash','json','xml','sql','yaml','yml','toml','ini','cfg','conf','html','htm','css','scss','log','c','cpp','h','hpp','cs','java','go','rs','php','rb','ipynb' } { return "${codeDir}" }
        { $_ -in 'mp4','mov','mkv','avi','wmv','flv','webm','m4v','mp3','wav','flac','aac','ogg','wma','m4a','opus','mid','midi' } { return "${mediaDir}" }
        { $_ -in 'lnk','url','webloc','desktop' } { return "Shortcuts" }
        default { return "${otherDir}" }
    }
}

$Items = @(Get-ChildItem -LiteralPath $DesktopPath -Force | Where-Object {
    if ($_.Name.ToLower() -in 'desktop.ini','thumbs.db','$recycle.bin','system volume information') { return $false }
    if ($KeepLinks -and -not $_.PSIsContainer -and ($_.Extension.ToLower() -in '.lnk','.url','.webloc')) { return $false }
    $age = ((Get-Date) - $_.${dateProp}).TotalDays
    return ($age -ge $MinAgeDays)
})

if ($Items.Count -eq 0) { Write-Host "No clutter files or folders matching active date rule."; exit 0 }

$SizeCounts = @{}
$TotalBytes = [long]0
foreach ($it in $Items) {
    if ($it.PSIsContainer) {
        try {
            foreach ($fi in ([System.IO.DirectoryInfo]::new($it.FullName)).EnumerateFiles("*", [System.IO.SearchOption]::AllDirectories)) {
                $TotalBytes += $fi.Length
            }
        } catch {
            $sub = (Get-ChildItem -LiteralPath $it.FullName -File -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
            if ($null -ne $sub) { $TotalBytes += [long]$sub }
        }
    } else {
        $lenKey = [string]$it.Length
        $SizeCounts[$lenKey] = $(if ($SizeCounts.ContainsKey($lenKey)) { $SizeCounts[$lenKey] + 1 } else { 1 })
        $TotalBytes += [long]$it.Length
    }
}

# Check destination drive free space EXCEPT for C: drive
if ($DestDrive -ne "C:") {
    $DriveInfo = [System.IO.DriveInfo]::new($DestDrive)
    if (-not $DriveInfo.IsReady) {
        Write-Warning "Destination drive $DestDrive is not ready."
        exit 1
    }
    $MinFree = [math]::Round($DriveInfo.TotalSize * ($SafetyPct / 100))
    if (($DriveInfo.AvailableFreeSpace - $TotalBytes) -lt $MinFree) {
        Write-Warning "Space Guard blocked transfer: $DestDrive lacks sufficient free headroom."
        exit 1
    }
}

$SeenHashes = @{}
$LedgerRows = New-Object System.Collections.Generic.List[object]
$CreatedDirs = @{}
$RobocopyExe = Join-Path $env:SystemRoot "System32\\robocopy.exe"
$CopyBuf = New-Object byte[] 4194304 # 4 MB sequential buffer

foreach ($Item in $Items) {
    try {
        # Size-first SHA-256: only hash files that share an exact byte size (skips reading multi-GB unique archives/ISOs)
        if ($Item.PSIsContainer) {
            $Hash = "FOLDER-$($Item.Name)"
        } elseif (($SizeCounts[[string]$Item.Length] -gt 1) -and (($Item.Attributes -band 0x00401000) -eq 0)) {
            $Hash = (Get-FileHash -LiteralPath $Item.FullName -Algorithm SHA256).Hash
            if ($SeenHashes.ContainsKey($Hash)) {
                Write-Host "[DUPLICATE SHA-256] $($Item.Name) matches $($SeenHashes[$Hash])" -ForegroundColor Yellow
            } else {
                $SeenHashes[$Hash] = $Item.Name
            }
        } else {
            $Hash = "FAST-$($Item.Length)-$($Item.LastWriteTimeUtc.Ticks)"
        }

        $category = Get-FileCategory $Item.Extension ([bool]$Item.PSIsContainer)
        $dt = $Item.${dateProp}
        $dateFolder = ${dateFormatExpr}
        ${
          rules.datePattern === 'Category/YYYY-MM'
            ? '$TargetDir = Join-Path $DestRoot $dateFolder'
            : rules.includeCategorySubfolder
              ? '$TargetDir = Join-Path (Join-Path $DestRoot $dateFolder) $category'
              : '$TargetDir = Join-Path $DestRoot $dateFolder'
        }

        if (-not $CreatedDirs.ContainsKey($TargetDir)) {
            if (-not (Test-Path -LiteralPath $TargetDir)) { New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null }
            $CreatedDirs[$TargetDir] = $true
        }
        $TargetPath = Join-Path $TargetDir $Item.Name
        if (Test-Path -LiteralPath $TargetPath) {
            $base = if ($Item.PSIsContainer) { $Item.Name } else { [System.IO.Path]::GetFileNameWithoutExtension($Item.Name) }
            $ext  = if ($Item.PSIsContainer) { "" } else { $Item.Extension }
            $idx  = 1
            do {
                $TargetPath = Join-Path $TargetDir "$base ($idx)$ext"
                $idx++
            } while (Test-Path -LiteralPath $TargetPath)
        }

        $SrcRoot = [System.IO.Path]::GetPathRoot($Item.FullName).ToUpper()
        $DstRoot = [System.IO.Path]::GetPathRoot($TargetPath).ToUpper()
        if ($Item.PSIsContainer) {
            if ($SrcRoot -eq $DstRoot) {
                [System.IO.Directory]::Move($Item.FullName, $TargetPath)
            } elseif (Test-Path -LiteralPath $RobocopyExe) {
                $p = Start-Process -FilePath $RobocopyExe -ArgumentList @("\`"$($Item.FullName)\`"", "\`"$TargetPath\`"", "/MOVE", "/E", "/MT:16", "/R:1", "/W:1", "/NP", "/NFL", "/NDL", "/NJH", "/NJS") -WindowStyle Hidden -Wait -PassThru
                if ($p.ExitCode -lt 8) {
                    if (Test-Path -LiteralPath $Item.FullName) { Remove-Item -LiteralPath $Item.FullName -Recurse -Force -ErrorAction SilentlyContinue }
                } else {
                    Copy-Item -LiteralPath $Item.FullName -Destination $TargetPath -Recurse -Force
                    Remove-Item -LiteralPath $Item.FullName -Recurse -Force
                }
            } else {
                Copy-Item -LiteralPath $Item.FullName -Destination $TargetPath -Recurse -Force
                Remove-Item -LiteralPath $Item.FullName -Recurse -Force
            }
        } elseif ($SrcRoot -eq $DstRoot) {
            [System.IO.File]::Move($Item.FullName, $TargetPath)
        } else {
            $inS = [System.IO.FileStream]::new($Item.FullName, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read, 4194304, [System.IO.FileOptions]::SequentialScan)
            $outS = [System.IO.FileStream]::new($TargetPath, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None, 4194304)
            try {
                while (($r = $inS.Read($CopyBuf, 0, 4194304)) -gt 0) { $outS.Write($CopyBuf, 0, $r) }
                $outS.Flush()
            } finally {
                $outS.Dispose(); $inS.Dispose()
            }
            [System.IO.File]::SetCreationTimeUtc($TargetPath, [System.IO.File]::GetCreationTimeUtc($Item.FullName))
            [System.IO.File]::SetLastWriteTimeUtc($TargetPath, [System.IO.File]::GetLastWriteTimeUtc($Item.FullName))
            Remove-Item -LiteralPath $Item.FullName -Force
        }

        $itemBytes = if ($Item.PSIsContainer) { 0 } else { $Item.Length }
        $LedgerRows.Add([PSCustomObject]@{
            Timestamp   = (Get-Date).ToString("o")
            Action      = "Moved"
            FileName    = $Item.Name
            SizeBytes   = $itemBytes
            SHA256      = $Hash
            Source      = $Item.FullName
            Destination = $TargetPath
        }) | Out-Null
    } catch {
        Write-Warning "Skipped $($Item.Name): $($_.Exception.Message)"
    }
}

if ($LedgerRows.Count -gt 0) {
    $LedgerRows | Export-Csv -Path $LedgerCsv -Append -NoTypeInformation -Encoding UTF8
    Write-Host "Organized $($LedgerRows.Count) desktop items and updated ledger at $LedgerCsv" -ForegroundColor Green
}
`;
}
