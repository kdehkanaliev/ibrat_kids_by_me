const mongoose = require('mongoose');

const migrateCourseOrderIndex = async () => {
  const Course = require('../models/Course');
  let indexes = [];

  try {
    indexes = await Course.collection.indexes();
  } catch (error) {
    if (error.code !== 26) {
      throw error;
    }
  }

  const staleOrderIndexes = indexes.filter((index) => {
    const keyNames = Object.keys(index.key || {});
    const isOrderOnlyIndex = keyNames.length === 1 && index.key.order === 1;
    return index.name === 'active_course_order_unique' || isOrderOnlyIndex;
  });

  for (const index of staleOrderIndexes) {
    await Course.collection.dropIndex(index.name);
    console.log(`Dropped stale course order index: ${index.name}`);
  }

  await Course.createIndexes();
};

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    await migrateCourseOrderIndex();
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
