const missionsService = require('./missions.service');

const getMission = async (req, res, next) => {
  try {
    const { brand_id, month, year, startDate, endDate, range } = req.query;
    if (!brand_id) {
      return res.status(400).json({ error: 'brand_id is a required query parameter' });
    }

    if (startDate || endDate || range === 'all') {
      const mission = await missionsService.getMissionProgressByRange(parseInt(brand_id, 10), {
        startDate: startDate || null,
        endDate: endDate || null,
        range: range || null,
      });
      return res.json({ data: mission });
    }

    if (!month || !year) {
      return res.status(400).json({ error: 'month and year (or startDate/endDate/range=all) are required query parameters' });
    }

    const mission = await missionsService.getMissionWithProgress(parseInt(brand_id, 10), parseInt(month, 10), parseInt(year, 10));
    res.json({ data: mission });
  } catch (err) {
    next(err);
  }
};

const getCalendarSlots = async (req, res, next) => {
  try {
    const { brand_id, month, year, startDate, endDate, range } = req.query;

    if (startDate || endDate || range === 'all') {
      const slots = await missionsService.getCalendarSlotsByRange(brand_id || 'all', {
        startDate: startDate || null,
        endDate: endDate || null,
        range: range || null,
      });
      return res.json({ data: slots });
    }

    if (!month || !year) {
      return res.status(400).json({ error: 'month and year (or startDate/endDate/range=all) are required query parameters' });
    }

    const slots = await missionsService.getCalendarSlots(brand_id, parseInt(month, 10), parseInt(year, 10));
    res.json({ data: slots });
  } catch (err) {
    next(err);
  }
};

const saveMission = async (req, res, next) => {
  try {
    const { brand_id, brand_name, month, year, slots, notes } = req.body;
    if (!brand_id || !brand_name || !month || !year) {
      return res.status(400).json({ error: 'brand_id, brand_name, month, and year are required' });
    }

    const mission = await missionsService.saveMissionWithSlots({
      brand_id: parseInt(brand_id, 10),
      brand_name,
      month: parseInt(month, 10),
      year: parseInt(year, 10),
      slots: Array.isArray(slots) ? slots : [],
      notes,
    });

    res.status(201).json({ data: mission });
  } catch (err) {
    next(err);
  }
};

const getMonthAudit = async (req, res, next) => {
  try {
    const { month, year, startDate, endDate, range } = req.query;

    if (startDate || endDate || range === 'all') {
      const audit = await missionsService.getAuditByRange({
        startDate: startDate || null,
        endDate: endDate || null,
        range: range || null,
      });
      return res.json({ data: audit });
    }

    if (!month || !year) {
      return res.status(400).json({ error: 'month and year (or startDate/endDate/range=all) are required query parameters' });
    }

    const audit = await missionsService.getMonthAudit(parseInt(month, 10), parseInt(year, 10));
    res.json({ data: audit });
  } catch (err) {
    next(err);
  }
};

const updateSlot = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: 'Slot ID parameter is required' });
    }

    const updated = await missionsService.updateSlot(parseInt(id, 10), req.body);
    res.json({ data: updated, message: 'Slot updated successfully' });
  } catch (err) {
    next(err);
  }
};

const reorderSlots = async (req, res, next) => {
  try {
    const { updates } = req.body;
    const updated = await missionsService.reorderSlots(updates);
    res.json({ data: updated, message: 'Slots reordered successfully' });
  } catch (err) {
    next(err);
  }
};

const createSlot = async (req, res, next) => {
  try {
    const { mission_id, brand_id, brand_name, month, year, planned_date, content_type, time_window, notes } = req.body;
    if (!planned_date) {
      return res.status(400).json({ error: 'planned_date is required' });
    }

    const slot = await missionsService.createSlot({
      mission_id: mission_id ? parseInt(mission_id, 10) : undefined,
      brand_id: brand_id ? parseInt(brand_id, 10) : undefined,
      brand_name,
      month: month ? parseInt(month, 10) : undefined,
      year: year ? parseInt(year, 10) : undefined,
      planned_date,
      content_type,
      time_window,
      notes,
    });

    res.status(201).json({ data: slot, message: 'Slot created successfully' });
  } catch (err) {
    next(err);
  }
};

const deleteSlot = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: 'Slot ID parameter is required' });
    }

    const deleted = await missionsService.deleteSlot(parseInt(id, 10));
    res.json({ data: deleted, message: 'Slot deleted successfully' });
  } catch (err) {
    next(err);
  }
};

const getMissedSlots = async (req, res, next) => {
  try {
    const { brand_id } = req.query;
    if (!brand_id) {
      return res.status(400).json({ error: 'brand_id query parameter is required' });
    }
    const missed = await missionsService.getMissedSlotsForCompensation(parseInt(brand_id, 10));
    res.json({ data: missed });
  } catch (err) {
    next(err);
  }
};

const getSlotById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: 'Slot ID parameter is required' });
    }
    const slot = await missionsService.getSlotById(parseInt(id, 10));
    if (!slot) {
      return res.status(404).json({ error: 'Slot not found' });
    }
    res.json({ data: slot });
  } catch (err) {
    next(err);
  }
};

const linkPost = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { postId } = req.body;
    if (!id || !postId) {
      return res.status(400).json({ error: 'Slot ID parameter and postId body are required' });
    }
    const result = await missionsService.linkPostToSlot(parseInt(id, 10), parseInt(postId, 10));
    res.json({ data: result, message: 'Post linked to slot successfully' });
  } catch (err) {
    next(err);
  }
};

const unlinkPost = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: 'Slot ID parameter is required' });
    }
    const result = await missionsService.unlinkPostFromSlot(parseInt(id, 10));
    res.json({ data: result, message: 'Slot unlinked successfully' });
  } catch (err) {
    next(err);
  }
};

const getMissionBrands = async (req, res, next) => {
  try {
    const { month, year } = req.query;
    const m = month ? parseInt(month, 10) : null;
    const y = year ? parseInt(year, 10) : null;
    const brands = await missionsService.getMissionBrands(m, y);
    res.json({ data: brands });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getMission,
  getCalendarSlots,
  saveMission,
  getMonthAudit,
  getSlotById,
  updateSlot,
  reorderSlots,
  createSlot,
  deleteSlot,
  getMissedSlots,
  linkPost,
  unlinkPost,
  getMissionBrands,
};

