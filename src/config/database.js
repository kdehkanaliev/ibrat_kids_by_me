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

  const legacyOrderIndex = indexes.find(
    (index) =>
      index.unique &&
      index.key?.order === 1 &&
      !index.partialFilterExpression,
  );

  if (legacyOrderIndex) {
    await Course.collection.dropIndex(legacyOrderIndex.name);
    console.log(`Dropped legacy course order index: ${legacyOrderIndex.name}`);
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
