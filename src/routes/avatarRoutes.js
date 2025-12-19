const express = require('express');
const {
  getAvatars,
  getAvatar,
  createAvatar,
  updateAvatar,
  deleteAvatar,
} = require('../controllers/avatarController');
const { protect, adminOnly } = require('../middleware/auth');
const { avatarValidation, paramValidation } = require('../middleware/validators');

const router = express.Router();

router.get('/', protect, getAvatars);
router.get('/:id', protect, paramValidation.mongoId, getAvatar);

router.post('/', protect, adminOnly, avatarValidation.create, createAvatar);
router.put('/:id', protect, adminOnly, paramValidation.mongoId, avatarValidation.update, updateAvatar);
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteAvatar);

module.exports = router;
