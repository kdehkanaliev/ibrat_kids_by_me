const { body, param, query, validationResult } = require('express-validator');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: errors.array(),
      },
    });
  }
  next();
};

const userValidation = {
  create: [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Name is required')
      .isLength({ min: 2 })
      .withMessage('Name must be at least 2 characters'),
    body('email')
      .optional()
      .trim()
      .isEmail()
      .withMessage('Please provide a valid email')
      .normalizeEmail(),
    body('password')
      .notEmpty()
      .withMessage('Password is required')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
    body('age')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Age must be a positive number'),
    validate,
  ],

  login: [
    body('email')
      .trim()
      .notEmpty()
      .withMessage('Email is required')
      .isEmail()
      .withMessage('Please provide a valid email')
      .normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required'),
    validate,
  ],

  update: [
    body('name')
      .optional()
      .trim()
      .isLength({ min: 2 })
      .withMessage('Name must be at least 2 characters'),
    body('email')
      .optional()
      .trim()
      .isEmail()
      .withMessage('Please provide a valid email')
      .normalizeEmail(),
    body('age')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Age must be a positive number'),
    validate,
  ],

  patchAvatar: [
    body('avatarId')
      .notEmpty()
      .withMessage('Avatar ID is required')
      .isMongoId()
      .withMessage('Invalid avatar ID format'),
    validate,
  ],

  convert: [
    body('username')
      .trim()
      .notEmpty()
      .withMessage('Username is required')
      .isLength({ min: 2 })
      .withMessage('Username must be at least 2 characters'),
    body('email')
      .trim()
      .notEmpty()
      .withMessage('Email is required')
      .isEmail()
      .withMessage('Please provide a valid email')
      .normalizeEmail(),
    body('password')
      .notEmpty()
      .withMessage('Password is required')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
    validate,
  ],
};

const gameValidation = {
  create: [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Game name is required')
      .isLength({ min: 2 })
      .withMessage('Game name must be at least 2 characters'),
    body('type')
      .notEmpty()
      .withMessage('Game type is required')
      .isIn([
        'match_card',
        'odd_one_out',
        'write_letter',
        'word_builder',
        'shadow_match',
        'color_match',
        'sort_it',
        'look_and_find',
        'matching_pairs',
        'squares',
        'true_false',
        'coloring_book',
        'image_select',
        'rolling_select',
        'chain_word',
        'audio_choice',
        'car_game',
      ])
      .withMessage('Invalid game type'),
    body('level')
      .optional()
      .isInt({ min: 1, max: 10 })
      .withMessage('Level must be between 1 and 10'),
    body('difficulty')
      .notEmpty()
      .withMessage('Difficulty is required')
      .isIn(['easy', 'medium', 'hard'])
      .withMessage('Difficulty must be easy, medium, or hard'),
    body('content')
      .notEmpty()
      .withMessage('Content is required')
      .isObject()
      .withMessage('Content must be a valid object'),
    body('correctAnswer')
      .notEmpty()
      .withMessage('Correct answer is required')
      .isObject()
      .withMessage('Correct answer must be a valid object'),
    body('points')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Points must be a positive number'),
    body('timeLimit')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Time limit must be a positive number'),
    validate,
  ],

  update: [
    body('name')
      .optional()
      .trim()
      .isLength({ min: 2 })
      .withMessage('Game name must be at least 2 characters'),
    body('type')
      .optional()
      .isIn([
        'match_card',
        'odd_one_out',
        'write_letter',
        'word_builder',
        'shadow_match',
        'color_match',
        'sort_it',
        'look_and_find',
        'matching_pairs',
        'squares',
        'true_false',
        'coloring_book',
        'image_select',
        'rolling_select',
        'chain_word',
        'audio_choice',
        'car_game',
      ])
      .withMessage('Invalid game type'),
    body('level')
      .optional()
      .isInt({ min: 1, max: 10 })
      .withMessage('Level must be between 1 and 10'),
    body('difficulty')
      .optional()
      .isIn(['easy', 'medium', 'hard'])
      .withMessage('Difficulty must be easy, medium, or hard'),
    body('content')
      .optional()
      .isObject()
      .withMessage('Content must be a valid object'),
    body('correctAnswer')
      .optional()
      .isObject()
      .withMessage('Correct answer must be a valid object'),
    body('points')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Points must be a positive number'),
    body('timeLimit')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Time limit must be a positive number'),
    validate,
  ],

  query: [
    query('type')
      .optional()
      .isIn([
        'match_card',
        'odd_one_out',
        'write_letter',
        'word_builder',
        'shadow_match',
        'color_match',
        'sort_it',
        'look_and_find',
        'matching_pairs',
        'squares',
        'true_false',
        'image_select',
        'rolling_select',
        'chain_word',
        'audio_choice',
        'car_game',
      ])
      .withMessage('Invalid game type'),
    query('difficulty')
      .optional()
      .isIn(['easy', 'medium', 'hard'])
      .withMessage('Difficulty must be easy, medium, or hard'),
    validate,
  ],
};

const progressValidation = {
  create: [
    body('userId')
      .notEmpty()
      .withMessage('User ID is required')
      .isMongoId()
      .withMessage('Invalid user ID'),
    body('gameId')
      .notEmpty()
      .withMessage('Game ID is required')
      .isMongoId()
      .withMessage('Invalid game ID'),
    body('score')
      .notEmpty()
      .withMessage('Score is required')
      .isInt({ min: 0, max: 100 })
      .withMessage('Score must be between 0 and 100'),
    body('timeSpent')
      .optional()
      .isInt({ min: 0 })
      .withMessage('Time spent must be a positive number'),
    body('userAnswer')
      .notEmpty()
      .withMessage('User answer is required')
      .isObject()
      .withMessage('User answer must be a valid object'),
    body('isCorrect')
      .notEmpty()
      .withMessage('isCorrect field is required')
      .isBoolean()
      .withMessage('isCorrect must be a boolean'),
    validate,
  ],

  query: [
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),
    query('gameType')
      .optional()
      .isIn([
        'match_card',
        'odd_one_out',
        'write_letter',
        'word_builder',
        'shadow_match',
        'color_match',
        'sort_it',
        'look_and_find',
        'matching_pairs',
        'squares',
        'true_false',
        'image_select',
        'rolling_select',
        'chain_word',
        'audio_choice',
        'car_game',
      ])
      .withMessage('Invalid game type'),
    validate,
  ],
};

const courseValidation = {
  create: [
    body('title')
      .trim()
      .notEmpty()
      .withMessage('Course title is required')
      .isLength({ min: 2 })
      .withMessage('Title must be at least 2 characters'),
    body('description')
      .optional()
      .trim(),
    body('level')
      .optional()
      .isInt({ min: 1, max: 10 })
      .withMessage('Level must be between 1 and 10'),
    body('difficulty')
      .optional()
      .isIn(['easy', 'medium', 'hard'])
      .withMessage('Difficulty must be easy, medium, or hard'),
    body('thumbnail')
      .optional()
      .trim()
      .isURL()
      .withMessage('Thumbnail must be a valid URL'),
    body('duration')
      .optional()
      .isInt({ min: 0 })
      .withMessage('Duration must be a positive number'),
    body('introduction_video')
      .optional()
      .trim()
      .isURL()
      .withMessage('Introduction video must be a valid URL'),
    body('introduction_text')
      .optional()
      .trim(),
    body('course_videos')
      .optional()
      .isArray()
      .withMessage('Course videos must be an array'),
    body('course_videos.*.title')
      .notEmpty()
      .withMessage('Video title is required'),
    body('course_videos.*.video_url')
      .notEmpty()
      .withMessage('Video URL is required')
      .isURL()
      .withMessage('Video URL must be a valid URL'),
    body('course_videos.*.description')
      .optional()
      .trim(),
    body('course_videos.*.tests')
      .optional()
      .isArray()
      .withMessage('Tests must be an array'),
    body('course_videos.*.tests.*.question')
      .notEmpty()
      .withMessage('Test question is required'),
    body('course_videos.*.tests.*.options')
      .isArray({ min: 2 })
      .withMessage('At least 2 options are required'),
    body('course_videos.*.tests.*.correct_answer')
      .notEmpty()
      .withMessage('Correct answer is required'),
    body('course_videos.*.tests.*.points')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Points must be a positive number'),
    body('path')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Path must be a positive integer'),
    body('games')
      .optional()
      .isArray()
      .withMessage('Games must be an array'),
    body('games.*')
      .optional()
      .isMongoId()
      .withMessage('Each game must be a valid game ID'),
    validate,
  ],

  update: [
    body('title')
      .optional()
      .trim()
      .isLength({ min: 2 })
      .withMessage('Title must be at least 2 characters'),
    body('description')
      .optional()
      .trim(),
    body('level')
      .optional()
      .isInt({ min: 1, max: 10 })
      .withMessage('Level must be between 1 and 10'),
    body('difficulty')
      .optional()
      .isIn(['easy', 'medium', 'hard'])
      .withMessage('Difficulty must be easy, medium, or hard'),
    body('thumbnail')
      .optional()
      .trim()
      .isURL()
      .withMessage('Thumbnail must be a valid URL'),
    body('duration')
      .optional()
      .isInt({ min: 0 })
      .withMessage('Duration must be a positive number'),
    body('introduction_video')
      .optional()
      .trim()
      .isURL()
      .withMessage('Introduction video must be a valid URL'),
    body('introduction_text')
      .optional()
      .trim(),
    body('course_videos')
      .optional()
      .isArray()
      .withMessage('Course videos must be an array'),
    body('course_videos.*.title')
      .optional()
      .notEmpty()
      .withMessage('Video title is required'),
    body('course_videos.*.video_url')
      .optional()
      .isURL()
      .withMessage('Video URL must be a valid URL'),
    body('course_videos.*.description')
      .optional()
      .trim(),
    body('course_videos.*.tests')
      .optional()
      .isArray()
      .withMessage('Tests must be an array'),
    body('course_videos.*.tests.*.question')
      .optional()
      .notEmpty()
      .withMessage('Test question is required'),
    body('course_videos.*.tests.*.options')
      .optional()
      .isArray({ min: 2 })
      .withMessage('At least 2 options are required'),
    body('course_videos.*.tests.*.correct_answer')
      .optional()
      .notEmpty()
      .withMessage('Correct answer is required'),
    body('course_videos.*.tests.*.points')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Points must be a positive number'),
    body('path')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Path must be a positive integer'),
    body('games')
      .optional()
      .isArray()
      .withMessage('Games must be an array'),
    body('games.*')
      .optional()
      .isMongoId()
      .withMessage('Each game must be a valid game ID'),
    validate,
  ],

  query: [
    query('level')
      .optional()
      .isInt({ min: 1, max: 10 })
      .withMessage('Level must be between 1 and 10'),
    query('difficulty')
      .optional()
      .isIn(['easy', 'medium', 'hard'])
      .withMessage('Difficulty must be easy, medium, or hard'),
    query('path')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Path must be a positive integer'),
    validate,
  ],
};

const avatarValidation = {
  create: [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Avatar name is required')
      .isLength({ min: 2 })
      .withMessage('Avatar name must be at least 2 characters'),
    body('imageUrl')
      .notEmpty()
      .withMessage('Avatar image is required'),
    validate,
  ],

  update: [
    body('name')
      .optional()
      .trim()
      .isLength({ min: 2 })
      .withMessage('Avatar name must be at least 2 characters'),
    body('imageUrl')
      .optional()
      .notEmpty()
      .withMessage('Avatar image cannot be empty'),
    validate,
  ],
};

const letterValidation = {
  create: [
    body('letter')
      .trim()
      .notEmpty()
      .withMessage('Letter is required')
      .isLength({ min: 1, max: 2 })
      .withMessage('Letter must be 1-2 characters'),
    body('letter_sound')
      .optional()
      .isString()
      .withMessage('Letter sound must be a string'),
    body('letter_video')
      .optional()
      .isString()
      .withMessage('Letter video must be a string'),
    body('words')
      .optional()
      .isArray()
      .withMessage('Words must be an array'),
    body('words.*.word')
      .notEmpty()
      .withMessage('Word is required'),
    body('words.*.image')
      .optional()
      .isString()
      .withMessage('Image must be a string'),
    body('words.*.audio')
      .optional()
      .isString()
      .withMessage('Audio must be a string'),
    body('games')
      .optional()
      .isArray()
      .withMessage('Games must be an array'),
    body('games.*')
      .optional()
      .isMongoId()
      .withMessage('Each game must be a valid game ID'),
    validate,
  ],

  update: [
    body('letter')
      .optional()
      .trim()
      .isLength({ min: 1, max: 2 })
      .withMessage('Letter must be 1-2 characters'),
    body('letter_sound')
      .optional()
      .isString()
      .withMessage('Letter sound must be a string'),
    body('letter_video')
      .optional()
      .isString()
      .withMessage('Letter video must be a string'),
    body('words')
      .optional()
      .isArray()
      .withMessage('Words must be an array'),
    body('words.*.word')
      .optional()
      .notEmpty()
      .withMessage('Word cannot be empty'),
    body('words.*.image')
      .optional()
      .isString()
      .withMessage('Image must be a string'),
    body('words.*.audio')
      .optional()
      .isString()
      .withMessage('Audio must be a string'),
    body('games')
      .optional()
      .isArray()
      .withMessage('Games must be an array'),
    body('games.*')
      .optional()
      .isMongoId()
      .withMessage('Each game must be a valid game ID'),
    validate,
  ],

  query: [
    query('letter')
      .optional()
      .trim()
      .isLength({ min: 1, max: 2 })
      .withMessage('Letter must be 1-2 characters'),
    validate,
  ],
};

const colorValidation = {
  create: [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Color name is required')
      .isLength({ min: 2 })
      .withMessage('Color name must be at least 2 characters'),
    body('hexCode')
      .trim()
      .notEmpty()
      .withMessage('Hex code is required')
      .matches(/^#[0-9A-F]{6}$/i)
      .withMessage('Hex code must be in format #RRGGBB'),
    body('audio')
      .optional()
      .isString()
      .withMessage('Audio must be a string'),
    validate,
  ],

  update: [
    body('name')
      .optional()
      .trim()
      .isLength({ min: 2 })
      .withMessage('Color name must be at least 2 characters'),
    body('hexCode')
      .optional()
      .trim()
      .matches(/^#[0-9A-F]{6}$/i)
      .withMessage('Hex code must be in format #RRGGBB'),
    body('audio')
      .optional()
      .isString()
      .withMessage('Audio must be a string'),
    validate,
  ],
};

const coloringBookValidation = {
  create: [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Coloring book name is required')
      .isLength({ min: 2 })
      .withMessage('Coloring book name must be at least 2 characters'),
    body('svgImage')
      .notEmpty()
      .withMessage('SVG image is required')
      .isString()
      .withMessage('SVG image must be a string'),
    body('finalResultAudio')
      .optional()
      .isString()
      .withMessage('Final result audio must be a string'),
    body('theme')
      .notEmpty()
      .withMessage('Theme is required')
      .isIn(['animals', 'nature', 'objects', 'vehicles', 'food', 'people', 'buildings', 'toys', 'other'])
      .withMessage('Invalid theme'),
    body('thumbnail')
      .optional()
      .isString()
      .withMessage('Thumbnail must be a string'),
    validate,
  ],

  update: [
    body('name')
      .optional()
      .trim()
      .isLength({ min: 2 })
      .withMessage('Coloring book name must be at least 2 characters'),
    body('svgImage')
      .optional()
      .isString()
      .withMessage('SVG image must be a string'),
    body('finalResultAudio')
      .optional()
      .isString()
      .withMessage('Final result audio must be a string'),
    body('theme')
      .optional()
      .isIn(['animals', 'nature', 'objects', 'vehicles', 'food', 'people', 'buildings', 'toys', 'other'])
      .withMessage('Invalid theme'),
    body('thumbnail')
      .optional()
      .isString()
      .withMessage('Thumbnail must be a string'),
    validate,
  ],

  reorder: [
    body('ids')
      .isArray({ min: 1 })
      .withMessage('ids must be a non-empty array'),
    body('ids.*')
      .isMongoId()
      .withMessage('Each id must be a valid Mongo ID'),
    validate,
  ],
};

const gameTypeValidation = {
  create: [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Game type name is required')
      .isLength({ min: 2 })
      .withMessage('Game type name must be at least 2 characters'),
    body('identifier')
      .trim()
      .notEmpty()
      .withMessage('Game type identifier is required')
      .isLength({ min: 2 })
      .withMessage('Identifier must be at least 2 characters')
      .matches(/^[a-z_]+$/)
      .withMessage('Identifier must contain only lowercase letters and underscores'),
    body('coverImage')
      .notEmpty()
      .withMessage('Cover image is required')
      .isString()
      .withMessage('Cover image must be a string'),
    body('description')
      .optional()
      .isString()
      .withMessage('Description must be a string'),
    validate,
  ],

  update: [
    body('name')
      .optional()
      .trim()
      .isLength({ min: 2 })
      .withMessage('Game type name must be at least 2 characters'),
    body('identifier')
      .optional()
      .trim()
      .isLength({ min: 2 })
      .withMessage('Identifier must be at least 2 characters')
      .matches(/^[a-z_]+$/)
      .withMessage('Identifier must contain only lowercase letters and underscores'),
    body('coverImage')
      .optional()
      .isString()
      .withMessage('Cover image must be a string'),
    body('description')
      .optional()
      .isString()
      .withMessage('Description must be a string'),
    validate,
  ],
};

const sceneValidation = {
  query: [
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),
    query('offset')
      .optional()
      .isInt({ min: 0 })
      .withMessage('Offset must be a non-negative number'),
    validate,
  ],
};

const paramValidation = {
  mongoId: [
    param('id').isMongoId().withMessage('Invalid ID format'),
    validate,
  ],
  userId: [
    param('userId').isMongoId().withMessage('Invalid user ID format'),
    validate,
  ],
};

module.exports = {
  userValidation,
  gameValidation,
  progressValidation,
  courseValidation,
  avatarValidation,
  letterValidation,
  colorValidation,
  coloringBookValidation,
  gameTypeValidation,
  sceneValidation,
  paramValidation,
};
