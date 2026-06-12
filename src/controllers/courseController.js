const Course = require('../models/Course');
const Game = require('../models/Game');
const GameType = require('../models/GameType');
const User = require('../models/User');
const {
  processBase64Images,
  uploadBufferToS3,
  processAndUploadVideo,
} = require('../middleware/upload');
const {
  addDisplayItems,
  getDynamicGame,
} = require('./gameController');

/**
 * Helper to parse fields that can be JSON strings or arrays of IDs/objects
 */
const parseArrayField = (field) => {
  if (!field) return undefined;

  let parsed = field;
  if (typeof field === 'string') {
    try {
      parsed = JSON.parse(field);
    } catch (error) {
      // If it's not valid JSON, treat it as a single string ID (or a messy string)
      // but if it looks like the messy string in the error, we might want to log it
      console.error(`Error parsing field: ${error.message}. Value: ${field.substring(0, 100)}...`);
      return [field];
    }
  }

  if (Array.isArray(parsed)) {
    return parsed.map((item) => {
      if (item && typeof item === 'object') {
        return item.id || item._id || item;
      }
      return item;
    });
  }

  return [parsed];
};

const getItemId = (item) => {
  if (!item) return '';
  if (typeof item === 'string') return item;
  if (item._id) return item._id.toString();
  if (item.id) return item.id.toString();
  return item.toString();
};

const removeEmptyMediaFields = (data) => {
  ['thumbnail', 'title_text_image', 'background_image', 'introduction_video'].forEach(
    (field) => {
      if (data[field] === '') {
        delete data[field];
      }
    },
  );
};

const isFalseValue = (value) => value === false || value === 'false';

const hydrateCourseGames = async (course) => {
  const courseObj = typeof course.toJSON === 'function' ? course.toJSON() : { ...course };
  const gameIds = (courseObj.games || []).map(getItemId).filter(Boolean);
  const dynamicGameIds = gameIds.filter((id) => getDynamicGame(id));
  const regularGameIds = gameIds.filter((id) => !getDynamicGame(id));
  const regularGames = regularGameIds.length
    ? await Game.find({ _id: { $in: regularGameIds } }).lean()
    : [];
  const dynamicGameTypes = dynamicGameIds.length
    ? await GameType.find({ identifier: { $in: dynamicGameIds } }).lean()
    : [];
  const regularGamesById = new Map();
  const dynamicGameTypesByIdentifier = new Map();

  regularGames.forEach((game) => {
    addDisplayItems(game);
    regularGamesById.set(game._id.toString(), game);
  });

  dynamicGameTypes.forEach((gameType) => {
    dynamicGameTypesByIdentifier.set(gameType.identifier, gameType);
  });

  courseObj.games = gameIds
    .map((id) => {
      const dynamicGame = getDynamicGame(id);

      if (dynamicGame) {
        const dynamicGameType = dynamicGameTypesByIdentifier.get(id);

        return {
          ...dynamicGame,
          coverImage: dynamicGameType?.coverImage || '',
        };
      }

      return regularGamesById.get(id);
    })
    .filter(Boolean);

  return courseObj;
};

const serializeCourseForUser = (course) => {
  const courseObj =
    typeof course.toJSON === 'function' ? course.toJSON() : { ...course };

  courseObj.course_videos = (courseObj.course_videos || []).map((video) => ({
    ...video,
    words: (video.words || [])
      .map((word) => {
        if (typeof word === 'string') {
          return word;
        }

        return word?.text || word?.word || word?.name || '';
      })
      .filter(Boolean),
  }));

  return courseObj;
};

const getActiveCoursesInOrder = () =>
  Course.find({ isActive: true }).sort({ order: 1 }).select('_id order');

/**
 * Courses unlock globally in pairs ordered by the course order field.
 * The first pair is always open. Every later pair requires both courses from
 * the previous pair to be completed.
 */
const isCourseLockedForUser = (course, allCourses, completedCourseIds) => {
  const courseIndex = allCourses.findIndex(
    (item) => item._id.toString() === course._id.toString(),
  );

  if (courseIndex === -1) {
    return true;
  }

  const groupIndex = Math.floor(courseIndex / 2);

  if (groupIndex === 0) return false;

  const prevGroupStart = (groupIndex - 1) * 2;
  for (let i = prevGroupStart; i < prevGroupStart + 2; i++) {
    if (!completedCourseIds.includes(allCourses[i]._id.toString())) {
      return true;
    }
  }

  return false;
};

// @desc    Get all courses with filters
// @route   GET /api/courses
// @access  Private
exports.getCourses = async (req, res) => {
  try {
    const { level, difficulty, path } = req.query;

    const query = { isActive: true };

    if (level) {
      query.level = parseInt(level);
    }

    if (difficulty) {
      query.difficulty = difficulty;
    }

    if (path) {
      query.path = parseInt(path);
    }

    const courses = await Course.find(query).sort({ order: 1 });

    const user = await User.findById(req.user._id);
    const completedCourseIds = (user.completedCourses || []).map(id => id.toString());
    const isAdmin = req.user.isAdmin;

    const allCourses = isAdmin ? [] : await getActiveCoursesInOrder();

    const coursesWithLockStatus = courses.map(course => {
      const courseObj = isAdmin
        ? course.toJSON()
        : serializeCourseForUser(course);
      courseObj.isLocked = isAdmin
        ? false
        : isCourseLockedForUser(course, allCourses, completedCourseIds);
      return courseObj;
    });

    res.status(200).json({
      success: true,
      count: coursesWithLockStatus.length,
      data: coursesWithLockStatus,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching courses',
        details: error.message,
      },
    });
  }
};

// @desc    Get single course by ID
// @route   GET /api/courses/:id
// @access  Private
exports.getCourse = async (req, res) => {
  try {
    const course = await Course.findById(req.params.id).populate('tasks');

    if (!course) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    // Check if course is locked for this user
    if (!req.user.isAdmin) {
      const allCourses = await getActiveCoursesInOrder();
      const user = await User.findById(req.user._id);
      const completedCourseIds = (user.completedCourses || []).map(id => id.toString());

      if (isCourseLockedForUser(course, allCourses, completedCourseIds)) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'This course is locked. Complete the previous courses first.',
          },
        });
      }
    }

    const hydratedCourse = await hydrateCourseGames(course);
    const courseData = req.user.isAdmin
      ? hydratedCourse
      : serializeCourseForUser(hydratedCourse);

    res.status(200).json({
      success: true,
      data: courseData,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching course',
        details: error.message,
      },
    });
  }
};

// @desc    Create new course
// @route   POST /api/courses
// @access  Private/Admin
exports.createCourse = async (req, res) => {
  try {
    // Process base64 images (including title_text_image) to S3 URLs
    const processedBody = await processBase64Images(req.body, 'courses');

    const courseData = {
      title: processedBody.title,
      title_text_image: processedBody.title_text_image,
      background_image: processedBody.background_image,
      description: processedBody.description,
      level: processedBody.level,
      difficulty: processedBody.difficulty,
      duration: processedBody.duration,
      introduction_text: processedBody.introduction_text,
      isActive: processedBody.isActive,
      order: processedBody.order,
      path: processedBody.path,
      games: parseArrayField(processedBody.games),
      tasks: parseArrayField(processedBody.tasks),
    };

    if (isFalseValue(processedBody.isActive)) {
      delete courseData.order;
    } else if (courseData.order === undefined || courseData.order === '') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Course order is required for active courses',
        },
      });
    }

    if (req.files) {
      // Handle image uploads (no cropping needed)
      if (req.files.thumbnail && req.files.thumbnail[0]) {
        const file = req.files.thumbnail[0];
        courseData.thumbnail = await uploadBufferToS3(
          file.buffer,
          'courses/images',
          file.mimetype,
          file.originalname
        );
      }

      if (req.files.title_text_image && req.files.title_text_image[0]) {
        const file = req.files.title_text_image[0];
        courseData.title_text_image = await uploadBufferToS3(
          file.buffer,
          'courses/images',
          file.mimetype,
          file.originalname
        );
      }

      if (req.files.background_image && req.files.background_image[0]) {
        const file = req.files.background_image[0];
        courseData.background_image = await uploadBufferToS3(
          file.buffer,
          'courses/images',
          file.mimetype,
          file.originalname
        );
      }

      // Handle introduction_video with optional cropping
      if (req.files.introduction_video && req.files.introduction_video[0]) {
        const file = req.files.introduction_video[0];
        const cropOptions = {
          start_second: parseFloat(req.body.introduction_video_start_second) || null,
          end_second: parseFloat(req.body.introduction_video_end_second) || null,
        };
        courseData.introduction_video = await processAndUploadVideo(
          file.buffer,
          'courses',
          file.mimetype,
          cropOptions
        );
      }

      // Handle course_videos with optional cropping per video
      if (req.files.course_videos && req.files.course_videos.length > 0) {
        const courseVideosData = JSON.parse(req.body.course_videos_data || '[]');

        const videoPromises = req.files.course_videos.map(async (file, index) => {
          const videoData = courseVideosData[index] || {};
          const cropOptions = {
            start_second: parseFloat(videoData.start_second) || null,
            end_second: parseFloat(videoData.end_second) || null,
          };

          const videoUrl = await processAndUploadVideo(
            file.buffer,
            'courses',
            file.mimetype,
            cropOptions
          );

          return {
            title: videoData.title,
            description: videoData.description || '',
            video_url: videoUrl,
            tests: videoData.tests || [],
            words: videoData.words || [],
          };
        });

        courseData.course_videos = await Promise.all(videoPromises);
      }
    }

    const course = await Course.create(courseData);

    res.status(201).json({
      success: true,
      data: course,
    });
  } catch (error) {
    console.log("Error creating course", error);
    // Handle video crop validation errors
    if (error.status === 400) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message,
        },
      });
    }

    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: messages.join(', '),
          details: error.errors,
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error creating course',
        details: error.message,
      },
    });
  }
};

// @desc    Update course
// @route   PUT /api/courses/:id
// @access  Private/Admin
exports.updateCourse = async (req, res) => {
  try {
    let course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    // Process base64 images (including title_text_image) to S3 URLs
    const processedBody = await processBase64Images(req.body, 'courses');

    const updateData = {
      title: processedBody.title,
      title_text_image: processedBody.title_text_image,
      background_image: processedBody.background_image,
      description: processedBody.description,
      level: processedBody.level,
      difficulty: processedBody.difficulty,
      duration: processedBody.duration,
      introduction_text: processedBody.introduction_text,
      isActive: processedBody.isActive,
      order: processedBody.order,
      path: processedBody.path,
      games: parseArrayField(processedBody.games),
      tasks: parseArrayField(processedBody.tasks),
    };

    Object.keys(updateData).forEach(
      (key) => updateData[key] === undefined && delete updateData[key]
    );
    removeEmptyMediaFields(updateData);

    const willBeActive =
      updateData.isActive === undefined
        ? course.isActive
        : !isFalseValue(updateData.isActive);

    if (
      willBeActive &&
      (updateData.order === '' ||
        (updateData.order === undefined && course.order === undefined))
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Course order is required for active courses',
        },
      });
    }

    if (req.files) {
      // Handle image uploads (no cropping needed)
      if (req.files.thumbnail && req.files.thumbnail[0]) {
        const file = req.files.thumbnail[0];
        updateData.thumbnail = await uploadBufferToS3(
          file.buffer,
          'courses/images',
          file.mimetype,
          file.originalname
        );
      }

      if (req.files.title_text_image && req.files.title_text_image[0]) {
        const file = req.files.title_text_image[0];
        updateData.title_text_image = await uploadBufferToS3(
          file.buffer,
          'courses/images',
          file.mimetype,
          file.originalname
        );
      }

      if (req.files.background_image && req.files.background_image[0]) {
        const file = req.files.background_image[0];
        updateData.background_image = await uploadBufferToS3(
          file.buffer,
          'courses/images',
          file.mimetype,
          file.originalname
        );
      }

      // Handle introduction_video with optional cropping
      if (req.files.introduction_video && req.files.introduction_video[0]) {
        const file = req.files.introduction_video[0];
        const cropOptions = {
          start_second: parseFloat(req.body.introduction_video_start_second) || null,
          end_second: parseFloat(req.body.introduction_video_end_second) || null,
        };
        updateData.introduction_video = await processAndUploadVideo(
          file.buffer,
          'courses',
          file.mimetype,
          cropOptions
        );
      }

      // Handle course_videos with optional cropping per video
      if (req.files.course_videos && req.files.course_videos.length > 0) {
        const courseVideosData = JSON.parse(req.body.course_videos_data || '[]');

        const videoPromises = req.files.course_videos.map(async (file, index) => {
          const videoData = courseVideosData[index] || {};
          const cropOptions = {
            start_second: parseFloat(videoData.start_second) || null,
            end_second: parseFloat(videoData.end_second) || null,
          };

          const videoUrl = await processAndUploadVideo(
            file.buffer,
            'courses',
            file.mimetype,
            cropOptions
          );

          return {
            title: videoData.title,
            description: videoData.description || '',
            video_url: videoUrl,
            tests: videoData.tests || [],
            words: videoData.words || [],
          };
        });

        updateData.course_videos = await Promise.all(videoPromises);
      }
    }

    if (
      (!req.files?.course_videos || req.files.course_videos.length === 0) &&
      req.body.course_videos_data
    ) {
      updateData.course_videos = JSON.parse(req.body.course_videos_data);
    }

    if (!willBeActive) {
      delete updateData.order;
    }

    const updateOperation = willBeActive
      ? { $set: updateData }
      : {
          $set: updateData,
          $unset: { order: 1 },
        };

    course = await Course.findByIdAndUpdate(req.params.id, updateOperation, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      data: course,
    });
  } catch (error) {
    // Handle video crop validation errors
    if (error.status === 400) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message,
        },
      });
    }

    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: messages.join(', '),
          details: error.errors,
        },
      });
    }

    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating course',
        details: error.message,
      },
    });
  }
};

// @desc    Complete a course
// @route   POST /api/courses/:id/complete
// @access  Private
exports.completeCourse = async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course || !course.isActive) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    // Check if course is locked for this user
    const user = await User.findById(req.user._id);

    if (!req.user.isAdmin) {
      const allCourses = await getActiveCoursesInOrder();
      const completedCourseIds = (user.completedCourses || []).map(id => id.toString());

      if (isCourseLockedForUser(course, allCourses, completedCourseIds)) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'This course is locked. Complete the previous courses first.',
          },
        });
      }
    }

    // Check if already completed
    if (user.completedCourses.some(id => id.toString() === course._id.toString())) {
      return res.status(200).json({
        success: true,
        message: 'Course already completed',
        data: { completedCourses: user.completedCourses },
      });
    }

    user.completedCourses.push(course._id);
    await user.save();

    // Emit socket event to trigger audio game for this course
    if (global.io) {
      const userRoom = `user-${req.user._id}`;
      global.io.to(userRoom).emit('course-completed', {
        courseId: course._id.toString(),
        courseTitle: course.title,
        timestamp: new Date().toISOString(),
      });
    }

    res.status(200).json({
      success: true,
      message: 'Course completed successfully',
      data: { completedCourses: user.completedCourses },
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error completing course',
        details: error.message,
      },
    });
  }
};

// @desc    Delete course (soft delete)
// @route   DELETE /api/courses/:id
// @access  Private/Admin
exports.deleteCourse = async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    course.isActive = false;
    course.order = undefined;
    await course.save();

    res.status(200).json({
      success: true,
      message: 'Course deleted successfully',
      data: {},
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Course not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error deleting course',
        details: error.message,
      },
    });
  }
};
