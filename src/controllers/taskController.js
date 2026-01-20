const Task = require('../models/Task');
const { processBase64Images } = require('../middleware/upload');
const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');
const { tmpdir } = require('os');
const { promisify } = require('util');

const unlink = promisify(fs.unlink);

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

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
  let tempFilePath = null;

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

    const targetWord = word.trim();
    const audioBuffer = req.file.buffer;
    const mimeType = req.file.mimetype;

    // Create temporary file
    const tempDir = tmpdir();
    const extension = mimeType.split('/')[1] || 'mp3';
    const tempFileName = `audio-${Date.now()}-${Math.random().toString(36).substring(7)}.${extension}`;
    tempFilePath = path.join(tempDir, tempFileName);

    fs.writeFileSync(tempFilePath, audioBuffer);

    // Read evaluation prompt
    const evaluationPrompt = fs.readFileSync(
      path.join(process.cwd(), 'evaluation_prompt.txt'),
      'utf8'
    );

    // Call OpenAI API with audio model
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini-audio-preview-2024-12-17',
      modalities: ['text', 'audio'],
      audio: { voice: 'alloy', format: 'wav' },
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
                data: audioBuffer.toString('base64'),
                format: extension === 'wav' ? 'wav' : 'mp3',
              },
            },
          ],
        },
      ],
    });

    // Clean up temp file
    if (tempFilePath) {
      try {
        await unlink(tempFilePath);
      } catch (cleanupError) {
        console.warn('Failed to delete temporary file:', cleanupError);
      }
    }

    const responseText = response.choices[0]?.message?.content || '';

    // Parse JSON response
    let evaluation;
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        evaluation = JSON.parse(jsonMatch[0]);
      } else {
        evaluation = JSON.parse(responseText);
      }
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
    // Clean up temp file in case of error
    if (tempFilePath) {
      try {
        await unlink(tempFilePath);
      } catch (cleanupError) {
        console.warn('Failed to delete temporary file:', cleanupError);
      }
    }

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
