const multer = require('multer');
const multerS3 = require('multer-s3');
const s3Client = require('../config/s3');
const path = require('path');

const videoFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    'video/mp4',
    'video/mpeg',
    'video/quicktime',
    'video/x-msvideo',
    'video/x-ms-wmv',
    'video/webm',
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        'Invalid file type. Only video files (MP4, MOV, AVI, WMV, WebM) are allowed.'
      ),
      false
    );
  }
};

const imageFilter = (req, file, cb) => {
  const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only images (JPEG, PNG, WebP) are allowed.'), false);
  }
};

const uploadToS3 = multerS3({
  s3: s3Client,
  bucket: process.env.AWS_S3_BUCKET,
  acl: 'public-read',
  contentType: multerS3.AUTO_CONTENT_TYPE,
  key: function (req, file, cb) {
    const folder = file.fieldname.includes('video') ? 'videos' : 'images';
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `courses/${folder}/${uniqueSuffix}${ext}`);
  },
});

const combinedFilter = (req, file, cb) => {
  const videoMimeTypes = [
    'video/mp4',
    'video/mpeg',
    'video/quicktime',
    'video/x-msvideo',
    'video/x-ms-wmv',
    'video/webm',
  ];
  const imageMimeTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];

  if (file.fieldname === 'thumbnail') {
    if (imageMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Thumbnail must be an image (JPEG, PNG, WebP)'), false);
    }
  } else if (
    file.fieldname === 'introduction_video' ||
    file.fieldname === 'course_videos'
  ) {
    if (videoMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only video files (MP4, MOV, AVI, WMV, WebM) are allowed'), false);
    }
  } else {
    cb(new Error('Unexpected field'), false);
  }
};

const uploadCourse = multer({
  storage: uploadToS3,
  fileFilter: combinedFilter,
  limits: {
    fileSize: 500 * 1024 * 1024,
  },
}).fields([
  { name: 'thumbnail', maxCount: 1 },
  { name: 'introduction_video', maxCount: 1 },
  { name: 'course_videos', maxCount: 20 },
]);

module.exports = {
  uploadCourse,
};
