const GameType = require('../models/GameType');
const DailyOpen = require('../models/DailyOpen');

function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

async function trackGameOpen(identifier, name) {
  if (!identifier) return;

  const today = getTodayDate();

  try {
    await GameType.findOneAndUpdate(
      { identifier },
      {
        $inc: { opens: 1 },
        $setOnInsert: {
          name: name || identifier,
          coverImage: '',
          identifier,
          isActive: true,
        },
      },
      { upsert: true },
    );
  } catch (err) {
    console.error(`[STATS] Failed to update GameType for ${identifier}:`, err.message);
  }

  try {
    await DailyOpen.findOneAndUpdate(
      { identifier, date: today },
      { $inc: { count: 1 } },
      { upsert: true },
    );
  } catch (err) {
    console.error(`[STATS] Failed to update DailyOpen for ${identifier}:`, err.message);
  }
}

module.exports = { trackGameOpen };
