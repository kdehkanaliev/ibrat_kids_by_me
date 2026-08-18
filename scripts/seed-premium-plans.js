/**
 * Seed script for PremiumPlan collection.
 * Run with: node scripts/seed-premium-plans.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/ibrat_kids';

const plans = [
  {
    name: '1 Month',
    durationMonths: 1,
    priceUzs: 20000,
    isActive: true,
  },
  {
    name: '3 Months',
    durationMonths: 3,
    priceUzs: 50000,
    isActive: true,
  },
  {
    name: '1 Year',
    durationMonths: 12,
    priceUzs: 150000,
    isActive: true,
  },
];

async function seed() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    const PremiumPlan = mongoose.model(
      'PremiumPlan',
      new mongoose.Schema({
        name: { type: String, required: true, unique: true, trim: true },
        durationMonths: { type: Number, required: true, min: 1 },
        priceUzs: { type: Number, required: true, min: 0 },
        isActive: { type: Boolean, default: true },
      }, { timestamps: true })
    );

    for (const plan of plans) {
      const existing = await PremiumPlan.findOne({ name: plan.name });
      if (existing) {
        existing.durationMonths = plan.durationMonths;
        existing.priceUzs = plan.priceUzs;
        existing.isActive = plan.isActive;
        await existing.save();
        console.log(`Updated plan: ${plan.name} (${plan.priceUzs} UZS)`);
      } else {
        await PremiumPlan.create(plan);
        console.log(`Created plan: ${plan.name} (${plan.priceUzs} UZS)`);
      }
    }

    console.log('Premium plans seeded successfully');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding premium plans:', error);
    process.exit(1);
  }
}

seed();
