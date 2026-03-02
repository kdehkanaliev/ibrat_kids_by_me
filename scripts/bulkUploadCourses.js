#!/usr/bin/env node

/**
 * Bulk upload courses from a JSON file.
 *
 * Usage:
 *   node scripts/bulkUploadCourses.js <path-to-json>
 *
 * The JSON file should be an array of course objects.
 * Local file paths in video_url / introduction_video fields
 * will be read from disk and uploaded to S3.
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { uploadBufferToS3, processAndUploadVideo } = require('../src/middleware/upload');
const Course = require('../src/models/Course');

const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.wmv': 'video/x-ms-wmv',
  '.webm': 'video/webm',
  '.mpeg': 'video/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

const isLocalPath = (str) => {
  if (!str || typeof str !== 'string') return false;
  return str.startsWith('/') || str.startsWith('./') || str.startsWith('../');
};

const getMimeType = (filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
};

const isVideoMime = (mime) => mime.startsWith('video/');
const isImageMime = (mime) => mime.startsWith('image/');

/**
 * Upload a local file to S3. Videos go through processAndUploadVideo,
 * images go through uploadBufferToS3.
 */
const uploadLocalFile = async (filePath, folder) => {
  const resolved = path.resolve(filePath);

  if (!fs.existsSync(resolved)) {
    throw new Error(`File not found: ${resolved}`);
  }

  const buffer = fs.readFileSync(resolved);
  const mime = getMimeType(resolved);

  if (isVideoMime(mime)) {
    return processAndUploadVideo(buffer, folder, mime);
  }

  if (isImageMime(mime)) {
    return uploadBufferToS3(buffer, `${folder}/images`, mime, path.basename(resolved));
  }

  // Fallback — upload as-is
  return uploadBufferToS3(buffer, folder, mime, path.basename(resolved));
};

/**
 * Process a single course object: upload all local files, then create in DB.
 */
const processCourse = async (courseData, index) => {
  const label = `Course ${index + 1} ("${courseData.title}")`;
  console.log(`\n--- ${label} ---`);

  // Upload thumbnail
  if (isLocalPath(courseData.thumbnail)) {
    console.log(`  Uploading thumbnail...`);
    courseData.thumbnail = await uploadLocalFile(courseData.thumbnail, 'courses');
  }

  // Upload title_text_image
  if (isLocalPath(courseData.title_text_image)) {
    console.log(`  Uploading title_text_image...`);
    courseData.title_text_image = await uploadLocalFile(courseData.title_text_image, 'courses');
  }

  // Upload introduction_video
  if (isLocalPath(courseData.introduction_video)) {
    console.log(`  Uploading introduction_video...`);
    courseData.introduction_video = await uploadLocalFile(courseData.introduction_video, 'courses');
  }

  // Upload background_image
  if (isLocalPath(courseData.background_image)) {
    console.log(`  Uploading background_image...`);
    courseData.background_image = await uploadLocalFile(courseData.background_image, 'courses');
  }

  // Upload course_videos
  if (courseData.course_videos && courseData.course_videos.length > 0) {
    for (let i = 0; i < courseData.course_videos.length; i++) {
      const video = courseData.course_videos[i];
      if (isLocalPath(video.video_url)) {
        console.log(`  Uploading course_video [${i + 1}/${courseData.course_videos.length}] "${video.title}"...`);
        video.video_url = await uploadLocalFile(video.video_url, 'courses');
      }
    }
  }

  // Create course in DB
  console.log(`  Creating course in database...`);
  const course = await Course.create(courseData);
  console.log(`  Created: ${course._id}`);

  return course;
};

const main = async () => {
  const jsonPath = process.argv[2];

  if (!jsonPath) {
    console.error('Usage: node scripts/bulkUploadCourses.js <path-to-json>');
    process.exit(1);
  }

  const resolved = path.resolve(jsonPath);
  if (!fs.existsSync(resolved)) {
    console.error(`File not found: ${resolved}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(resolved, 'utf-8');
  const courses = JSON.parse(raw);

  if (!Array.isArray(courses)) {
    console.error('JSON must be an array of course objects');
    process.exit(1);
  }

  // Connect to MongoDB
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected.');

  console.log(`\nProcessing ${courses.length} course(s)...\n`);

  const results = { success: 0, failed: 0, errors: [] };

  for (let i = 0; i < courses.length; i++) {
    try {
      await processCourse(courses[i], i);
      results.success++;
    } catch (err) {
      results.failed++;
      results.errors.push({ index: i, title: courses[i].title, error: err.message });
      console.error(`  FAILED: ${err.message}`);
    }
  }

  console.log('\n========== SUMMARY ==========');
  console.log(`Total:   ${courses.length}`);
  console.log(`Success: ${results.success}`);
  console.log(`Failed:  ${results.failed}`);

  if (results.errors.length > 0) {
    console.log('\nErrors:');
    results.errors.forEach((e) => {
      console.log(`  [${e.index}] "${e.title}": ${e.error}`);
    });
  }

  await mongoose.disconnect();
  console.log('\nDone.');
  process.exit(0);
};

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
