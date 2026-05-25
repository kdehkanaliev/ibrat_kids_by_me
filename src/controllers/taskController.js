const Task = require('../models/Task');
const { processBase64Images } = require('../middleware/upload');
const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');
const { tmpdir } = require('os');
const { promisify } = require('util');
const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

const unlink = promisify(fs.unlink);

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    })
  : null;

const PRONUNCIATION_MODEL = process.env.OPENAI_PRONUNCIATION_MODEL || 'gpt-audio';

const pronunciationEvaluationResponseFormat = {
  type: 'json_schema',
  json_schema: {
    name: 'pronunciation_evaluation',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['target_word', 'score', 'recognized_as', 'issues', 'tips', 'confidence', 'status'],
      properties: {
        target_word: {
          type: 'string',
        },
        score: {
          type: 'integer',
          minimum: 0,
          maximum: 100,
        },
        recognized_as: {
          type: 'string',
        },
        issues: {
          type: 'array',
          items: {
            type: 'string',
          },
        },
        tips: {
          type: 'array',
          items: {
            type: 'string',
          },
        },
        confidence: {
          type: 'number',
          minimum: 0,
          maximum: 1,
        },
        status: {
          type: 'string',
          enum: ['ok', 'unclear', 'unscorable'],
        },
      },
    },
  },
};

const getAudioExtension = (mimeType = '', originalName = '') => {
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

  return mimeToExtension[mimeType] || 'mp3';
};

const cleanupTempFiles = async (tempFilePaths) => {
  for (const filePath of tempFilePaths) {
    try {
      await unlink(filePath);
    } catch (cleanupError) {
      console.warn('Failed to delete temporary file:', cleanupError);
    }
  }

  tempFilePaths.clear();
};

const prepareAudioForOpenAI = async (audioBuffer, mimeType, originalName, tempFilePaths) => {
  const extension = getAudioExtension(mimeType, originalName);

  if (extension === 'mp3' || extension === 'wav') {
    return {
      buffer: audioBuffer,
      format: extension,
    };
  }

  if (!ffmpegPath) {
    throw new Error('ffmpeg binary is not available');
  }

  const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const inputPath = path.join(tmpdir(), `audio-input-${uniqueId}.${extension}`);
  const outputPath = path.join(tmpdir(), `audio-output-${uniqueId}.mp3`);

  tempFilePaths.add(inputPath);
  tempFilePaths.add(outputPath);

  fs.writeFileSync(inputPath, audioBuffer);

  await new Promise((resolve, reject) => {
    const ffmpeg = spawn(ffmpegPath, [
      '-y',
      '-i',
      inputPath,
      '-vn',
      '-acodec',
      'libmp3lame',
      '-ar',
      '44100',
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

  return {
    buffer: fs.readFileSync(outputPath),
    format: 'mp3',
  };
};

const extractMessageText = (content) => {
  if (typeof content === 'string') {
    return content;
  }

  if (!Array.isArray(content)) {
    return '';
  }

  return content
    .map((part) => {
      if (typeof part === 'string') {
        return part;
      }

      if (part && typeof part.text === 'string') {
        return part.text;
      }

      return '';
    })
    .join('\n')
    .trim();
};

const parsePronunciationEvaluation = async (responseText, targetWord) => {
  const candidates = [];
  const trimmedResponse = typeof responseText === 'string' ? responseText.trim() : '';

  if (trimmedResponse) {
    candidates.push(trimmedResponse);

    const fencedJsonMatch = trimmedResponse.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fencedJsonMatch && fencedJsonMatch[1]) {
      candidates.push(fencedJsonMatch[1].trim());
    }

    const jsonMatch = trimmedResponse.match(/\{[\s\S]*\}/);
    if (jsonMatch && jsonMatch[0]) {
      candidates.push(jsonMatch[0].trim());
    }
  }

  for (const candidate of [...new Set(candidates)]) {
    try {
      return JSON.parse(candidate);
    } catch (error) {
    }
  }

  if (!trimmedResponse) {
    throw new Error('Empty AI response');
  }

  const repairedResponse = await openai.chat.completions.create({
    model: 'gpt-4o-mini-2024-07-18',
    response_format: pronunciationEvaluationResponseFormat,
    messages: [
      {
        role: 'system',
        content: 'Convert the pronunciation evaluation into the required JSON object. Preserve the original meaning and uncertainty. Do not add extra text.',
      },
      {
        role: 'user',
        content: `Target word: "${targetWord}"\n\nPronunciation evaluation:\n${trimmedResponse}`,
      },
    ],
  });

  const repairedText = extractMessageText(repairedResponse.choices[0]?.message?.content);

  return JSON.parse(repairedText);
};

const shuffleArray = (arr = []) => {
  const array = [...arr];
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
};

const shuffleTaskWords = (task, shouldShuffle = true) => {
  if (!shouldShuffle || !task.words) return;

  // Shuffle the words array for display, but preserve the correct sequence
  task.words = shuffleArray(task.words);
};

// @desc    Get all tasks with filters
// @route   GET /api/tasks
// @access  Private
exports.getTasks = async (req, res) => {
  try {
    const { type, level, difficulty } = req.query;

    const query = { isActive: true };

    if (type) {
      query.type = type;
    }

    if (level) {
      query.level = parseInt(level);
    }

    if (difficulty) {
      query.difficulty = difficulty;
    }

    const tasks = await Task.find(query)
      .populate('relatedLetters', 'letter letter_sound')
      .populate('relatedCourse', 'title level')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: tasks.length,
      data: tasks,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching tasks',
        details: error.message,
      },
    });
  }
};

// @desc    Get single task by ID
// @route   GET /api/tasks/:id
// @access  Private
exports.getTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id)
      .populate('relatedLetters', 'letter letter_sound')
      .populate('relatedCourse', 'title level')
      .lean();

    if (!task) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Task not found' },
      });
    }

    // Shuffle words for display
    const shouldShuffle = req.query.shuffle !== 'false';
    shuffleTaskWords(task, shouldShuffle);

    res.status(200).json({
      success: true,
      data: task,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Task not found' },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching task',
        details: error.message,
      },
    });
  }
};

// @desc    Get random task
// @route   GET /api/tasks/random
// @access  Private
exports.getRandomTask = async (req, res) => {
  try {
    const { type, level, difficulty } = req.query;

    const query = { isActive: true };
    if (type) query.type = type;
    if (level) query.level = parseInt(level);
    if (difficulty) query.difficulty = difficulty;

    const tasks = await Task.aggregate([
      { $match: query },
      { $sample: { size: 1 } },
    ]);

    if (!tasks.length) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'No tasks found' },
      });
    }

    const task = tasks[0];

    // Shuffle words for display
    shuffleTaskWords(task, true);

    res.status(200).json({
      success: true,
      data: task,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching random task',
        details: error.message,
      },
    });
  }
};

// @desc    Create new task
// @route   POST /api/tasks
// @access  Private/Admin
exports.createTask = async (req, res) => {
  try {
    // Process base64 images in content and upload to S3
    const processedBody = await processBase64Images(req.body, 'tasks');

    // Set createdBy to the authenticated user
    if (req.user && req.user.id) {
      processedBody.createdBy = req.user.id;
    }

    const task = await Task.create(processedBody);

    res.status(201).json({
      success: true,
      data: task,
    });
  } catch (error) {
    console.log(error);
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
        message: 'Error creating task',
        details: error.message,
      },
    });
  }
};

// @desc    Update task
// @route   PUT /api/tasks/:id
// @access  Private/Admin
exports.updateTask = async (req, res) => {
  try {
    let task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Task not found',
        },
      });
    }

    // Process base64 images in content and upload to S3
    const processedBody = await processBase64Images(req.body, 'tasks');

    task = await Task.findByIdAndUpdate(req.params.id, processedBody, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      data: task,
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
          message: 'Task not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error updating task',
        details: error.message,
      },
    });
  }
};

// @desc    Delete task (soft delete)
// @route   DELETE /api/tasks/:id
// @access  Private/Admin
exports.deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Task not found',
        },
      });
    }

    task.isActive = false;
    await task.save();

    res.status(200).json({
      success: true,
      message: 'Task deleted successfully',
      data: {},
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Task not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error deleting task',
        details: error.message,
      },
    });
  }
};

// @desc    Evaluate pronunciation
// @route   POST /api/tasks/evaluate-pronunciation
// @access  Private
exports.evaluatePronunciation = async (req, res) => {
  const tempFilePaths = new Set();

  try {
    // Check if audio file was uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Audio file is required',
        },
      });
    }

    // Check if target word was provided
    const { word } = req.body;
    if (!word || typeof word !== 'string' || word.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Target word is required',
        },
      });
    }

    if (!openai) {
      return res.status(500).json({
        success: false,
        error: {
          code: 'CONFIG_ERROR',
          message: 'OpenAI API key is not configured',
        },
      });
    }

    const targetWord = word.trim();
    const audioBuffer = req.file.buffer;
    const mimeType = req.file.mimetype;
    const originalName = req.file.originalname || '';

    // Read evaluation prompt
    const evaluationPrompt = fs.readFileSync(
      path.join(process.cwd(), 'evaluation_prompt.txt'),
      'utf8'
    );
    const preparedAudio = await prepareAudioForOpenAI(
      audioBuffer,
      mimeType,
      originalName,
      tempFilePaths
    );

    const response = await openai.chat.completions.create({
      model: PRONUNCIATION_MODEL,
      modalities: ['text'],
      messages: [
        {
          role: 'system',
          content: evaluationPrompt,
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Target word: "${targetWord}"\n\nPlease evaluate the pronunciation of the uploaded audio.`,
            },
            {
              type: 'input_audio',
              input_audio: {
                data: preparedAudio.buffer.toString('base64'),
                format: preparedAudio.format,
              },
            },
          ],
        },
      ],
    });

    await cleanupTempFiles(tempFilePaths);

    const responseText = extractMessageText(response.choices[0]?.message?.content);

    let evaluation;
    try {
      evaluation = await parsePronunciationEvaluation(responseText, targetWord);
    } catch (parseError) {
      return res.status(500).json({
        success: false,
        error: {
          code: 'PARSE_ERROR',
          message: 'Failed to parse AI response',
          details: responseText,
        },
      });
    }

    res.status(200).json({
      success: true,
      data: evaluation,
    });
  } catch (error) {
    await cleanupTempFiles(tempFilePaths);

    console.error('Error evaluating pronunciation:', error);

    if (error.code === 'ENOENT' && error.path && error.path.includes('evaluation_prompt.txt')) {
      return res.status(500).json({
        success: false,
        error: {
          code: 'CONFIG_ERROR',
          message: 'Evaluation prompt file not found',
          details: error.message,
        },
      });
    }

    if (error.status === 401 || error.code === 'invalid_api_key') {
      return res.status(500).json({
        success: false,
        error: {
          code: 'API_ERROR',
          message: 'Invalid OpenAI API key',
          details: error.message,
        },
      });
    }

    if (error.code === 'model_not_found') {
      return res.status(500).json({
        success: false,
        error: {
          code: 'API_ERROR',
          message: `OpenAI pronunciation model '${PRONUNCIATION_MODEL}' is not available`,
          details: error.message,
        },
      });
    }

    if (error.status === 429 || error.code === 'insufficient_quota') {
      return res.status(500).json({
        success: false,
        error: {
          code: 'API_ERROR',
          message: 'OpenAI API quota exceeded',
          details: error.message,
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error processing pronunciation evaluation',
        details: error.message,
      },
    });
  }
};
