const Course = require('../models/Course');

// @desc    Get all courses with filters
// @route   GET /api/courses
// @access  Private
exports.getCourses = async (req, res) => {
  try {
    const { level, difficulty } = req.query;

    const query = { isActive: true };

    if (level) {
      query.level = parseInt(level);
    }

    if (difficulty) {
      query.difficulty = difficulty;
    }

    const courses = await Course.find(query).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: courses.length,
      data: courses,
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

    res.status(200).json({
      success: true,
      data: course,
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
    const courseData = {
      title: req.body.title,
      description: req.body.description,
      level: req.body.level,
      difficulty: req.body.difficulty,
      duration: req.body.duration,
      introduction_text: req.body.introduction_text,
      games: req.body.games ? JSON.parse(req.body.games) : undefined,
    };

    if (req.files) {
      if (req.files.thumbnail && req.files.thumbnail[0]) {
        courseData.thumbnail = req.files.thumbnail[0].location;
      }

      if (req.files.introduction_video && req.files.introduction_video[0]) {
        courseData.introduction_video = req.files.introduction_video[0].location;
      }

      if (req.files.course_videos && req.files.course_videos.length > 0) {
        const courseVideosData = JSON.parse(req.body.course_videos_data || '[]');

        courseData.course_videos = req.files.course_videos.map((file, index) => {
          const videoData = courseVideosData[index] || {};
          return {
            title: videoData.title,
            description: videoData.description || '',
            video_url: file.location,
            tests: videoData.tests || [],
          };
        });
      }
    }

    const course = await Course.create(courseData);

    res.status(201).json({
      success: true,
      data: course,
    });
  } catch (error) {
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

    const updateData = {
      title: req.body.title,
      description: req.body.description,
      level: req.body.level,
      difficulty: req.body.difficulty,
      duration: req.body.duration,
      introduction_text: req.body.introduction_text,
      games: req.body.games ? JSON.parse(req.body.games) : undefined,
    };

    Object.keys(updateData).forEach(
      (key) => updateData[key] === undefined && delete updateData[key]
    );

    if (req.files) {
      if (req.files.thumbnail && req.files.thumbnail[0]) {
        updateData.thumbnail = req.files.thumbnail[0].location;
      }

      if (req.files.introduction_video && req.files.introduction_video[0]) {
        updateData.introduction_video = req.files.introduction_video[0].location;
      }

      if (req.files.course_videos && req.files.course_videos.length > 0) {
        const courseVideosData = JSON.parse(req.body.course_videos_data || '[]');

        updateData.course_videos = req.files.course_videos.map((file, index) => {
          const videoData = courseVideosData[index] || {};
          return {
            title: videoData.title,
            description: videoData.description || '',
            video_url: file.location,
            tests: videoData.tests || [],
          };
        });
      }
    } else if (req.body.course_videos_data) {
      updateData.course_videos = JSON.parse(req.body.course_videos_data);
    }

    course = await Course.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      data: course,
    });
  } catch (error) {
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
