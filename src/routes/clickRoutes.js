const express = require('express');
const {
  createPayment,
  prepare,
  complete,
  getPaymentStatus,
  getPlans,
  getAdminPlans,
  getAdminPayments,
  getAdminPaymentStats,
} = require('../controllers/clickController');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();

// Public routes
router.get('/plans', getPlans);

// Click callback endpoints (NO auth - called by Click server)
router.post('/click/prepare', prepare);
router.post('/click/complete', complete);

// Protected routes (require authentication)
router.post('/click/create', protect, createPayment);
router.get('/click/:id', protect, getPaymentStatus);

// Admin-only routes
router.get('/admin/stats', protect, adminOnly, getAdminPaymentStats);
router.get('/admin/plans', protect, adminOnly, getAdminPlans);
router.get('/admin/all', protect, adminOnly, getAdminPayments);

module.exports = router;
