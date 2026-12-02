const LIVE_TIME_SLOTS = [
  { code: 'LM', value: 'LM: 10-12', rank: 1 },
  { code: 'LA1', value: 'LA1: 12-14', rank: 2 },
  { code: 'LA2', value: 'LA2: 14-16', rank: 3 },
];

const LIVE_OVERFLOW_TIME_WINDOW = 'LA2: 14-16';

const isLiveContentType = (contentType) =>
  String(contentType || '').trim().toLowerCase() === 'live';

const CANONICAL_LM_REGEX =
  /^(?:LM1?(?:\s*[:-]\s*10(?::?00)?\s*[-–—]\s*12(?::?00)?)?|10(?::?00)?\s*[-–—]\s*12(?::?00)?)$/;
const CANONICAL_LA1_REGEX =
  /^(?:LA1(?:\s*[:-]\s*12(?::?00)?\s*[-–—]\s*14(?::?00)?)?|12(?::?00)?\s*[-–—]\s*14(?::?00)?)$/;
const CANONICAL_LA2_REGEX =
  /^(?:LA2(?:\s*[:-]\s*14(?::?00)?\s*[-–—]\s*16(?::?00)?)?|14(?::?00)?\s*[-–—]\s*16(?::?00)?)$/;

/**
 * Normalize time_window values for storage in tb_brand_mission_slot.
 * Preserves free-typed custom times (e.g. "13:00-15:00" or "LA1: 13-15") without overwriting.
 * Non-live deliverables (photo, video, status) always store null.
 */
const normalizeSlotTimeWindow = (timeWindow, contentType = 'photo') => {
  if (!isLiveContentType(contentType)) {
    return null;
  }

  const raw = String(timeWindow || '').trim();
  if (!raw) return null;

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

const getLiveTimeRank = (timeWindow) => {
  const normalized = normalizeSlotTimeWindow(timeWindow, 'live');
  const found = LIVE_TIME_SLOTS.find((s) => s.value === normalized);
  return found ? found.rank : 99;
};

const parseYmdParts = (ymd) => {
  if (!ymd || typeof ymd !== 'string') return null;
  const match = ymd.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return {
    year: parseInt(match[1], 10),
    month: parseInt(match[2], 10),
    day: parseInt(match[3], 10),
  };
};

module.exports = {
  LIVE_TIME_SLOTS,
  LIVE_OVERFLOW_TIME_WINDOW,
  isLiveContentType,
  normalizeSlotTimeWindow,
  getLiveTimeRank,
  parseYmdParts,
};
