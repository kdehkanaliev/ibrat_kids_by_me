const User = require('../models/User');

/**
 * Update a user's subscription state.
 *
 * This is the single pluggable point between RevenueCat webhook events and
 * your persistence layer. Swap the Mongoose implementation below for any
 * other ORM/query builder (Prisma, Sequelize, Knex) without touching the
 * webhook controller.
 *
 * @param {string}   userId     - The user's id (Mongo ObjectId / UUID).
 * @param {object}   updateData - Partial patch of subscription fields, e.g.
 *   { isPremium, subscriptionProductId, subscriptionExpiresAt,
 *     subscriptionStatus, cancelAtPeriodEnd }.
 * @returns {Promise<object|null>} The updated user document (or null if the
 *   user does not exist).
 */
async function updateUserSubscription(userId, updateData) {
  return User.findByIdAndUpdate(
    userId,
    { $set: updateData },
    { new: true, runValidators: true }
  ).lean();
}

module.exports = { updateUserSubscription };
