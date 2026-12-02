export const LIVE_TIME_SLOTS = [
  {
    code: 'LM',
    compactCode: 'M',
    value: 'LM: 10-12',
    label: 'LM: 10-12 (10:00 - 12:00)',
    shortLabel: 'LM 10-12',
    fullRange: '10:00 – 12:00',
    rank: 1,
  },
  {
    code: 'LA1',
    compactCode: 'A1',
    value: 'LA1: 12-14',
    label: 'LA1: 12-14 (12:00 - 14:00)',
    shortLabel: 'LA1 12-14',
    fullRange: '12:00 – 14:00',
    rank: 2,
  },
  {
    code: 'LA2',
    compactCode: 'A2',
    value: 'LA2: 14-16',
    label: 'LA2: 14-16 (14:00 - 16:00)',
    shortLabel: 'LA2 14-16',
    fullRange: '14:00 – 16:00',
    rank: 3,
  },
];

export const LIVE_TIME_SELECT_OPTIONS = LIVE_TIME_SLOTS.map((slot) => ({
  value: slot.value,
  label: slot.value,
}));

export const LIVE_OVERFLOW_TIME_WINDOW = 'LA2: 14-16';

export const isLiveContentType = (contentType) =>
  String(contentType || '').trim().toLowerCase() === 'live';

/**
 * Normalize legacy or shorthand time window inputs into canonical LM / LA1 / LA2 strings.
 * Non-live formats (photo, video, status) never have a fixed posting time window.
 */
const CANONICAL_LM_REGEX =
  /^(?:LM1?(?:\s*[:-]\s*10(?::?00)?\s*[-–—]\s*12(?::?00)?)?|10(?::?00)?\s*[-–—]\s*12(?::?00)?)$/;
const CANONICAL_LA1_REGEX =
  /^(?:LA1(?:\s*[:-]\s*12(?::?00)?\s*[-–—]\s*14(?::?00)?)?|12(?::?00)?\s*[-–—]\s*14(?::?00)?)$/;
const CANONICAL_LA2_REGEX =
  /^(?:LA2(?:\s*[:-]\s*14(?::?00)?\s*[-–—]\s*16(?::?00)?)?|14(?::?00)?\s*[-–—]\s*16(?::?00)?)$/;
const SHIFT_PREFIX_REGEX = /^(LM1?|LA1|LA2)\s*[:\s]+(.+)$/i;

const stripShiftPrefix = (raw) => {
  const clean = String(raw || '').trim();
  const match = clean.match(SHIFT_PREFIX_REGEX);
  return match ? { code: match[1].toUpperCase(), rest: match[2].trim() } : { code: null, rest: clean };
};

export const normalizeLiveTimeWindow = (timeWindow, contentType = 'live') => {
  if (!isLiveContentType(contentType)) {
    return '';
  }

  const raw = String(timeWindow || '').trim();
  if (!raw) return '';

  const upper = raw.toUpperCase().replace(/\s+/g, ' ');
  if (CANONICAL_LM_REGEX.test(upper)) {
    return 'LM: 10-12';
  }
  if (CANONICAL_LA1_REGEX.test(upper)) {
    return 'LA1: 12-14';
  }
  if (CANONICAL_LA2_REGEX.test(upper)) {
    return 'LA2: 14-16';
  }

  return raw;
};

export const isCanonicalLiveTimeWindow = (timeWindow) => {
  const normalized = normalizeLiveTimeWindow(timeWindow, 'live');
  return LIVE_TIME_SLOTS.some((s) => s.value === normalized);
};

export const getLiveTimeRank = (timeWindow) => {
  const normalized = normalizeLiveTimeWindow(timeWindow, 'live');
  const found = LIVE_TIME_SLOTS.find((s) => s.value === normalized);
  if (found) return found.rank;
  const { code } = stripShiftPrefix(normalized);
  if (code === 'LM' || code === 'LM1') return 1;
  if (code === 'LA1') return 2;
  if (code === 'LA2') return 3;
  return 99;
};

const getLiveSortMinutes = (timeWindow) => {
  const normalized = normalizeLiveTimeWindow(timeWindow, 'live');
  if (normalized === 'LM: 10-12') return 600;
  if (normalized === 'LA1: 12-14') return 720;
  if (normalized === 'LA2: 14-16') return 840;

  const { rest } = stripShiftPrefix(normalized);
  const match = rest.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) return 9999;

  let hour = parseInt(match[1], 10);
  const minute = match[2] ? parseInt(match[2], 10) : 0;
  const meridiem = match[3] ? match[3].toUpperCase() : '';
  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;
  if (!Number.isFinite(hour) || hour > 23 || minute > 59) return 9999;
  return hour * 60 + minute;
};

/**
 * Sort planned deliverables for a day:
 *   1. Live Streams first, ordered chronologically (LM 10-12 -> LA1 12-14 -> LA2 14-16 & custom times)
 *   2. Photo & Video (and other non-live formats) below in existing order
 */
export const sortDaySlots = (slots = []) => {
  if (!Array.isArray(slots) || slots.length <= 1) return [...(slots || [])];

  return slots
    .map((slot, index) => ({ slot, index }))
    .sort((a, b) => {
      const aIsLive = isLiveContentType(a.slot.content_type);
      const bIsLive = isLiveContentType(b.slot.content_type);

      if (aIsLive !== bIsLive) {
        return aIsLive ? -1 : 1;
      }

      if (aIsLive && bIsLive) {
        const minDiff = getLiveSortMinutes(a.slot.time_window) - getLiveSortMinutes(b.slot.time_window);
        if (minDiff !== 0) return minDiff;
      }

      const idA = Number(a.slot.id);
      const idB = Number(b.slot.id);
      if (Number.isFinite(idA) && Number.isFinite(idB) && idA !== idB) {
        return idA - idB;
      }

      return a.index - b.index;
    })
    .map((item) => item.slot);
};

/**
 * Pick the next available Live time window for a given day's slots across all brands:
 *   #1 -> LM: 10-12
 *   #2 -> LA1: 12-14
 *   #3 -> LA2: 14-16
 *   #4+ (overflow beyond 3) -> LA2: 14-16
 */
export const pickNextLiveTimeForDay = (daySlots = [], excludeSlotIndexOrId = null) => {
  const existingLives = (daySlots || []).filter((s, idx) => {
    if (!isLiveContentType(s?.content_type)) return false;
    if (excludeSlotIndexOrId !== null && excludeSlotIndexOrId !== undefined) {
      if (s.id !== undefined && String(s.id) === String(excludeSlotIndexOrId)) return false;
      if (idx === excludeSlotIndexOrId) return false;
    }
    return true;
  });

  const usedRanks = new Set(existingLives.map((s) => getLiveTimeRank(s.time_window)));
  for (const option of LIVE_TIME_SLOTS) {
    if (!usedRanks.has(option.rank)) {
      return option.value;
    }
  }
  return LIVE_OVERFLOW_TIME_WINDOW;
};

/**
 * Completed, compensated, or FB-post-linked slots are locked from drag-move.
 */
export const isSlotLocked = (slot, resolvedDisplay = null) => {
  if (!slot) return true;
  if (slot.linked_post_id || slot.linked_post?.id || resolvedDisplay?.linked?.id) return true;
  if (slot.is_compensated || slot.slot_status === 'compensated' || slot.computed_status === 'compensated') {
    return true;
  }
  if (resolvedDisplay?.isCompleted || slot.computed_status === 'completed') return true;
  return false;
};

/**
 * Given an ordered array of unlocked Live slots plus any locked Live slots on a day,
 * assign canonical time windows (LM -> LA1 -> LA2, with 4th+ overflowing to LA2)
 * without mutating locked slots' existing time windows.
 */
export const assignUnlockedLiveTimes = (orderedUnlockedLives = [], lockedLives = []) => {
  const lockedCountByRank = { 1: 0, 2: 0, 3: 0 };
  lockedLives.forEach((s) => {
    const r = getLiveTimeRank(s.time_window);
    if (r >= 1 && r <= 3) lockedCountByRank[r] += 1;
  });

  const availablePrimary = [];
  if (lockedCountByRank[1] === 0) availablePrimary.push('LM: 10-12');
  if (lockedCountByRank[2] === 0) availablePrimary.push('LA1: 12-14');
  if (lockedCountByRank[3] === 0) availablePrimary.push('LA2: 14-16');

  let bucketIdx = 0;
  return orderedUnlockedLives.map((slot) => {
    const rawTime = String(slot?.time_window || '').trim();
    if (rawTime && !isCanonicalLiveTimeWindow(rawTime)) {
      return { slot, nextTimeWindow: rawTime };
    }
    const nextTimeWindow = availablePrimary[bucketIdx] || LIVE_OVERFLOW_TIME_WINDOW;
    bucketIdx += 1;
    return { slot, nextTimeWindow };
  });
};

const formatCompactCustomRange = (raw) => {
  const { rest } = stripShiftPrefix(raw);
  const wholeHours = rest.match(/^(\d{1,2})(?::00)?\s*[-–—]\s*(\d{1,2})(?::00)?$/);
  if (wholeHours) {
    return `${wholeHours[1]}-${wholeHours[2]}`;
  }
  return rest.replace(/\s*[-–—]\s*/g, '-');
};

/**
 * Format time window cleanly for compact month badges in PlannerPage.
 */
export const formatTimeWindowChip = (timeWindow) => {
  const raw = String(timeWindow || '').trim();
  if (!raw) return '';
  const normalized = normalizeLiveTimeWindow(raw, 'live');
  const found = LIVE_TIME_SLOTS.find((s) => s.value === normalized);
  if (found) return found.shortLabel;
  return formatCompactCustomRange(raw);
};

/**
 * Extract structured code & crisp display range for print/PDF schedules (e.g. LM + 10:00 – 12:00).
 */
export const formatLiveBadgeParts = (timeWindow) => {
  const raw = String(timeWindow || '').trim();
  if (!raw) return { code: 'LIVE', range: '', shortRange: '' };
  const normalized = normalizeLiveTimeWindow(raw, 'live');
  const found = LIVE_TIME_SLOTS.find((s) => s.value === normalized);
  if (found) {
    return { code: found.code, range: found.fullRange, shortRange: found.shortLabel };
  }
  const { code, rest } = stripShiftPrefix(raw);
  const wholePair = rest.match(/^(\d{1,2})\s*[-–—]\s*(\d{1,2})$/);
  const cleanRange = wholePair
    ? `${wholePair[1].padStart(2, '0')}:00 – ${wholePair[2].padStart(2, '0')}:00`
    : rest.replace(/\s*[-–—]\s*/g, ' – ');
  return {
    code: code || 'LIVE',
    range: cleanRange,
    shortRange: formatCompactCustomRange(raw),
  };
};

/**
 * Compact shift label (M, A1, A2) for BrandCalendarPage cell cards:
 * Splits DB value on ':' (e.g. "LM: 10-12" -> "LM"), strips leading 'L' -> "M", "A1", "A2".
 */
export const getCompactLiveShiftCode = (timeWindow) => {
  const raw = String(timeWindow || '').trim();
  if (!raw || !raw.includes(':')) return '';
  const prefix = raw.split(':')[0].trim().toUpperCase();
  if (!/^[A-Z]+[0-9]*$/.test(prefix)) return '';
  return prefix.startsWith('L') ? prefix.slice(1) : prefix;
};
