const express = require('express');
const {
  getCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourse,
} = require('../controllers/courseController');
const { protect, adminOnly } = require('../middleware/auth');
const { courseValidation, paramValidation } = require('../middleware/validators');

const router = express.Router();

router.get('/', protect, courseValidation.query, getCourses);
router.get('/:id', protect, paramValidation.mongoId, getCourse);

router.post('/', protect, adminOnly, courseValidation.create, createCourse);
router.put('/:id', protect, adminOnly, paramValidation.mongoId, courseValidation.update, updateCourse);
router.delete('/:id', protect, adminOnly, paramValidation.mongoId, deleteCourse);

module.exports = router;
