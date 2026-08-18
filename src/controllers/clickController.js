const mongoose = require('mongoose');
const ClickPayment = require('../models/ClickPayment');
const PremiumPlan = require('../models/PremiumPlan');
const User = require('../models/User');
const { verifyPrepareSignature, verifyCompleteSignature, generatePaymentUrl } = require('../services/clickService');

// Click Shop API error codes (official documentation)
const CLICK_ERRORS = {
  SUCCESS: 0,
  SIGN_CHECK_FAILED: -1,
  INCORRECT_AMOUNT: -2,
  ACTION_NOT_FOUND: -3,
  ALREADY_PAID: -4,
  ORDER_NOT_FOUND: -5,
  TRANSACTION_NOT_FOUND: -6,
  BAD_REQUEST: -7,
  ERROR_IN_REQUEST_FROM_CLICK: -8,
  TRANSACTION_CANCELLED: -9,
};

/**
 * @desc    Create a Click payment (generate payment URL)
 * @route   POST /api/payments/click/create
 * @access  Private
 */
exports.createPayment = async (req, res) => {
  try {
    const { plan_id } = req.body;

    if (!plan_id) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'plan_id is required',
        },
      });
    }

    // Load plan from database (NEVER trust client-sent amount)
    const plan = await PremiumPlan.findOne({ _id: plan_id, isActive: true });

    if (!plan) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Premium plan not found or inactive',
        },
      });
    }

    // Generate unique merchant_trans_id (our order ID)
    const merchantTransId = `premium_${req.user._id}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    // Create local payment record
    const payment = await ClickPayment.create({
      userId: req.user._id,
      planId: plan._id,
      amount: plan.priceUzs,
      status: 'pending',
      merchantTransId,
    });

    // Generate Click payment URL
    const paymentUrl = generatePaymentUrl({
      merchantTransId: payment.merchantTransId,
      amountUzs: plan.priceUzs,
    });

    res.status(201).json({
      success: true,
      data: {
        payment_id: payment._id,
        merchant_trans_id: merchantTransId,
        amount: plan.priceUzs,
        plan: {
          id: plan._id,
          name: plan.name,
          duration_months: plan.durationMonths,
          price_uzs: plan.priceUzs,
        },
        payment_url: paymentUrl,
      },
    });
  } catch (error) {
    if (error.name === 'CastError' || error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid plan ID format',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error creating payment',
        details: error.message,
      },
    });
  }
};

/**
 * @desc    Click Prepare callback (Action=0)
 * @route   POST /api/payments/click/prepare
 * @access  Public (called by Click server)
 */
exports.prepare = async (req, res) => {
  try {
    const {
      click_trans_id,
      service_id,
      click_paydoc_id,
      merchant_trans_id,
      amount,
      action,
      error,
      error_note,
      sign_time,
      sign_string,
    } = req.body;

    // Validate required fields
    if (!click_trans_id || !service_id || !click_paydoc_id || !merchant_trans_id || amount === undefined || action === undefined || !sign_time || !sign_string) {
      return res.json({
        click_trans_id: click_trans_id || 0,
        merchant_trans_id: merchant_trans_id || '',
        error: CLICK_ERRORS.ERROR_IN_REQUEST_FROM_CLICK,
        error_note: 'Missing required fields',
      });
    }

    // Validate action must be 0 for prepare
    if (action !== 0) {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        error: CLICK_ERRORS.ACTION_NOT_FOUND,
        error_note: 'Action not found',
      });
    }

    // Verify signature
    if (!verifyPrepareSignature(req.body)) {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        error: CLICK_ERRORS.SIGN_CHECK_FAILED,
        error_note: 'SIGN CHECK FAILED!',
      });
    }

    // Find our payment order
    const payment = await ClickPayment.findOne({ merchantTransId: merchant_trans_id });

    if (!payment) {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        error: CLICK_ERRORS.ORDER_NOT_FOUND,
        error_note: 'Order does not exist',
      });
    }

    // Verify amount matches our database (NEVER trust client amount)
    if (Math.abs(payment.amount - amount) > 0.01) {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        error: CLICK_ERRORS.INCORRECT_AMOUNT,
        error_note: 'Incorrect parameter amount',
      });
    }

    // Check if already paid (idempotency)
    if (payment.status === 'paid') {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        error: CLICK_ERRORS.ALREADY_PAID,
        error_note: 'Already paid',
      });
    }

    // Update payment with Click transaction details
    payment.clickTransId = click_trans_id;
    payment.clickPaydocId = click_paydoc_id;
    payment.merchantPrepareId = click_trans_id;
    payment.status = 'processing';
    await payment.save();

    // Success response
    res.json({
      click_trans_id,
      merchant_trans_id,
      merchant_prepare_id: click_trans_id,
      error: CLICK_ERRORS.SUCCESS,
      error_note: 'Success',
    });
  } catch (error) {
    console.error('Click prepare error:', error);
    res.json({
      click_trans_id: req.body.click_trans_id || 0,
      merchant_trans_id: req.body.merchant_trans_id || '',
      error: CLICK_ERRORS.BAD_REQUEST,
      error_note: 'Internal server error',
    });
  }
};

/**
 * @desc    Click Complete callback (Action=1)
 * @route   POST /api/payments/click/complete
 * @access  Public (called by Click server)
 */
exports.complete = async (req, res) => {
  try {
    const {
      click_trans_id,
      service_id,
      click_paydoc_id,
      merchant_trans_id,
      merchant_prepare_id,
      amount,
      action,
      error,
      error_note,
      sign_time,
      sign_string,
    } = req.body;

    // Validate required fields
    if (!click_trans_id || !service_id || !click_paydoc_id || !merchant_trans_id || !merchant_prepare_id || amount === undefined || action === undefined || !sign_time || !sign_string) {
      return res.json({
        click_trans_id: click_trans_id || 0,
        merchant_trans_id: merchant_trans_id || '',
        merchant_prepare_id: merchant_prepare_id || 0,
        error: CLICK_ERRORS.ERROR_IN_REQUEST_FROM_CLICK,
        error_note: 'Missing required fields',
      });
    }

    // Validate action must be 1 for complete
    if (action !== 1) {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        merchant_prepare_id,
        error: CLICK_ERRORS.ACTION_NOT_FOUND,
        error_note: 'Action not found',
      });
    }

    // Verify signature
    if (!verifyCompleteSignature(req.body)) {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        merchant_prepare_id,
        error: CLICK_ERRORS.SIGN_CHECK_FAILED,
        error_note: 'SIGN CHECK FAILED!',
      });
    }

    // Find our payment order
    const payment = await ClickPayment.findOne({ merchantTransId: merchant_trans_id });

    if (!payment) {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        merchant_prepare_id,
        error: CLICK_ERRORS.ORDER_NOT_FOUND,
        error_note: 'Order does not exist',
      });
    }

    // Verify amount matches our database (NEVER trust client amount)
    if (Math.abs(payment.amount - amount) > 0.01) {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        merchant_prepare_id,
        error: CLICK_ERRORS.INCORRECT_AMOUNT,
        error_note: 'Incorrect parameter amount',
      });
    }

    // Check if already paid (idempotency)
    if (payment.status === 'paid') {
      return res.json({
        click_trans_id,
        merchant_trans_id,
        merchant_prepare_id,
        merchant_confirm_id: payment.merchantConfirmId,
        error: CLICK_ERRORS.SUCCESS,
        error_note: 'Success',
      });
    }

    // Handle Click cancellation (error < 0 means cancelled)
    if (error !== null && error !== undefined && Number(error) < 0) {
      payment.status = 'cancelled';
      payment.merchantConfirmId = click_trans_id;
      await payment.save();

      return res.json({
        click_trans_id,
        merchant_trans_id,
        merchant_prepare_id,
        error: CLICK_ERRORS.TRANSACTION_CANCELLED,
        error_note: 'Transaction cancelled',
      });
    }

    // Payment successful — atomically transition processing → paid inside a transaction.
    // If two concurrent requests race, MongoDB write-conflict causes one to abort;
    // the retry loop handles this transparently.
    const MAX_TRANSACTION_RETRIES = 3;
    let updatedPayment = null;

    for (let attempt = 0; attempt < MAX_TRANSACTION_RETRIES; attempt++) {
      let session = null;
      try {
        session = await mongoose.startSession();
        await session.startTransaction();

        // Atomically transition processing → paid (inside transaction)
        const paymentUpdate = await ClickPayment.findOneAndUpdate(
          {
            merchantTransId: merchant_trans_id,
            status: 'processing',
          },
          {
            $set: {
              status: 'paid',
              clickTransId: click_trans_id,
              clickPaydocId: click_paydoc_id,
              merchantConfirmId: click_trans_id,
            },
          },
          { new: true, session }
        );

        if (!paymentUpdate) {
          // Payment was already transitioned by another concurrent request
          await session.abortTransaction();
          const existingPayment = await ClickPayment.findOne({ merchantTransId: merchant_trans_id });
          return res.json({
            click_trans_id,
            merchant_trans_id,
            merchant_prepare_id,
            merchant_confirm_id: existingPayment ? existingPayment.merchantConfirmId : click_trans_id,
            error: CLICK_ERRORS.ALREADY_PAID,
            error_note: 'Already paid',
          });
        }

        // Load PremiumPlan to calculate expiration at completion time
        const plan = await PremiumPlan.findById(paymentUpdate.planId).session(session);
        if (!plan) {
          await session.abortTransaction();
          console.error(`Click complete: PremiumPlan ${paymentUpdate.planId} not found for payment ${paymentUpdate._id}`);
          return res.json({
            click_trans_id,
            merchant_trans_id,
            merchant_prepare_id,
            merchant_confirm_id: click_trans_id,
            error: CLICK_ERRORS.BAD_REQUEST,
            error_note: 'Plan not found',
          });
        }

        const durationMonths = plan.durationMonths;

        // Activate premium for the user — compute expiration at completion time
        const user = await User.findById(paymentUpdate.userId).session(session);

        if (user) {
          const now = new Date();

          if (user.premiumExpiresAt && user.premiumExpiresAt > now) {
            // Already active — extend from current expiration
            user.premiumExpiresAt = new Date(user.premiumExpiresAt);
            user.premiumExpiresAt.setMonth(user.premiumExpiresAt.getMonth() + durationMonths);
          } else {
            // New or expired — start from now
            user.premiumExpiresAt = new Date(now);
            user.premiumExpiresAt.setMonth(user.premiumExpiresAt.getMonth() + durationMonths);
          }

          user.isPremium = true;
          await user.save({ session });
        }

        await session.commitTransaction();
        updatedPayment = paymentUpdate;
        break; // Success — exit retry loop
      } catch (txnError) {
        if (session) {
          await session.abortTransaction().catch(() => {});
        }

        // TransientTransactionError = write conflict → safe to retry
        if (
          txnError.errorLabels &&
          txnError.errorLabels.includes('TransientTransactionError') &&
          attempt < MAX_TRANSACTION_RETRIES - 1
        ) {
          continue; // Retry the transaction
        }

        // Non-retryable error or retries exhausted
        console.error('Click complete: transaction failed', txnError);
        return res.json({
          click_trans_id,
          merchant_trans_id,
          merchant_prepare_id,
          merchant_confirm_id: click_trans_id,
          error: CLICK_ERRORS.BAD_REQUEST,
          error_note: 'Premium activation failed',
        });
      } finally {
        if (session) {
          await session.endSession();
        }
      }
    }

    if (!updatedPayment) {
      // All retries exhausted (should not happen — each retry either succeeds or returns early)
      console.error('Click complete: all transaction retries exhausted');
      return res.json({
        click_trans_id,
        merchant_trans_id,
        merchant_prepare_id,
        merchant_confirm_id: click_trans_id,
        error: CLICK_ERRORS.BAD_REQUEST,
        error_note: 'Premium activation failed after retries',
      });
    }

    res.json({
      click_trans_id,
      merchant_trans_id,
      merchant_prepare_id,
      merchant_confirm_id: click_trans_id,
      error: CLICK_ERRORS.SUCCESS,
      error_note: 'Success',
    });
  } catch (error) {
    console.error('Click complete error:', error);
    res.json({
      click_trans_id: req.body.click_trans_id || 0,
      merchant_trans_id: req.body.merchant_trans_id || '',
      merchant_prepare_id: req.body.merchant_prepare_id || 0,
      error: CLICK_ERRORS.BAD_REQUEST,
      error_note: 'Internal server error',
    });
  }
};

/**
 * @desc    Get payment status
 * @route   GET /api/payments/click/:id
 * @access  Private
 */
exports.getPaymentStatus = async (req, res) => {
  try {
    const payment = await ClickPayment.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).populate('planId', 'name durationMonths priceUzs');

    if (!payment) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Payment not found',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: {
        id: payment._id,
        status: payment.status,
        amount: payment.amount,
        plan: payment.planId,
        click_trans_id: payment.clickTransId,
        created_at: payment.createdAt,
        updated_at: payment.updatedAt,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching payment status',
        details: error.message,
      },
    });
  }
};

/**
 * @desc    Get all premium plans
 * @route   GET /api/payments/click/plans
 * @access  Public
 */
exports.getPlans = async (req, res) => {
  try {
    const plans = await PremiumPlan.find({ isActive: true }).sort({ priceUzs: 1 });

    res.status(200).json({
      success: true,
      data: plans.map((plan) => ({
        id: plan._id,
        name: plan.name,
        duration_months: plan.durationMonths,
        price_uzs: plan.priceUzs,
      })),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching plans',
        details: error.message,
      },
    });
  }
};

/**
 * @desc    Admin: Get all plans (including inactive)
 * @route   GET /api/payments/admin/plans
 * @access  Admin
 */
exports.getAdminPlans = async (req, res) => {
  try {
    const plans = await PremiumPlan.find().sort({ priceUzs: 1 });

    res.status(200).json({
      success: true,
      data: plans.map((plan) => ({
        id: plan._id,
        name: plan.name,
        duration_months: plan.durationMonths,
        price_uzs: plan.priceUzs,
        is_active: plan.isActive,
        created_at: plan.createdAt,
        updated_at: plan.updatedAt,
      })),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching plans',
        details: error.message,
      },
    });
  }
};

/**
 * @desc    Admin: Get all payments with filtering and pagination
 * @route   GET /api/payments/admin/all
 * @access  Admin
 */
exports.getAdminPayments = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      plan_id,
      search,
      sort = '-createdAt',
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const query = {};

    if (status) {
      query.status = status;
    }

    if (plan_id) {
      query.planId = plan_id;
    }

    if (search) {
      const users = await User.find({
        $or: [
          { name: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
        ],
      }).select('_id');
      const userIds = users.map((u) => u._id);

      query.$or = [
        { userId: { $in: userIds } },
        { merchantTransId: { $regex: search, $options: 'i' } },
        { clickTransId: isNaN(Number(search)) ? -1 : Number(search) },
      ];
    }

    const [payments, total] = await Promise.all([
      ClickPayment.find(query)
        .populate('userId', 'name email isPremium premiumExpiresAt')
        .populate('planId', 'name durationMonths priceUzs')
        .sort(sort)
        .skip(skip)
        .limit(limitNum),
      ClickPayment.countDocuments(query),
    ]);

    res.status(200).json({
      success: true,
      data: {
        payments: payments.map((p) => ({
          id: p._id,
          user: p.userId
            ? {
                id: p.userId._id,
                name: p.userId.name,
                email: p.userId.email,
                isPremium: p.userId.isPremium,
                premiumExpiresAt: p.userId.premiumExpiresAt,
              }
            : null,
          plan: p.planId
            ? {
                id: p.planId._id,
                name: p.planId.name,
                duration_months: p.planId.durationMonths,
                price_uzs: p.planId.priceUzs,
              }
            : null,
          amount: p.amount,
          status: p.status,
          merchant_trans_id: p.merchantTransId,
          click_trans_id: p.clickTransId,
          click_paydoc_id: p.clickPaydocId,
          merchant_prepare_id: p.merchantPrepareId,
          merchant_confirm_id: p.merchantConfirmId,
          premium_expires_at: p.premiumExpiresAt,
          created_at: p.createdAt,
          updated_at: p.updatedAt,
        })),
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          pages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching payments',
        details: error.message,
      },
    });
  }
};

/**
 * @desc    Admin: Get payment statistics
 * @route   GET /api/payments/admin/stats
 * @access  Admin
 */
exports.getAdminPaymentStats = async (req, res) => {
  try {
    const [totalPayments, statusCounts, totalPremiumUsers, activePremiumUsers] =
      await Promise.all([
        ClickPayment.countDocuments(),
        ClickPayment.aggregate([
          { $group: { _id: '$status', count: { $sum: 1 }, totalAmount: { $sum: '$amount' } } },
        ]),
        User.countDocuments({ isPremium: true }),
        User.countDocuments({
          isPremium: true,
          premiumExpiresAt: { $gt: new Date() },
        }),
      ]);

    const now = new Date();
    const expiredPremiumUsers = await User.countDocuments({
      isPremium: true,
      premiumExpiresAt: { $lte: now },
    });

    const statusMap = {};
    statusCounts.forEach((s) => {
      statusMap[s._id] = { count: s.count, totalAmount: s.totalAmount };
    });

    const totalRevenue = statusMap.paid ? statusMap.paid.totalAmount : 0;

    res.status(200).json({
      success: true,
      data: {
        total_premium_users: totalPremiumUsers,
        active_premium_users: activePremiumUsers,
        expired_premium_users: expiredPremiumUsers,
        total_payments: totalPayments,
        successful_payments: statusMap.paid ? statusMap.paid.count : 0,
        pending_payments: statusMap.pending ? statusMap.pending.count : 0,
        processing_payments: statusMap.processing ? statusMap.processing.count : 0,
        cancelled_payments: statusMap.cancelled ? statusMap.cancelled.count : 0,
        failed_payments: statusMap.failed ? statusMap.failed.count : 0,
        total_revenue_uzs: totalRevenue,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching payment statistics',
        details: error.message,
      },
    });
  }
};
