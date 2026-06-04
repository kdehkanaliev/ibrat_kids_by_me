const multer = require('multer');
const multerS3 = require('multer-s3');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const ffmpegPath = require('ffmpeg-static');
const ffprobePath = require('@ffprobe-installer/ffprobe').path;

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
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
  const imageMimeTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp', 'image/gif', 'image/svg+xml'];

  if (file.fieldname === 'thumbnail' || file.fieldname === 'title_text_image' || file.fieldname === 'background_image') {
    if (imageMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Image must be JPEG, PNG, WebP, GIF, or SVG'), false);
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

const createUploadMiddleware = () => {
  // Use memory storage so we can process videos before uploading to S3
  return multer({
    storage: multer.memoryStorage(),
    fileFilter: combinedFilter,
    limits: {
      fileSize: 500 * 1024 * 1024,
    },
  }).fields([
    { name: 'thumbnail', maxCount: 1 },
    { name: 'title_text_image', maxCount: 1 },
    { name: 'background_image', maxCount: 1 },
    { name: 'introduction_video', maxCount: 1 },
    { name: 'course_videos', maxCount: 20 },
  ]);
};

const uploadCoverImage = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const imageMimeTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/svg+xml',
    ];

    if (imageMimeTypes.includes(file.mimetype)) {
      cb(null, true);
      return;
    }

    cb(new Error('Cover image must be JPEG, JPG, PNG, WebP, GIF, or SVG'), false);
  },
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
}).single('coverImage');

/**
 * Upload a file buffer to S3
 * @param {Buffer} buffer - The file buffer
 * @param {string} folder - The S3 folder path
 * @param {string} mimeType - The file mime type
 * @param {string} originalName - Original filename for extension
 * @returns {Promise<string>} - The S3 URL
 */
const uploadBufferToS3 = async (buffer, folder, mimeType, originalName) => {
  const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
  const ext = path.extname(originalName);
  const key = `${folder}/${uniqueSuffix}${ext}`;

  const command = new PutObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: mimeType,
  });

  await s3Client.send(command);

  return `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
};

const getS3KeyFromUrl = (fileUrl) => {
  if (typeof fileUrl !== 'string' || !fileUrl.trim()) {
    return null;
  }

  try {
    const parsedUrl = new URL(fileUrl);
    const bucket = process.env.AWS_S3_BUCKET;
    const region = process.env.AWS_REGION;
    const expectedHost = `${bucket}.s3.${region}.amazonaws.com`;

    if (parsedUrl.hostname !== expectedHost) {
      return null;
    }

    return decodeURIComponent(parsedUrl.pathname.replace(/^\/+/, ''));
  } catch (_error) {
    return null;
  }
};

const deleteS3ObjectByUrl = async (fileUrl) => {
  const key = getS3KeyFromUrl(fileUrl);

  if (!key) {
    return false;
  }

  const command = new DeleteObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
  });

  await s3Client.send(command);

  return true;
};

const uploadCourse = (req, res, next) => {
  const upload = createUploadMiddleware();
  upload(req, res, next);
};

/**
 * Check if a string is a base64 encoded image
 */
const isBase64Image = (str) => {
  if (typeof str !== 'string') return false;
  return str.startsWith('data:image/') || /^[A-Za-z0-9+/=]{100,}$/.test(str);
};

/**
 * Check if a string is a base64 encoded audio
 */
const isBase64Audio = (str) => {
  if (typeof str !== 'string') return false;
  return str.startsWith('data:audio/');
};

/**
 * Check if a string is a base64 encoded video
 */
const isBase64Video = (str) => {
  if (typeof str !== 'string') return false;
  return str.startsWith('data:video/');
};

/**
 * Upload a base64 encoded image to S3
 * @param {string} base64String - The base64 encoded image string
 * @param {string} folder - The folder in S3 to upload to (default: 'games')
 * @returns {Promise<string>} - The S3 URL of the uploaded image
 */
const uploadBase64ToS3 = async (base64String, folder = 'games') => {
  let base64Data = base64String;
  let mimeType = 'image/png';
  let extension = '.png';

  // Extract mime type and base64 data if it's a data URL
  if (base64String.startsWith('data:')) {
    const matches = base64String.match(/^data:([^;]+);base64,(.+)$/);
    if (matches) {
      mimeType = matches[1];
      base64Data = matches[2];
      // Get extension from mime type
      const mimeToExt = {
        'image/png': '.png',
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/gif': '.gif',
        'image/webp': '.webp',
        'image/svg+xml': '.svg',
      };
      extension = mimeToExt[mimeType] || '.png';
    }
  }

  const buffer = Buffer.from(base64Data, 'base64');
  const uniqueId = crypto.randomBytes(16).toString('hex');
  const key = `${folder}/${uniqueId}${extension}`;

  const command = new PutObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: mimeType,
  });

  await s3Client.send(command);

  // Return the S3 URL
  return `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
};

/**
 * Upload a base64 encoded audio to S3
 * @param {string} base64String - The base64 encoded audio string
 * @param {string} folder - The folder in S3 to upload to (default: 'games')
 * @returns {Promise<string>} - The S3 URL of the uploaded audio
 */
const uploadBase64AudioToS3 = async (base64String, folder = 'games') => {
  let base64Data = base64String;
  let mimeType = 'audio/mpeg';
  let extension = '.mp3';

  // Extract mime type and base64 data if it's a data URL
  if (base64String.startsWith('data:')) {
    const matches = base64String.match(/^data:([^;]+);base64,(.+)$/);
    if (matches) {
      mimeType = matches[1];
      base64Data = matches[2];
      // Get extension from mime type
      const mimeToExt = {
        'audio/mpeg': '.mp3',
        'audio/mp3': '.mp3',
        'audio/wav': '.wav',
        'audio/wave': '.wav',
        'audio/x-wav': '.wav',
        'audio/ogg': '.ogg',
        'audio/webm': '.webm',
        'audio/aac': '.aac',
        'audio/m4a': '.m4a',
        'audio/x-m4a': '.m4a',
        'audio/flac': '.flac',
      };
      extension = mimeToExt[mimeType] || '.mp3';
    }
  }

  const buffer = Buffer.from(base64Data, 'base64');
  const uniqueId = crypto.randomBytes(16).toString('hex');
  const key = `${folder}/audio/${uniqueId}${extension}`;

  const command = new PutObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: mimeType,
  });

  await s3Client.send(command);

  // Return the S3 URL
  return `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
};

/**
 * Upload a base64 encoded video to S3
 * @param {string} base64String - The base64 encoded video string
 * @param {string} folder - The folder in S3 to upload to (default: 'games')
 * @returns {Promise<string>} - The S3 URL of the uploaded video
 */
const uploadBase64VideoToS3 = async (base64String, folder = 'games') => {
  let base64Data = base64String;
  let mimeType = 'video/mp4';
  let extension = '.mp4';

  // Extract mime type and base64 data if it's a data URL
  if (base64String.startsWith('data:')) {
    const matches = base64String.match(/^data:([^;]+);base64,(.+)$/);
    if (matches) {
      mimeType = matches[1];
      base64Data = matches[2];
      // Get extension from mime type
      const mimeToExt = {
        'video/mp4': '.mp4',
        'video/mpeg': '.mpeg',
        'video/quicktime': '.mov',
        'video/x-msvideo': '.avi',
        'video/x-ms-wmv': '.wmv',
        'video/webm': '.webm',
        'video/ogg': '.ogv',
        'video/3gpp': '.3gp',
        'video/x-flv': '.flv',
      };
      extension = mimeToExt[mimeType] || '.mp4';
    }
  }

  const buffer = Buffer.from(base64Data, 'base64');
  const uniqueId = crypto.randomBytes(16).toString('hex');
  const key = `${folder}/videos/${uniqueId}${extension}`;

  const command = new PutObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: mimeType,
  });

  await s3Client.send(command);

  // Return the S3 URL
  return `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
};

/**
 * Process an object and upload all base64 images and audio to S3
 * @param {any} obj - The object to process
 * @param {string} folder - The folder in S3 to upload to
 * @returns {Promise<any>} - The processed object with S3 URLs
 */
const processBase64Images = async (obj, folder = 'games') => {
  if (obj === null || obj === undefined) return obj;

  if (typeof obj === 'string') {
    if (isBase64Image(obj)) {
      return await uploadBase64ToS3(obj, folder);
    }
    if (isBase64Audio(obj)) {
      return await uploadBase64AudioToS3(obj, folder);
    }
    return obj;
  }

  if (Array.isArray(obj)) {
    return await Promise.all(obj.map((item) => processBase64Images(item, folder)));
  }

  if (typeof obj === 'object') {
    const processed = {};
    for (const [key, value] of Object.entries(obj)) {
      // Check for common image field names
      if (
        (key.toLowerCase().includes('image') ||
          key.toLowerCase().includes('img') ||
          key === 'imageUrl' ||
          key === 'cardBackImage') &&
        typeof value === 'string' &&
        isBase64Image(value)
      ) {
        processed[key] = await uploadBase64ToS3(value, folder);
      }
      // Check for audio field names
      else if (
        key.toLowerCase() === 'audio' &&
        typeof value === 'string' &&
        isBase64Audio(value)
      ) {
        processed[key] = await uploadBase64AudioToS3(value, folder);
      } else {
        processed[key] = await processBase64Images(value, folder);
      }
    }
    return processed;
  }

  return obj;
};

/**
 * Create a temporary file from buffer
 * @param {Buffer} buffer - The buffer to write
 * @param {string} extension - File extension
 * @returns {Promise<string>} - The temp file path
 */
const createTempFile = (buffer, extension = '.mp4') => {
  return new Promise((resolve, reject) => {
    const tempPath = path.join(os.tmpdir(), `video_${crypto.randomBytes(8).toString('hex')}${extension}`);
    fs.writeFile(tempPath, buffer, (err) => {
      if (err) reject(err);
      else resolve(tempPath);
    });
  });
};

/**
 * Delete a temporary file
 * @param {string} filePath - The file path to delete
 */
const deleteTempFile = (filePath) => {
  fs.unlink(filePath, (err) => {
    if (err) console.error(`Failed to delete temp file ${filePath}:`, err);
  });
};

/**
 * Get video duration in seconds using ffprobe
 * @param {Buffer} videoBuffer - The video buffer
 * @returns {Promise<number>} - Duration in seconds
 */
const getVideoDuration = async (videoBuffer) => {
  const tempPath = await createTempFile(videoBuffer);

  return new Promise((resolve, reject) => {
    const ffprobe = spawn(ffprobePath, [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      '-i', tempPath
    ]);

    let output = '';
    let errorOutput = '';

    ffprobe.stdout.on('data', (data) => {
      output += data.toString();
    });

    ffprobe.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    ffprobe.on('close', (code) => {
      deleteTempFile(tempPath);
      if (code !== 0) {
        reject(new Error(`ffprobe failed: ${errorOutput}`));
        return;
      }
      const duration = parseFloat(output.trim());
      if (isNaN(duration)) {
        reject(new Error('Could not parse video duration'));
        return;
      }
      resolve(duration);
    });

    ffprobe.on('error', (err) => {
      deleteTempFile(tempPath);
      reject(err);
    });
  });
};

/**
 * Crop video using ffmpeg with re-encoding for frame-accurate cuts
 * @param {Buffer} videoBuffer - The input video buffer
 * @param {number} startSecond - Seconds to trim from the beginning
 * @param {number} endSecond - Seconds to trim from the end
 * @param {number} duration - Total video duration
 * @returns {Promise<Buffer>} - The cropped video buffer
 */
const cropVideo = async (videoBuffer, startSecond, endSecond, duration) => {
  const inputPath = await createTempFile(videoBuffer);
  const outputPath = path.join(os.tmpdir(), `video_out_${crypto.randomBytes(8).toString('hex')}.mp4`);

  return new Promise((resolve, reject) => {
    const outputDuration = duration - startSecond - endSecond;

    const ffmpegArgs = [
      '-i', inputPath,
      '-ss', String(startSecond),
      '-t', String(outputDuration),
      '-c:v', 'libx264',
      '-c:a', 'aac',
      '-preset', 'fast',
      '-movflags', '+faststart',
      '-f', 'mp4',
      '-y',
      outputPath
    ];

    const ffmpeg = spawn(ffmpegPath, ffmpegArgs);

    let errorOutput = '';

    ffmpeg.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    ffmpeg.on('close', (code) => {
      deleteTempFile(inputPath);

      if (code !== 0) {
        deleteTempFile(outputPath);
        reject(new Error(`ffmpeg failed with code ${code}: ${errorOutput}`));
        return;
      }

      fs.readFile(outputPath, (err, data) => {
        deleteTempFile(outputPath);
        if (err) {
          reject(new Error(`Failed to read output video: ${err.message}`));
          return;
        }
        resolve(data);
      });
    });

    ffmpeg.on('error', (err) => {
      deleteTempFile(inputPath);
      deleteTempFile(outputPath);
      reject(err);
    });
  });
};

/**
 * Process video with optional cropping and upload to S3
 * @param {Buffer} videoBuffer - The video buffer
 * @param {string} folder - The S3 folder
 * @param {string} mimeType - The video mime type
 * @param {Object} cropOptions - Optional crop settings
 * @param {number} cropOptions.start_second - Seconds to trim from beginning
 * @param {number} cropOptions.end_second - Seconds to trim from end
 * @returns {Promise<string>} - The S3 URL
 */
const processAndUploadVideo = async (videoBuffer, folder, mimeType, cropOptions = {}) => {
  const { start_second, end_second } = cropOptions;
  const needsCropping = (start_second != null && start_second > 0) || (end_second != null && end_second > 0);

  let finalBuffer = videoBuffer;
  let finalMimeType = mimeType;

  if (needsCropping) {
    const startTrim = start_second || 0;
    const endTrim = end_second || 0;

    // Get video duration
    const duration = await getVideoDuration(videoBuffer);

    // Validate crop parameters
    if (startTrim >= duration) {
      throw { status: 400, message: `start_second (${startTrim}) must be less than video duration (${duration}s)` };
    }
    if (endTrim >= duration) {
      throw { status: 400, message: `end_second (${endTrim}) must be less than video duration (${duration}s)` };
    }
    if (startTrim + endTrim >= duration) {
      throw { status: 400, message: `start_second (${startTrim}) + end_second (${endTrim}) must be less than video duration (${duration}s)` };
    }

    // Crop the video
    finalBuffer = await cropVideo(videoBuffer, startTrim, endTrim, duration);
    finalMimeType = 'video/mp4'; // Re-encoded videos are always mp4
  }

  // Upload to S3
  const uniqueId = crypto.randomBytes(16).toString('hex');
  const extension = finalMimeType === 'video/mp4' ? '.mp4' : '.mp4'; // Always mp4 after re-encoding
  const key = `${folder}/videos/${uniqueId}${extension}`;

  const command = new PutObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET,
    Key: key,
    Body: finalBuffer,
    ContentType: finalMimeType,
  });

  await s3Client.send(command);

  return `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
};

/**
 * Upload a base64 encoded video to S3 with optional cropping
 * @param {string} base64String - The base64 encoded video string
 * @param {string} folder - The folder in S3 to upload to (default: 'games')
 * @param {Object} cropOptions - Optional crop settings
 * @param {number} cropOptions.start_second - Seconds to trim from beginning
 * @param {number} cropOptions.end_second - Seconds to trim from end
 * @returns {Promise<string>} - The S3 URL of the uploaded video
 */
const uploadBase64VideoToS3WithCrop = async (base64String, folder = 'games', cropOptions = {}) => {
  let base64Data = base64String;
  let mimeType = 'video/mp4';

  // Extract mime type and base64 data if it's a data URL
  if (base64String.startsWith('data:')) {
    const matches = base64String.match(/^data:([^;]+);base64,(.+)$/);
    if (matches) {
      mimeType = matches[1];
      base64Data = matches[2];
    }
  }

  const buffer = Buffer.from(base64Data, 'base64');
  return processAndUploadVideo(buffer, folder, mimeType, cropOptions);
};

/**
 * Multer middleware for audio file upload (pronunciation evaluation)
 * Accepts common audio formats and stores in memory
 */
const imageOnlyFilter = (_req, file, cb) => {
  const imageMimeTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp', 'image/gif', 'image/svg+xml'];
  if (imageMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only image files (JPEG, PNG, WebP, GIF, SVG) are allowed'), false);
  }
};

const uploadAudioChoiceWordImage = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageOnlyFilter,
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
}).single('image');

const createSceneUploadMiddleware = () => {
  return multer({
    storage: multer.memoryStorage(),
    fileFilter: imageOnlyFilter,
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB
    },
  }).fields([
    { name: 'scene_image', maxCount: 1 },
    { name: 'object_images', maxCount: 20 },
  ]);
};

const uploadScene = (req, res, next) => {
  const upload = createSceneUploadMiddleware();
  upload(req, res, next);
};

const uploadAudio = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const audioMimeTypes = [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/wave',
      'audio/x-wav',
      'audio/ogg',
      'audio/webm',
      'audio/aac',
      'audio/m4a',
      'audio/x-m4a',
      'audio/flac',
    ];

    if (audioMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files are allowed (MP3, WAV, OGG, WebM, AAC, M4A, FLAC)'), false);
    }
  },
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB limit (OpenAI's limit)
  },
}).single('audio');

module.exports = {
  uploadCourse,
  uploadCoverImage,
  uploadAudioChoiceWordImage,
  uploadScene,
  uploadAudio,
  uploadBase64ToS3,
  uploadBase64AudioToS3,
  uploadBase64VideoToS3,
  uploadBase64VideoToS3WithCrop,
  uploadBufferToS3,
  deleteS3ObjectByUrl,
  processBase64Images,
  processAndUploadVideo,
  getVideoDuration,
  isBase64Image,
  isBase64Audio,
  isBase64Video,
};
