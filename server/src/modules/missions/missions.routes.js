const express = require('express');
const router = express.Router();
const missionsController = require('./missions.controller');

router.get('/', missionsController.getMission);
router.get('/brands', missionsController.getMissionBrands);
router.get('/slots', missionsController.getCalendarSlots);
router.get('/audit', missionsController.getMonthAudit);
router.get('/missed-slots', missionsController.getMissedSlots);
router.post('/', missionsController.saveMission);

// Individual slot operations for fast inline editing
router.get('/slots/:id', missionsController.getSlotById);
router.post('/slots', missionsController.createSlot);
router.patch('/slots/reorder', missionsController.reorderSlots);
router.patch('/slots/:id', missionsController.updateSlot);
router.delete('/slots/:id', missionsController.deleteSlot);
router.post('/slots/:id/link-post', missionsController.linkPost);
router.post('/slots/:id/unlink-post', missionsController.unlinkPost);

module.exports = router;

