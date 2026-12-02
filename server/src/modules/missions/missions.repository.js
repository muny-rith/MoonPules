const db = require('../../config/db');
const { normalizeSlotTimeWindow, parseYmdParts } = require('./liveTimeWindows');

const SLOT_ORDER_SQL = `
  s.planned_date ASC,
  CASE WHEN LOWER(s.content_type) = 'live' THEN 0 ELSE 1 END ASC,
  CASE
    WHEN UPPER(COALESCE(s.time_window, '')) LIKE 'LM%' THEN 1
    WHEN UPPER(COALESCE(s.time_window, '')) LIKE 'LA1%' THEN 2
    WHEN UPPER(COALESCE(s.time_window, '')) LIKE 'LA2%' THEN 3
    ELSE 99
  END ASC,
  s.id ASC
`;

/**
 * Get mission by brand, month, year
 */
const getMission = async (brandId, month, year) => {
  const result = await db.query(
    `SELECT * FROM tb_brand_mission 
     WHERE brand_id = $1 AND month = $2 AND year = $3`,
    [brandId, month, year]
  );
  return result.rows[0] || null;
};

/**
 * Get all missions for a specific month/year
 */
const getAllMissionsForMonth = async (month, year) => {
  const result = await db.query(
    `SELECT * FROM tb_brand_mission 
     WHERE month = $1 AND year = $2
     ORDER BY brand_name ASC`,
    [month, year]
  );
  return result.rows;
};

/**
 * Upsert master mission
 */
const upsertMission = async ({
  brand_id,
  brand_name,
  month,
  year,
  target_posters = 0,
  target_live_streams = 0,
  target_videos = 0,
  target_status_posts = 0,
  notes = null
}) => {
  const result = await db.query(
    `INSERT INTO tb_brand_mission 
       (brand_id, brand_name, month, year, target_posters, target_live_streams, target_videos, target_status_posts, notes, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
     ON CONFLICT (brand_id, month, year) DO UPDATE
     SET brand_name = EXCLUDED.brand_name,
         target_posters = EXCLUDED.target_posters,
         target_live_streams = EXCLUDED.target_live_streams,
         target_videos = EXCLUDED.target_videos,
         target_status_posts = EXCLUDED.target_status_posts,
         notes = COALESCE(EXCLUDED.notes, tb_brand_mission.notes),
         updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [brand_id, brand_name, month, year, target_posters, target_live_streams, target_videos, target_status_posts, notes]
  );
  return result.rows[0];
};

/**
 * Get day slots for a mission
 */
const getSlotsByMissionId = async (missionId) => {
  const result = await db.query(
    `SELECT s.*, 
            p.fb_post_id, p.status as post_status, p.published_time, p.scheduled_time, p.message as post_message,
            p.media_url, p.thumbnail_url, p.page_id, p.media_type
     FROM tb_brand_mission_slot s
     LEFT JOIN tb_post_tracker p ON p.id = s.linked_post_id
     WHERE s.mission_id = $1
     ORDER BY ${SLOT_ORDER_SQL}`,
    [missionId]
  );
  return result.rows;
};

/**
 * Get missions overlapping a [startDate, endDate] range (or all missions when null)
 */
const getMissionsForDateRange = async (brandId = 'all', startDate = null, endDate = null) => {
  const conditions = [];
  const params = [];

  if (brandId && brandId !== 'all') {
    params.push(brandId);
    conditions.push(`brand_id = $${params.length}`);
  }

  const startParts = parseYmdParts(startDate);
  const endParts = parseYmdParts(endDate);
  if (startParts && endParts) {
    const startYm = startParts.year * 12 + startParts.month;
    const endYm = endParts.year * 12 + endParts.month;
    const minYm = Math.min(startYm, endYm);
    const maxYm = Math.max(startYm, endYm);
    params.push(minYm, maxYm);
    conditions.push(`(year * 12 + month) BETWEEN $${params.length - 1} AND $${params.length}`);
  } else if (startParts) {
    params.push(startParts.year * 12 + startParts.month);
    conditions.push(`(year * 12 + month) >= $${params.length}`);
  } else if (endParts) {
    params.push(endParts.year * 12 + endParts.month);
    conditions.push(`(year * 12 + month) <= $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await db.query(
    `SELECT * FROM tb_brand_mission ${whereClause} ORDER BY year DESC, month DESC, brand_name ASC`,
    params
  );
  return result.rows;
};

/**
 * Get all slots for a brand (or all brands) within an optional [startDate, endDate] range
 */
const getSlotsByDateRange = async (brandId = 'all', startDate = null, endDate = null) => {
  const conditions = [];
  const params = [];

  if (brandId && brandId !== 'all') {
    params.push(brandId);
    conditions.push(`m.brand_id = $${params.length}`);
  }
  if (startDate) {
    params.push(startDate);
    conditions.push(`s.planned_date >= $${params.length}`);
  }
  if (endDate) {
    params.push(endDate);
    conditions.push(`s.planned_date <= $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await db.query(
    `SELECT s.*, m.brand_id, m.brand_name, m.month, m.year,
            p.id as post_id, p.fb_post_id, p.status as post_status, p.published_time, p.scheduled_time,
            p.message as post_message, p.media_url, p.thumbnail_url, p.page_id, p.media_type
     FROM tb_brand_mission_slot s
     JOIN tb_brand_mission m ON m.id = s.mission_id
     LEFT JOIN tb_post_tracker p ON p.id = s.linked_post_id
     ${whereClause}
     ORDER BY ${SLOT_ORDER_SQL}`,
    params
  );
  return result.rows;
};

/**
 * Get all slots for a brand in a date range or month
 */
const getSlotsForBrandAndMonth = async (brandId, month, year) => {
  let queryStr = `
    SELECT s.*, m.brand_id, m.brand_name,
           p.id as post_id, p.fb_post_id, p.status as post_status, p.published_time, p.scheduled_time, p.message as post_message, p.media_url, p.thumbnail_url, p.page_id, p.media_type
    FROM tb_brand_mission_slot s
    JOIN tb_brand_mission m ON m.id = s.mission_id
    LEFT JOIN tb_post_tracker p ON p.id = s.linked_post_id
    WHERE m.month = $1 AND m.year = $2
  `;
  const params = [month, year];

  if (brandId && brandId !== 'all') {
    params.push(brandId);
    queryStr += ` AND m.brand_id = $${params.length}`;
  }

  queryStr += ` ORDER BY ${SLOT_ORDER_SQL}`;

  const result = await db.query(queryStr, params);
  return result.rows;
};

/**
 * Bulk save / replace slots for a mission
 */
const saveMissionSlots = async (missionId, slots = []) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // Remove existing slots for this mission
    await client.query('DELETE FROM tb_brand_mission_slot WHERE mission_id = $1', [missionId]);

    const insertedSlots = [];
    for (const slot of slots) {
      const contentType = slot.content_type || 'photo';
      const normalizedTimeWindow = normalizeSlotTimeWindow(slot.time_window, contentType);
      const res = await client.query(
        `INSERT INTO tb_brand_mission_slot 
           (mission_id, planned_date, content_type, time_window, notes, linked_post_id, slot_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          missionId,
          slot.planned_date,
          contentType,
          normalizedTimeWindow,
          slot.notes || null,
          slot.linked_post_id || null,
          slot.slot_status || 'planned'
        ]
      );
      insertedSlots.push(res.rows[0]);
    }

    // Auto-update master mission target counts based on slots
    const posterCount = slots.filter(s => s.content_type === 'photo').length;
    const liveCount = slots.filter(s => s.content_type === 'live').length;
    const videoCount = slots.filter(s => s.content_type === 'video').length;

    await client.query(
      `UPDATE tb_brand_mission
       SET target_posters = $1,
           target_live_streams = $2,
           target_videos = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [posterCount, liveCount, videoCount, missionId]
    );

    await client.query('COMMIT');
    return insertedSlots;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Get slot by ID with mission info
 */
const getSlotById = async (slotId) => {
  const result = await db.query(
    `SELECT s.*, m.brand_id, m.brand_name, m.month, m.year 
     FROM tb_brand_mission_slot s
     JOIN tb_brand_mission m ON m.id = s.mission_id
     WHERE s.id = $1`,
    [slotId]
  );
  return result.rows[0] || null;
};

/**
 * Recalculate master mission target counts based on current slots
 */
const recalculateMissionTargets = async (missionId) => {
  await db.query(
    `UPDATE tb_brand_mission m
     SET target_posters = (SELECT COUNT(*) FROM tb_brand_mission_slot WHERE mission_id = m.id AND content_type = 'photo'),
         target_live_streams = (SELECT COUNT(*) FROM tb_brand_mission_slot WHERE mission_id = m.id AND content_type = 'live'),
         target_videos = (SELECT COUNT(*) FROM tb_brand_mission_slot WHERE mission_id = m.id AND content_type = 'video'),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1`,
    [missionId]
  );

  // If all slots are deleted and targets are 0, remove the empty mission shell
  await db.query(
    `DELETE FROM tb_brand_mission
     WHERE id = $1
       AND target_posters = 0 AND target_live_streams = 0 AND target_videos = 0
       AND NOT EXISTS (SELECT 1 FROM tb_brand_mission_slot WHERE mission_id = $1)`,
    [missionId]
  );
};

/**
 * Update single slot fields (date, type, notes, etc.)
 */
const updateSlot = async (slotId, data) => {
  const fields = [];
  const values = [];
  let idx = 1;

  if (data.planned_date !== undefined) {
    fields.push(`planned_date = $${idx++}`);
    values.push(data.planned_date);
  }
  if (data.content_type !== undefined) {
    fields.push(`content_type = $${idx++}`);
    values.push(data.content_type);
  }
  if (data.time_window !== undefined) {
    fields.push(`time_window = $${idx++}`);
    values.push(data.time_window);
  }
  if (data.notes !== undefined) {
    fields.push(`notes = $${idx++}`);
    values.push(data.notes);
  }
  if (data.slot_status !== undefined) {
    fields.push(`slot_status = $${idx++}`);
    values.push(data.slot_status);
  }
  if (data.missed_reason !== undefined) {
    fields.push(`missed_reason = $${idx++}`);
    values.push(data.missed_reason || null);
  }
  if (data.resolution_notes !== undefined) {
    fields.push(`resolution_notes = $${idx++}`);
    values.push(data.resolution_notes || null);
  }
  if (data.is_compensated !== undefined) {
    fields.push(`is_compensated = $${idx++}`);
    values.push(data.is_compensated);
  }
  if (data.compensated_at !== undefined) {
    fields.push(`compensated_at = $${idx++}`);
    values.push(data.compensated_at);
  }

  if (fields.length === 0) return getSlotById(slotId);

  fields.push(`updated_at = CURRENT_TIMESTAMP`);
  values.push(slotId);
  const queryStr = `UPDATE tb_brand_mission_slot SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`;
  const result = await db.query(queryStr, values);
  return result.rows[0] || null;
};

/**
 * Batch update dates/time windows for multiple slots inside a single DB transaction.
 */
const reorderSlotsBatch = async (updates = []) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const updatedRows = [];

    for (const item of updates) {
      const fields = [];
      const values = [];
      let idx = 1;

      if (item.planned_date !== undefined) {
        fields.push(`planned_date = $${idx++}`);
        values.push(item.planned_date);
      }
      if (item.time_window !== undefined) {
        fields.push(`time_window = $${idx++}`);
        values.push(item.time_window);
      }
      if (item.slot_status !== undefined) {
        fields.push(`slot_status = $${idx++}`);
        values.push(item.slot_status);
      }
      if (item.missed_reason !== undefined) {
        fields.push(`missed_reason = $${idx++}`);
        values.push(item.missed_reason);
      }
      if (item.resolution_notes !== undefined) {
        fields.push(`resolution_notes = $${idx++}`);
        values.push(item.resolution_notes);
      }

      if (fields.length > 0) {
        fields.push('updated_at = CURRENT_TIMESTAMP');
        values.push(item.id);
        const res = await client.query(
          `UPDATE tb_brand_mission_slot SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
          values
        );
        if (res.rows[0]) {
          updatedRows.push(res.rows[0]);
        }
      }
    }

    await client.query('COMMIT');
    return updatedRows;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Create a single deliverable slot
 */
const createSlot = async (missionId, { planned_date, content_type = 'photo', time_window = null, notes = null }) => {
  const normalizedTimeWindow = normalizeSlotTimeWindow(time_window, content_type);
  const result = await db.query(
    `INSERT INTO tb_brand_mission_slot (mission_id, planned_date, content_type, time_window, notes, slot_status)
     VALUES ($1, $2, $3, $4, $5, 'planned')
     RETURNING *`,
    [missionId, planned_date, content_type, normalizedTimeWindow, notes]
  );
  await recalculateMissionTargets(missionId);
  return result.rows[0];
};

/**
 * Delete a single deliverable slot
 */
const deleteSlot = async (slotId) => {
  const slot = await getSlotById(slotId);
  if (!slot) return null;
  await db.query(`DELETE FROM tb_brand_mission_slot WHERE id = $1`, [slotId]);
  await recalculateMissionTargets(slot.mission_id);
  return slot;
};

const CAMBODIA_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Helper to compute [startOfMonth, startOfNextMonth] UTC ISO range strings aligned to Asia/Phnom_Penh (UTC+7)
 */
const getMonthDateRange = (month, year) => {
  const m = parseInt(month, 10);
  const y = parseInt(year, 10);
  const startUtcMs = Date.UTC(y, m - 1, 1, 0, 0, 0) - CAMBODIA_OFFSET_MS;
  const endUtcMs = Date.UTC(y, m, 1, 0, 0, 0) - CAMBODIA_OFFSET_MS;
  return {
    startStr: new Date(startUtcMs).toISOString(),
    endStr: new Date(endUtcMs).toISOString(),
  };
};

/**
 * Helper to compute [startDate, endDate] UTC ISO range strings aligned to Asia/Phnom_Penh (UTC+7)
 */
const getDateRangeIsoBounds = (startDateStr, endDateStr) => {
  const s = parseYmdParts(startDateStr);
  const e = parseYmdParts(endDateStr || startDateStr);
  const startStr = s
    ? new Date(Date.UTC(s.year, s.month - 1, s.day, 0, 0, 0) - CAMBODIA_OFFSET_MS).toISOString()
    : null;
  const endStr = e
    ? new Date(Date.UTC(e.year, e.month - 1, e.day + 1, 0, 0, 0) - CAMBODIA_OFFSET_MS).toISOString()
    : null;
  return { startStr, endStr };
};

/**
 * Get published/scheduled posts for brand in an optional [startDate, endDate] range (or all time when null)
 */
const getBrandPostsForDateRange = async (brandId = 'all', startDate = null, endDate = null) => {
  const conditions = [];
  const params = [];

  if (startDate || endDate) {
    const { startStr, endStr } = getDateRangeIsoBounds(startDate, endDate);
    if (startStr && endStr) {
      params.push(startStr, endStr);
      conditions.push(`(
        (published_time IS NOT NULL AND published_time >= $1 AND published_time < $2)
        OR
        (scheduled_time IS NOT NULL AND scheduled_time >= $1 AND scheduled_time < $2)
      )`);
    } else if (startStr) {
      params.push(startStr);
      conditions.push(`(
        (published_time IS NOT NULL AND published_time >= $1)
        OR
        (scheduled_time IS NOT NULL AND scheduled_time >= $1)
      )`);
    } else if (endStr) {
      params.push(endStr);
      conditions.push(`(
        (published_time IS NOT NULL AND published_time < $1)
        OR
        (scheduled_time IS NOT NULL AND scheduled_time < $1)
      )`);
    }
  } else {
    conditions.push(`(published_time IS NOT NULL OR scheduled_time IS NOT NULL)`);
  }

  if (brandId && brandId !== 'all') {
    params.push(brandId);
    conditions.push(`brand_id = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await db.query(
    `SELECT id, brand_id, product_id, status, media_type, published_time, scheduled_time, message, media_url, thumbnail_url, fb_post_id, page_id
     FROM tb_post_tracker
     ${whereClause}`,
    params
  );
  return result.rows;
};

/**
 * Get published/scheduled posts for brand in given month/year using high-speed B-Tree index
 */
const getBrandPostsForMonth = async (brandId, month, year) => {
  const { startStr, endStr } = getMonthDateRange(month, year);

  let queryStr = `
    SELECT id, brand_id, product_id, status, media_type, published_time, scheduled_time, message, media_url, thumbnail_url, fb_post_id, page_id
    FROM tb_post_tracker
    WHERE (
      (published_time IS NOT NULL AND published_time >= $1 AND published_time < $2)
      OR
      (scheduled_time IS NOT NULL AND scheduled_time >= $1 AND scheduled_time < $2)
    )
  `;
  const params = [startStr, endStr];

  if (brandId && brandId !== 'all') {
    params.push(brandId);
    queryStr += ` AND brand_id = $${params.length}`;
  }

  const result = await db.query(queryStr, params);
  return result.rows;
};

/**
 * Find first unlinked planned slot matching post's brand, date, and content_type
 * Agency Workflow Rules:
 * - When slot is set as 'photo' -> can be fulfilled by 'photo' OR 'video' post
 * - When slot is set as 'video' -> can ONLY be fulfilled by 'video'/'reel' post
 * - When slot is set as 'live' -> can ONLY be fulfilled by 'live' post
 */
const findUnlinkedSlotForPost = async ({ brand_id, planned_date, content_type }) => {
  const t = (content_type || '').toLowerCase();
  const isLive = t === 'live';
  const isVideo = t === 'video' || t === 'reel';

  let queryStr = '';
  const params = [brand_id, planned_date];

  if (isLive) {
    // Live post matches only live slot
    queryStr = `
      SELECT s.*, m.brand_id, m.brand_name
      FROM tb_brand_mission_slot s
      JOIN tb_brand_mission m ON m.id = s.mission_id
      WHERE m.brand_id = $1
        AND s.planned_date = $2
        AND s.content_type = 'live'
        AND s.linked_post_id IS NULL
      ORDER BY s.id ASC
      LIMIT 1
    `;
  } else if (isVideo) {
    // Video post matches video slot first; if no video slot exists, it can fulfill a photo slot
    queryStr = `
      SELECT s.*, m.brand_id, m.brand_name
      FROM tb_brand_mission_slot s
      JOIN tb_brand_mission m ON m.id = s.mission_id
      WHERE m.brand_id = $1
        AND s.planned_date = $2
        AND s.linked_post_id IS NULL
        AND (s.content_type = 'video' OR s.content_type = 'photo')
      ORDER BY CASE WHEN s.content_type = 'video' THEN 0 ELSE 1 END, s.id ASC
      LIMIT 1
    `;
  } else {
    // Photo post can ONLY match photo slot (cannot fulfill video or live slots)
    queryStr = `
      SELECT s.*, m.brand_id, m.brand_name
      FROM tb_brand_mission_slot s
      JOIN tb_brand_mission m ON m.id = s.mission_id
      WHERE m.brand_id = $1
        AND s.planned_date = $2
        AND s.content_type = 'photo'
        AND s.linked_post_id IS NULL
      ORDER BY s.id ASC
      LIMIT 1
    `;
  }

  const result = await db.query(queryStr, params);
  return result.rows[0] || null;
};

/**
 * Persistently link a slot to a post with updated status and optional compensation flag
 */
const linkSlotToPost = async (slotId, postId, status = 'completed', isCompensated = false) => {
  const result = await db.query(
    `UPDATE tb_brand_mission_slot
     SET linked_post_id = $1,
         slot_status = $2,
         is_compensated = $3,
         compensated_at = CASE WHEN $3 = TRUE THEN CURRENT_TIMESTAMP ELSE compensated_at END,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [postId, status, isCompensated === true, slotId]
  );
  return result.rows[0] || null;
};

/**
 * Unlink any slots currently linked to a specific post ID (e.g. on post delete or reschedule)
 */
const unlinkSlotByPostId = async (postId) => {
  const result = await db.query(
    `UPDATE tb_brand_mission_slot
     SET linked_post_id = NULL,
         slot_status = CASE WHEN planned_date < CURRENT_DATE THEN 'missed' ELSE 'planned' END,
         is_compensated = FALSE,
         compensated_at = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE linked_post_id = $1
     RETURNING *`,
    [postId]
  );
  return result.rows;
};

/**
 * Unlink a specific slot by slot ID (clearing post link and restoring missed/planned status)
 */
const unlinkSlotBySlotId = async (slotId, status = null) => {
  const result = await db.query(
    `UPDATE tb_brand_mission_slot
     SET linked_post_id = NULL,
         slot_status = COALESCE($2, CASE WHEN planned_date < CURRENT_DATE THEN 'missed' ELSE 'planned' END),
         is_compensated = FALSE,
         compensated_at = NULL,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    [slotId, status]
  );
  return result.rows[0] || null;
};

/**
 * Get unresolved missed slots for a brand up to a given date (for backfill/compensation auto-suggestions)
 */
const getUnresolvedMissedSlotsForBrand = async (brandId, beforeDateStr) => {
  const result = await db.query(
    `SELECT s.*, m.brand_name
     FROM tb_brand_mission_slot s
     JOIN tb_brand_mission m ON m.id = s.mission_id
     WHERE m.brand_id = $1
       AND s.planned_date < $2
       AND s.linked_post_id IS NULL
       AND s.is_compensated = FALSE
       AND (s.slot_status IS NULL OR s.slot_status != 'waived')
     ORDER BY s.planned_date DESC, s.id ASC`,
    [brandId, beforeDateStr]
  );
  return result.rows;
};

/**
 * Get all unlinked, uncompensated slots for a brand
 */
const getUnlinkedSlotsForBrand = async (brandId) => {
  const result = await db.query(
    `SELECT s.*, m.brand_id, m.brand_name
     FROM tb_brand_mission_slot s
     JOIN tb_brand_mission m ON m.id = s.mission_id
     WHERE m.brand_id = $1
       AND s.linked_post_id IS NULL
       AND s.is_compensated = FALSE
       AND (s.slot_status IS NULL OR s.slot_status != 'waived')
     ORDER BY s.planned_date ASC, s.id ASC`,
    [brandId]
  );
  return result.rows;
};

/**
 * Get all slot links for a brand to identify claimed posts
 */
const getLinkedSlotsForBrand = async (brandId) => {
  const result = await db.query(
    `SELECT s.id, s.linked_post_id, s.is_compensated, s.slot_status, s.planned_date
     FROM tb_brand_mission_slot s
     JOIN tb_brand_mission m ON m.id = s.mission_id
     WHERE m.brand_id = $1
       AND s.linked_post_id IS NOT NULL`,
    [brandId]
  );
  return result.rows;
};

/**
 * Get slot linked to a specific post ID
 */
const getSlotByLinkedPostId = async (postId) => {
  const result = await db.query(
    `SELECT * FROM tb_brand_mission_slot WHERE linked_post_id = $1 LIMIT 1`,
    [postId]
  );
  return result.rows[0] || null;
};

/**
 * Fetch all slots for all missions in a month with 1 batch query (Eliminating N+1 in audit)
 */
const getAllSlotsWithMissionsForMonth = async (month, year) => {
  const result = await db.query(
    `SELECT s.*, 
            m.brand_id, m.brand_name,
            p.id as post_id, p.fb_post_id, p.status as post_status, p.published_time, p.scheduled_time, 
            p.message as post_message, p.media_url, p.thumbnail_url, p.page_id, p.media_type
     FROM tb_brand_mission_slot s
     JOIN tb_brand_mission m ON m.id = s.mission_id
     LEFT JOIN tb_post_tracker p ON p.id = s.linked_post_id
     WHERE m.month = $1 AND m.year = $2
     ORDER BY ${SLOT_ORDER_SQL}`,
    [parseInt(month, 10), parseInt(year, 10)]
  );
  return result.rows;
};

/**
 * Get distinct brands that have missions / campaigns with clients
 * Strictly requires active deliverables: planned slots > 0 or target content > 0.
 * If month and year are provided and have missions, returns brands for that month.
 * Otherwise falls back to all distinct brands with any mission.
 */
const getContractedBrands = async (month = null, year = null) => {
  if (month && year) {
    const monthRes = await db.query(
      `SELECT DISTINCT m.brand_id, m.brand_name 
       FROM tb_brand_mission m
       WHERE m.month = $1 AND m.year = $2
         AND (
           (m.target_posters + m.target_live_streams + m.target_videos) > 0
           OR EXISTS (SELECT 1 FROM tb_brand_mission_slot s WHERE s.mission_id = m.id)
         )
       ORDER BY m.brand_name ASC`,
      [parseInt(month, 10), parseInt(year, 10)]
    );
    if (monthRes.rows.length > 0) {
      return monthRes.rows;
    }
  }

  const allRes = await db.query(
    `SELECT DISTINCT m.brand_id, m.brand_name 
     FROM tb_brand_mission m
     WHERE (
       (m.target_posters + m.target_live_streams + m.target_videos) > 0
       OR EXISTS (SELECT 1 FROM tb_brand_mission_slot s WHERE s.mission_id = m.id)
     )
     ORDER BY m.brand_name ASC`
  );
  return allRes.rows;
};

const deleteMission = async (missionId) => {
  await db.query(`DELETE FROM tb_brand_mission_slot WHERE mission_id = $1`, [missionId]);
  await db.query(`DELETE FROM tb_brand_mission WHERE id = $1`, [missionId]);
};

module.exports = {
  getMission,
  getAllMissionsForMonth,
  getMissionsForDateRange,
  getContractedBrands,
  deleteMission,
  upsertMission,
  getSlotsByMissionId,
  getSlotsForBrandAndMonth,
  getSlotsByDateRange,
  saveMissionSlots,
  getBrandPostsForMonth,
  getBrandPostsForDateRange,
  getSlotById,
  updateSlot,
  reorderSlotsBatch,
  createSlot,
  deleteSlot,
  recalculateMissionTargets,
  getMonthDateRange,
  findUnlinkedSlotForPost,
  linkSlotToPost,
  unlinkSlotByPostId,
  unlinkSlotBySlotId,
  getSlotByLinkedPostId,
  getAllSlotsWithMissionsForMonth,
  getUnresolvedMissedSlotsForBrand,
  getUnlinkedSlotsForBrand,
  getLinkedSlotsForBrand,
};

