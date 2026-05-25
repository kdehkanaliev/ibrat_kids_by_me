const fs = require('fs');
const path = require('path');
const { tmpdir } = require('os');
const { promisify } = require('util');
const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

const unlink = promisify(fs.unlink);
const SAMPLE_RATE = 16000;
const CORRECT_SCORE_THRESHOLD = 0.45;

let voskModule = null;
let voskModel = null;

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]|_/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getLevenshteinDistance(left, right) {
  const rows = left.length + 1;
  const columns = right.length + 1;
  const distances = Array.from({ length: rows }, () => Array(columns).fill(0));

  for (let row = 0; row < rows; row += 1) {
    distances[row][0] = row;
  }

  for (let column = 0; column < columns; column += 1) {
    distances[0][column] = column;
  }

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;

      distances[row][column] = Math.min(
        distances[row - 1][column] + 1,
        distances[row][column - 1] + 1,
        distances[row - 1][column - 1] + cost,
      );
    }
  }

  return distances[left.length][right.length];
}

function getSimilarityScore(left, right) {
  if (!left && !right) {
    return 1;
  }

  if (!left || !right) {
    return 0;
  }

  return Math.max(
    0,
    1 - getLevenshteinDistance(left, right) / Math.max(left.length, right.length),
  );
}

function scoreTranscript(targetWord, transcript) {
  const normalizedTarget = normalizeText(targetWord);
  const normalizedTranscript = normalizeText(transcript);
  const words = normalizedTranscript.split(' ').filter(Boolean);
  const scores = [
    getSimilarityScore(normalizedTarget, normalizedTranscript),
    ...words.map((word) => getSimilarityScore(normalizedTarget, word)),
  ];
  const score = Math.max(...scores, 0);

  return {
    normalizedTarget,
    normalizedTranscript,
    score,
    isCorrect: score >= CORRECT_SCORE_THRESHOLD,
  };
}

function getVoskModelPath() {
  return (
    process.env.VOSK_MODEL_PATH ||
    path.join(process.cwd(), 'models', 'vosk-model-small-en-us-0.15')
  );
}

function loadVoskModel() {
  if (voskModel) {
    return voskModel;
  }

  const modelPath = getVoskModelPath();

  if (!fs.existsSync(modelPath)) {
    const error = new Error(`Vosk model not found at ${modelPath}`);
    error.code = 'VOSK_MODEL_NOT_FOUND';
    throw error;
  }

  try {
    if (!voskModule) {
      // Lazy require keeps the rest of the app bootable when Vosk is not installed.
      voskModule = require('vosk');
      voskModule.setLogLevel(Number(process.env.VOSK_LOG_LEVEL || 0));
    }

    voskModel = new voskModule.Model(modelPath);
    return voskModel;
  } catch (error) {
    error.code = error.code || 'VOSK_LOAD_ERROR';
    throw error;
  }
}

async function cleanupTempFiles(tempFilePaths) {
  for (const filePath of tempFilePaths) {
    try {
      if (fs.existsSync(filePath)) {
        await unlink(filePath);
      }
    } catch (cleanupError) {
      console.warn('Failed to delete temporary file:', cleanupError);
    }
  }

  tempFilePaths.clear();
}

function getAudioExtension(mimeType = '', originalName = '') {
  const originalExtension = path.extname(originalName).replace('.', '').toLowerCase();

  if (originalExtension) {
    return originalExtension;
  }

  const mimeToExtension = {
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/wave': 'wav',
    'audio/x-wav': 'wav',
    'audio/ogg': 'ogg',
    'audio/webm': 'webm',
    'audio/aac': 'aac',
    'audio/m4a': 'm4a',
    'audio/x-m4a': 'm4a',
    'audio/mp4': 'm4a',
    'audio/flac': 'flac',
  };

  return mimeToExtension[mimeType] || 'webm';
}

async function convertAudioToPcm(audioBuffer, mimeType, originalName) {
  if (!ffmpegPath) {
    throw new Error('ffmpeg binary is not available');
  }

  const tempFilePaths = new Set();
  const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const extension = getAudioExtension(mimeType, originalName);
  const inputPath = path.join(tmpdir(), `vosk-input-${uniqueId}.${extension}`);
  const outputPath = path.join(tmpdir(), `vosk-output-${uniqueId}.pcm`);

  tempFilePaths.add(inputPath);
  tempFilePaths.add(outputPath);

  try {
    fs.writeFileSync(inputPath, audioBuffer);

    await new Promise((resolve, reject) => {
      const ffmpeg = spawn(ffmpegPath, [
        '-y',
        '-i',
        inputPath,
        '-vn',
        '-f',
        's16le',
        '-acodec',
        'pcm_s16le',
        '-ar',
        String(SAMPLE_RATE),
        '-ac',
        '1',
        outputPath,
      ]);

      let errorOutput = '';

      ffmpeg.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });

      ffmpeg.on('close', (code) => {
        if (code === 0) {
          resolve();
          return;
        }

        reject(new Error(`ffmpeg failed with code ${code}: ${errorOutput}`));
      });

      ffmpeg.on('error', (error) => {
        reject(error);
      });
    });

    return fs.readFileSync(outputPath);
  } finally {
    await cleanupTempFiles(tempFilePaths);
  }
}

function recognizePcm(pcmBuffer) {
  const model = loadVoskModel();
  const recognizer = new voskModule.Recognizer({ model, sampleRate: SAMPLE_RATE });

  try {
    recognizer.acceptWaveform(pcmBuffer);
    const result = recognizer.finalResult();

    return normalizeText(result && result.text ? result.text : '');
  } finally {
    recognizer.free();
  }
}

function buildEvaluation(targetWord, transcript) {
  const { normalizedTarget, normalizedTranscript, score, isCorrect } =
    scoreTranscript(targetWord, transcript);
  const numericScore = Math.round(score * 100);

  return {
    target_word: normalizedTarget,
    score: numericScore,
    recognized_as: normalizedTranscript,
    issues: isCorrect
      ? []
      : ['Recognized speech did not closely match the target word'],
    tips: isCorrect
      ? []
      : ['Say the word clearly and try again'],
    confidence: Number(score.toFixed(2)),
    status: normalizedTranscript ? (isCorrect ? 'ok' : 'unclear') : 'unscorable',
    correct: isCorrect,
  };
}

async function evaluatePronunciation({ targetWord, audioBuffer, mimeType, originalName }) {
  const pcmBuffer = await convertAudioToPcm(audioBuffer, mimeType, originalName);
  const transcript = recognizePcm(pcmBuffer);

  return buildEvaluation(targetWord, transcript);
}

module.exports = {
  evaluatePronunciation,
  normalizeText,
  scoreTranscript,
};
