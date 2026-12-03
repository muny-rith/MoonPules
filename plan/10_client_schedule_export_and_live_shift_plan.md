# Plan 10: Client Schedule Export Studio & Live Shift Standardization
**Standardized Live Time Windows (`M / A1 / A2`), Brand Calendar Shift Indicators, & Separate Image/PDF Schedule Exports**

> Status: Completed & Verified

---

## 1. Executive Summary

MoonPulse manages contracted monthly deliverables (Live Streams, Posters, Short Videos) across multiple client brands. Previously:
- Live Stream slots on `BrandCalendarPage` only showed a generic radio icon and status icon without indicating the shift window (`10:00–12:00`, `12:00–14:00`, or `14:00–16:00`) at a glance.
- Exporting monthly client schedules relied on a static placeholder PDF link with no multi-client batch export, Khmer/English support, or PNG image export.

This plan standardizes the 3 agency Live shifts end-to-end, displays clean shift codes (`M`, `A1`, `A2`) on the operational calendar, and adds the **Export Schedule** modal (`ScheduleExportModal`) for exporting client-ready **PNG Images** and **PDF** files.

---

## 2. Live Time Window Standardization & Calendar Card UI

### 2.1 Canonical Live Shifts (`liveTimeWindows.js`)
Defined in [frontend/src/shared/utils/liveTimeWindows.js](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/shared/utils/liveTimeWindows.js) (and mirrored for backend missions in `server/src/modules/missions/liveTimeWindows.js`):

| Internal Shift Value | Calendar Card Code (`getCompactLiveShiftCode`) | Export Time Range (`formatLiveBadgeParts`) | Sort Rank |
| :--- | :--- | :--- | :---: |
| `LM: 10-12` | `M` | `10:00 – 12:00` | `1` |
| `LA1: 12-14` | `A1` | `12:00 – 14:00` | `2` |
| `LA2: 14-16` | `A2` | `14:00 – 16:00` | `3` |

Key shared helpers in [liveTimeWindows.js](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/shared/utils/liveTimeWindows.js):
- `normalizeLiveTimeWindow(timeWindow, contentType)` — maps canonical shorthands (`LM`, `LM1`, `LA1`, `LA2`, exact `10-12`/`12-14`/`14-16`) cleanly while preserving free-typed custom times (e.g. `13:00-15:00`, `10:00-13:00`) and clearing time windows for non-live formats.
- `sortDaySlots(slots)` — orders daily deliverables Live-first chronologically (`LM 10:00` → `LA1 12:00` → custom times e.g. `13:00-15:00` → `LA2 14:00`), followed by Posters and Short Videos.
- `assignUnlockedLiveTimes(...)` — assigns open shift presets (`LM -> LA1 -> LA2`) when moving unlocked canonical slots while preserving any custom client times (`13:00-15:00`) intact.
- `getCompactLiveShiftCode(timeWindow)` — splits `time_window` on `:` and strips leading `L` (`LM: 10-12` → `M`, `LA1: 12-14` / `LA1: 13-15` → `A1`, `LA2: 14-16` → `A2`).
- `formatLiveBadgeParts(timeWindow)` — returns `{ code, range, shortRange }` for schedule export layouts (supporting both standard shifts and custom hours).
- `LiveTimeInput` (`frontend/src/features/missions/components/LiveTimeInput.jsx`) — editable combobox allowing free custom time typing (`13:00-15:00`) or 1-click selection of `LM: 10-12`, `LA1: 12-14`, `LA2: 14-16` across `SetMissionModal`, `AddSlotModal`, and `SlotDatePopover`.

### 2.2 Brand Calendar Compact Shift Indicator (`BrandCalendarPage.jsx`)
- In [BrandCalendarPage.jsx](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/features/calendar/pages/BrandCalendarPage.jsx) and [calendar.css](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/features/calendar/calendar.css):
  - Added clean plain-text `.brand-cal-live-shift-badge` (`M`, `A1`, `A2` without heavy background/border pills) inside `.brand-cal-slot-status-wrap` right beside the status icon (`Clock`, `Check`, `AlertTriangle`, `Sparkles`).
  - Full `slot.time_window` remains visible on card hover tooltips and inside the Day Detail Modal.

---

## 3. Client Schedule Export Studio (`ScheduleExportModal`)

### 3.1 Entry Point & Unsaved Draft Safety
- Replaced the legacy static PDF link in [BrandCalendarPage.jsx](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/features/calendar/pages/BrandCalendarPage.jsx) with the **`Export Schedule`** button (`setIsScheduleExportOpen(true)`), guarded by `runWithUnsavedGuard('exporting schedules', ...)` so pending drag-and-drop moves are resolved first.

### 3.2 Export Modes & Default Separate Output
- **All Clients (`batch`, default):** Lists every contracted brand with scheduled deliverables for the month in a left sidebar:
  - Separate file export per client is built-in by default (`{BrandName}_{Month}_{Year}_Schedule.png` / `.pdf`).
  - When opening from a filtered single-brand view in `BrandCalendarPage`, that brand is pre-checked and previewed automatically; users can preview any brand or click `Select All`.
  - Each sidebar client row includes direct 1-click **`IMG`** and **`PDF`** download buttons.
  - Footer actions provide bulk **`Download Images (N)`** and **`Download PDFs (N)`** (no print dialog button clutter).
- **Master Calendar (`master`):** Combined A4 Landscape internal schedule displaying all brands sorted Live (`LM → LA1 → LA2`) first, downloadable via **`Download Image`** or **`Download PDF`** (`Master_Schedule_{Month}_{Year}.png` / `.pdf`).

### 3.3 Document Layouts & Typography (`ScheduleExportModal.css`)
- **Default Layout — A4 Landscape Calendar Grid (`297mm × 210mm`):**
  - **Masthead Header (`.sched-t4-header`):** High-visibility Chhorlyka agency logo (`logo.png`) + divider + Client Logo & Client Name lockup on the left; Month title + color-coded plain-text deliverable counts (`Live Streams · Posters · Total`) on the right.
  - **Calendar Grid Cards:** Uniform top-aligned deliverable cards (`justify-content: flex-start; min-height: 46px` for single items so Poster and Live cards align on the same horizontal row baseline). Client Live cards display **`LIVE STREAM`** and the crisp hour range (`10:00 – 12:00`, `12:00 – 14:00`, `14:00 – 16:00`) without internal shift prefixes.
- **Alternate Layout — A4 Portrait Schedule Sheet (`210mm × 297mm`):**
  - Summary metric cards, compact mini-month calendar overview, and chronological deliverable table with multi-page continuation splitting (`splitPortraitRows`).
- **Typography & Bilingual Controls:**
  - Configured `.sched-a4-page` and its headings to use `'Battambang'` first for visual consistency across both **English (`EN`)** and **Khmer (`ខ្មែរ`)** exports.
  - Includes **`Live Note`** toggle on **Calendar Grid** (renders `notes` cleanly below Live cards while keeping Poster/Video cards uniform and `Show Status` disabled) and both **`Topic / Note`** & **`Show Status`** on **Schedule Sheet** (`effectiveLayout === 'sheet'`).

---

## 4. Shared Export & Preview Architecture

| File | Responsibility |
| :--- | :--- |
| [frontend/src/shared/utils/pdfExport.js](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/shared/utils/pdfExport.js) | Shared `renderElementToCanvas` (awaits `document.fonts.ready` + `html2canvas`), `exportElementsToImages` (PNG), `exportElementsToPdf` (A4 PDF with link mapping), month constants, and `sanitizePdfFilename`. |
| [frontend/src/shared/components/ui/ScaledPreviewPage.jsx](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/shared/components/ui/ScaledPreviewPage.jsx) | Proportional WYSIWYG preview wrapper with `ResizeObserver` height tracking. |
| [frontend/src/shared/hooks/usePreviewScale.js](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/shared/hooks/usePreviewScale.js) | Responsive modal scale calculator (`scale` clamped to `0.25–1`). |
| [frontend/src/features/calendar/components/ScheduleExportModal.jsx](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/features/calendar/components/ScheduleExportModal.jsx) | Schedule export modal, mode/layout/language controls, client sidebar, and PNG/PDF batch exporters. |
| [frontend/src/features/calendar/components/ScheduleExportModal.css](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/features/calendar/components/ScheduleExportModal.css) | A4 Portrait/Landscape masthead, card grid alignment, sidebar, and typography styles. |
| [frontend/src/features/statistics/components/ExportModal.jsx](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/features/statistics/components/ExportModal.jsx) | Updated to reuse shared `ScaledPreviewPage`, `usePreviewScale`, and `pdfExport` helpers. |
| [frontend/src/features/calendar/pages/BrandCalendarPage.jsx](file:///C:/Users/Panda/Desktop/PERN/MoonPules/frontend/src/features/calendar/pages/BrandCalendarPage.jsx) | Integrates `ScheduleExportModal`, draft move guards, and compact `M1 / A1 / A2` shift text badges. |

---

## 5. Verification Summary
- **`oxlint` checks:**
  - `ScheduleExportModal.jsx`, `pdfExport.js`, `liveTimeWindows.js`: `0 errors`, `0 warnings`.
  - `BrandCalendarPage.jsx`: `0 errors` (`9` pre-existing unrelated warnings).
- **Production bundle (`npm --prefix frontend run build`):** Passed cleanly (`✓ built in 1.08s`, `2883 modules transformed`).
- **Node helper assertions:** Verified `formatLiveBadgeParts`, `getCompactLiveShiftCode` (`M1`, `A1`, `A2`), and `pdfExport.js` exports (`exportElementsToPdf`, `exportElementsToImages`, `sanitizePdfFilename`).
