const express = require('express');
const { revenuecatWebhook } = require('../controllers/revenuecatController');

const router = express.Router();

/**
 * Verify the RevenueCat webhook request using a Bearer token.
 * The token must match REVENUECAT_WEBHOOK_SECRET, otherwise reject
 * with 401 to prevent unauthenticated callers from mutating subscriptions.
 */
function verifyRevenueCatSecret(req, res, next) {
  const authHeader = req.headers.authorization || '';

  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : null;

  if (!token || token !== process.env.REVENUECAT_WEBHOOK_SECRET) {
    return res.status(401).json({
      status: 'error',
      error: 'Unauthorized',
    });
  }

  next();
}

/**
 * @swagger
 * /api/v1/webhooks/revenuecat:
 *   post:
 *     summary: RevenueCat webhook
 *     description: Receive and process RevenueCat subscription events
 *     tags: [Webhooks]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [event]
 *             properties:
 *               api_version: { type: string }
 *               event:
 *                 type: object
 *                 properties:
 *                   app_user_id: { type: string }
 *                   type: { type: string }
 *                   product_id: { type: string }
 *                   expiration_at_ms: { type: integer }
 *     responses:
 *       200:
 *         description: Event processed or acknowledged
 *       400:
 *         description: Missing event / app_user_id
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
router.post('/revenuecat', verifyRevenueCatSecret, revenuecatWebhook);

module.exports = router;
