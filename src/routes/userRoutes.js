const express = require('express');
const {
  createUser,
  loginUser,
  createGuest,
  convertGuest,
  getUser,
  updateUser,
  getMe,
  getAllUsers,
  patchUserAvatar,
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { userValidation, paramValidation } = require('../middleware/validators');

const router = express.Router();

router.post('/', userValidation.create, createUser);
router.post('/login', userValidation.login, loginUser);
router.post('/guest', createGuest);
router.post('/convert', protect, userValidation.convert, convertGuest);

router.get('/', protect, getAllUsers);
router.get('/me', protect, getMe);
router.get('/:id', protect, paramValidation.mongoId, getUser);
router.put('/:id', protect, paramValidation.mongoId, userValidation.update, updateUser);
router.patch('/:id', protect, paramValidation.mongoId, userValidation.patchAvatar, patchUserAvatar);

module.exports = router;
