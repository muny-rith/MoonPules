require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const db = require('../config/db');
const { formatLocalDateStr } = require('../modules/missions/missions.service');
const {
  LIVE_TIME_SLOTS,
  LIVE_OVERFLOW_TIME_WINDOW,
  isLiveContentType,
  normalizeSlotTimeWindow,
} = require('../modules/missions/liveTimeWindows');

const localHourFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Phnom_Penh',
  hour: 'numeric',
  hour12: false,
});

const getLocalHour = (timestamp) => {
  if (!timestamp) return null;
  const d = new Date(timestamp);
  if (isNaN(d.getTime())) return null;
  const raw = parseInt(localHourFormatter.format(d), 10);
  if (isNaN(raw)) return null;
  return raw === 24 ? 0 : raw;
};

const getBucketByHour = (hour) => {
  if (hour === null) return null;
  if (hour < 12) return 'LM: 10-12';
  if (hour < 14) return 'LA1: 12-14';
  return 'LA2: 14-16';
};

const canonicalValues = new Set(LIVE_TIME_SLOTS.map((s) => s.value));

async function migrateLiveTimeWindows() {
  const apply = process.argv.includes('--apply');
  console.log(`\n=== Live Time Window Migration (${apply ? 'APPLY' : 'DRY-RUN'}) ===\n`);

  const { rows } = await db.query(
    `SELECT s.id, s.mission_id, s.planned_date, s.content_type, s.time_window, s.linked_post_id,
            p.published_time, p.scheduled_time
     FROM tb_brand_mission_slot s
     LEFT JOIN tb_post_tracker p ON p.id = s.linked_post_id
     ORDER BY s.planned_date ASC, s.id ASC`
  );

  const updates = [];
  const liveByDate = new Map();

  for (const row of rows) {
    if (!isLiveContentType(row.content_type)) {
      if (row.time_window !== null) {
        updates.push({
          id: row.id,
          content_type: row.content_type,
          planned_date: formatLocalDateStr(row.planned_date),
          from: row.time_window,
          to: null,
        });
      }
      continue;
    }

    const dateKey = formatLocalDateStr(row.planned_date);
    if (!liveByDate.has(dateKey)) liveByDate.set(dateKey, []);
    liveByDate.get(dateKey).push(row);
  }

  const primaryOrder = LIVE_TIME_SLOTS.map((s) => s.value);

  for (const [dateKey, dayLives] of liveByDate.entries()) {
    const usedPrimary = new Set();
    const assigned = new Map();

    // 1. Keep already canonical values first
    for (const slot of dayLives) {
      const normalized = normalizeSlotTimeWindow(slot.time_window, 'live');
      if (canonicalValues.has(normalized)) {
        assigned.set(slot.id, normalized);
        usedPrimary.add(normalized);
      }
    }

    // 2. Map legacy/null linked Live slots using their actual publish/schedule hour (UTC+7)
    for (const slot of dayLives) {
      if (assigned.has(slot.id)) continue;
      const postTs = slot.published_time || slot.scheduled_time;
      const preferred = getBucketByHour(getLocalHour(postTs));
      if (preferred) {
        let chosen = preferred;
        if (preferred !== LIVE_OVERFLOW_TIME_WINDOW && usedPrimary.has(preferred)) {
          chosen = primaryOrder.find((v) => !usedPrimary.has(v)) || LIVE_OVERFLOW_TIME_WINDOW;
        }
        assigned.set(slot.id, chosen);
        usedPrimary.add(chosen);
      }
    }

    // 3. Assign remaining unlinked legacy/null Live slots in LM -> LA1 -> LA2 -> LA2(overflow) order
    for (const slot of dayLives) {
      if (assigned.has(slot.id)) continue;
      const nextBucket = primaryOrder.find((v) => !usedPrimary.has(v)) || LIVE_OVERFLOW_TIME_WINDOW;
      assigned.set(slot.id, nextBucket);
      usedPrimary.add(nextBucket);
    }

    for (const slot of dayLives) {
      const nextValue = assigned.get(slot.id);
      if (slot.time_window !== nextValue) {
        updates.push({
          id: slot.id,
          content_type: 'live',
          planned_date: dateKey,
          from: slot.time_window,
          to: nextValue,
        });
      }
    }
  }

  const nonLiveCleared = updates.filter((u) => !isLiveContentType(u.content_type)).length;
  const liveUpdated = updates.filter((u) => isLiveContentType(u.content_type)).length;

  console.log(`Total scanned slots: ${rows.length}`);
  console.log(`Non-live slots cleared to NULL: ${nonLiveCleared}`);
  console.log(`Live slots mapped to LM/LA1/LA2: ${liveUpdated}`);

  const multiLiveDays = [...liveByDate.entries()].filter(([, list]) => list.length >= 3);
  if (multiLiveDays.length > 0) {
    console.log('\nDays with >= 3 Live streams:');
    for (const [dateKey, list] of multiLiveDays) {
      const preview = list.map((s) => {
        const changed = updates.find((u) => u.id === s.id);
        return `#${s.id}:${changed ? changed.to : s.time_window}`;
      });
      console.log(`  ${dateKey} (${list.length} lives): ${preview.join(', ')}`);
    }
  }

  if (!apply) {
    console.log('\nDry-run complete. Re-run with --apply to write updates.\n');
    return;
  }

  if (updates.length === 0) {
    console.log('\nNo rows need updating.\n');
    return;
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    for (const u of updates) {
      await client.query(
        `UPDATE tb_brand_mission_slot
         SET time_window = $1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [u.to, u.id]
      );
    }
    await client.query('COMMIT');
    console.log(`\nSuccessfully applied ${updates.length} updates.\n`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

migrateLiveTimeWindows()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
