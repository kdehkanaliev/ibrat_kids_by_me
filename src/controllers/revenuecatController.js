const { updateUserSubscription } = require('../services/subscription.service');

/**
 * RevenueCat webhook handler.
 *
 * For a full list of event types see:
 *   https://www.revenuecat.com/docs/webhooks
 *
 * RevenueCat will retry the webhook until it receives a 2xx, so we always
 * acknowledge processed (or unknown) events with a 200 to avoid infinite
 * retries, only returning 400/500 for genuinely malformed or failed requests.
 */

// Event types that mean "the user has an active subscription".
const ACTIVE_SUBSCRIPTION_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'NON_RENEWING_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
]);

// Build the subscription patch for an active (purchased/renewed) event.
function buildActiveUpdate(event) {
  const expirationDate = event.expiration_at_ms
    ? new Date(event.expiration_at_ms)
    : null;

  return {
    isPremium: true,
    subscriptionProductId: event.product_id || null,
    subscriptionExpiresAt: expirationDate,
    subscriptionStatus: 'ACTIVE',
    cancelAtPeriodEnd: false,
  };
}

/**
 * Main webhook handler.
 *
 * @param {object} req - Express request (body: { event, api_version }).
 * @param {object} res - Express response.
 */
async function revenuecatWebhook(req, res) {
  try {
    const { event } = req.body;

    // RevenueCat always sends the payload nested under "event".
    if (!event) {
      return res.status(400).json({
        status: 'error',
        error: 'Missing event object in request body',
      });
    }

    // Extract the fields we care about.
    const {
      app_user_id: userId,
      type,
      product_id: productId,
      expiration_at_ms: expirationAtMs,
    } = event;

    // Convert the (millisecond) expiration timestamp to a Date.
    const expiresAt = expirationAtMs ? new Date(expirationAtMs) : null;

    let updateData = null;

    if (ACTIVE_SUBSCRIPTION_EVENTS.has(type)) {
      // Purchase / renewal / un-cancellation → user is active.
      updateData = buildActiveUpdate(event);
    } else if (type === 'EXPIRATION') {
      // Subscription ended → user loses premium access.
      updateData = {
        isPremium: false,
        subscriptionProductId: null,
        subscriptionExpiresAt: expiresAt,
        subscriptionStatus: 'EXPIRED',
        cancelAtPeriodEnd: false,
      };
    } else if (type === 'CANCELLATION') {
      // Auto-renew turned off, but access continues until the period ends.
      updateData = {
        subscriptionStatus: 'CANCELED',
        cancelAtPeriodEnd: true,
      };
    } else if (type === 'BILLING_ISSUE') {
      // Payment failed / grace period. Flag the account but keep access.
      console.warn(
        `[RevenueCat] BILLING_ISSUE for user ${userId} on product ${productId}. ` +
          'Potential payment retry / grace period required.'
      );
      // Optionally flag the account for a retry queue / grace period handling.
      updateData = {
        cancelAtPeriodEnd: true,
      };
    } else {
      // Unknown or irrelevant event → acknowledge it so RevenueCat stops retrying.
      return res.status(200).json({ status: 'success' });
    }

    if (!userId) {
      return res.status(400).json({
        status: 'error',
        error: 'Missing app_user_id in event',
      });
    }

    // Persist the subscription state for this user.
    await updateUserSubscription(userId, updateData);

    return res.status(200).json({ status: 'success' });
  } catch (err) {
    console.error('[RevenueCat] Webhook processing failed:', err);
    return res.status(500).json({
      status: 'error',
      error: 'Internal server error',
    });
  }
}

module.exports = { revenuecatWebhook };
