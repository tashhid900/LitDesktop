# LitDesktop
 ![Image Alt](https://github.com/tashhid900/LitDesktop/blob/182d6c50702dec808936f0e274068ead7af801ec/1.png)
**A Windows 11 desktop organizer that lets you choose what stays, find what you moved, and catch exact duplicates.**

LitDesktop turns a cluttered desktop into a searchable archive. Review files before they move, organize them with rules you control, and restore eligible files from the action ledger.

## Quick Start

1. Extract the LitDesktop installer ZIP and run the included installer. No administrator rights or separate runtime installation are required.
2. Open LitDesktop and scan your Desktop, or add local files and folders using the picker or drag-and-drop.
3. Mark items **Move** or **Leave**, choose an archive destination, and click **Light & Move**.

## Features

### An Interactive Windows 11 Desktop

- Click **Click me.Light me** to snap scattered icons into a grid over the Windows 11 Bloom wallpaper. Turn the intro off or replay it anytime.
- Drag icons, files, and folders between slots to snap or swap them. LitDesktop saves your layout, and **Align Slots** resets it.
- Drop a file onto **Light & Move** to organize it, or onto **Recycle Bin** to open duplicate inspection without deleting it.
- Inspect an item's category, size, and proposed destination from the desktop. View SHA-256 fingerprints where available, mark an item **Move** or **Leave**, or move it directly.
- Open tools in floating, frosted-glass windows, switch between light and dark themes, or return to the desktop from the taskbar.

### Scan, Review, and Organize

- Scan files and folders, including documents, media, code, installers, shortcuts, and common archive formats such as `.zip`, `.rar`, `.7z`, `.tar`, `.gz`, and `.iso`.
- Mark items individually or in bulk. **This PC**, **Recycle Bin**, and protected system items stay out of file moves.
- Filter by category or status (**Present**, **To Move**, **Leave**, **Moved**) and sort by name, type, size, or date modified.
- Optionally review or change the destination before moving. If a name already exists, LitDesktop renames the incoming item rather than overwriting the original.
- Follow live progress and see a **Job Well Done!** summary with items cleared, storage moved, lifetime totals, and estimated time saved.

### Archive Rules and Drive Space Guard

Choose whether to sort by creation date or last modified date, then pick a folder layout: `YYYY\MM-Month`, `YYYY\YYYY-MM-DD`, `YYYY\Q1` through `YYYY\Q4`, `YYYY`, or `Category\YYYY-MM`.

Set the archive root, rename category folders, require a minimum file age of 0–60 days, and choose whether to preserve `.lnk` and `.url` shortcuts. **Drive Space Guard** checks destination free space and blocks moves that would breach your configured 1–20% buffer. The buffer does not apply to `C:`.

### Exact Duplicate Detection

LitDesktop groups files by size before comparing SHA-256 hashes, so it can find byte-identical copies even when their names differ. It recommends which copy to keep and estimates how much space you could reclaim. You can override the recommendation before confirming cleanup.

Choose **Recycle Bin** for reversible cleanup or **3-Pass Secure Wipe** for irreversible overwrite.

> [!WARNING]
> Secure Wipe cannot be undone. File overwrites do not guarantee physical erasure on SSDs or removal of cloud-synced copies.

### Dashboard and Action Ledger

See pending clutter, duplicate waste, storage by category, drive space, and daily activity for moves, deduplication, and Space Guard blocks. Search across both current desktop items and files already moved to the archive.

The ledger records moves, recycling, wipes, restores, and Space Guard blocks, with timestamps, paths, and hashes where applicable. Filter or search the history, restore eligible files to the Desktop, or export the ledger as CSV or JSON.

### Windows Integration and Transfer Performance

The self-contained Windows 11 package launches the interface in Microsoft Edge app mode. It offers optional Start Menu and Desktop shortcuts, scheduled auto-sweeps at intervals from 15 minutes to 24 hours, and a standalone PowerShell script.

Transfers use same-volume moves where possible, `robocopy /MT:16` for folders moved across drives, and 4 MB buffered streams for cross-drive files. A persistent hash cache reduces repeat hashing, and OneDrive placeholder protection helps avoid touching cloud-only files.

### AI Assistant and Stress Testing

Use the built-in, multi-turn assistant to review your current
