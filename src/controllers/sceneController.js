const Scene = require('../models/Scene');
const { uploadBufferToS3 } = require('../middleware/upload');

// @desc    Create a scene
// @route   POST /api/scenes
// @access  Private/Admin
exports.createScene = async (req, res) => {
  try {
    // Parse statements from JSON string (multipart form)
    let statements;
    try {
      statements = JSON.parse(req.body.statements);
    } catch {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'statements must be a valid JSON array of strings',
        },
      });
    }

    if (!Array.isArray(statements) || statements.length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'statements must be a non-empty array of strings',
        },
      });
    }

    // Parse objects_data and drop_zones from JSON strings (multipart form)
    let objectsData;
    let dropZonesData;

    try {
      objectsData = JSON.parse(req.body.objects_data);
    } catch {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'objects_data must be a valid JSON array',
        },
      });
    }

    try {
      dropZonesData = JSON.parse(req.body.drop_zones);
    } catch {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'drop_zones must be a valid JSON array',
        },
      });
    }

    if (!Array.isArray(objectsData) || objectsData.length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'objects_data must be a non-empty array',
        },
      });
    }

    if (!Array.isArray(dropZonesData) || dropZonesData.length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'drop_zones must be a non-empty array',
        },
      });
    }

    // Validate scene_image file
    if (!req.files || !req.files['scene_image'] || req.files['scene_image'].length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'scene_image file is required',
        },
      });
    }

    // Validate object_images files
    if (!req.files['object_images'] || req.files['object_images'].length !== objectsData.length) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: `Expected ${objectsData.length} object_images files, got ${req.files['object_images'] ? req.files['object_images'].length : 0}`,
        },
      });
    }

    // Validate drop_zones coordinates
    for (let i = 0; i < dropZonesData.length; i++) {
      const dz = dropZonesData[i];
      const { object_index, x_min, y_min, x_max, y_max } = dz;

      if (object_index == null || x_min == null || y_min == null || x_max == null || y_max == null) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: `drop_zones[${i}] must have object_index, x_min, y_min, x_max, y_max`,
          },
        });
      }

      if (x_min < 0 || x_min > 1 || y_min < 0 || y_min > 1 || x_max < 0 || x_max > 1 || y_max < 0 || y_max > 1) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: `drop_zones[${i}] coordinates must be between 0.0 and 1.0`,
          },
        });
      }

      if (x_min >= x_max) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: `drop_zones[${i}]: x_min must be less than x_max`,
          },
        });
      }

      if (y_min >= y_max) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: `drop_zones[${i}]: y_min must be less than y_max`,
          },
        });
      }

      if (object_index < 0 || object_index >= objectsData.length) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: `drop_zones[${i}]: object_index ${object_index} is out of range`,
          },
        });
      }
    }

    // Upload scene background image to S3
    const sceneImageFile = req.files['scene_image'][0];
    const sceneImageUrl = await uploadBufferToS3(
      sceneImageFile.buffer,
      'scenes',
      sceneImageFile.mimetype,
      sceneImageFile.originalname
    );

    // Upload object images to S3 and build objects array
    const objects = [];
    for (let i = 0; i < objectsData.length; i++) {
      const objFile = req.files['object_images'][i];
      const objImageUrl = await uploadBufferToS3(
        objFile.buffer,
        'scenes/objects',
        objFile.mimetype,
        objFile.originalname
      );
      objects.push({
        name: objectsData[i].name,
        image_url: objImageUrl,
      });
    }

    // Create scene without drop_zones first to get auto-generated _ids for objects
    const scene = new Scene({
      statements,
      image_url: sceneImageUrl,
      objects,
    });
    await scene.save();

    // Map drop_zones object_index to actual object _ids
    const mappedDropZones = dropZonesData.map((dz) => ({
      object_id: scene.objects[dz.object_index]._id,
      x_min: dz.x_min,
      y_min: dz.y_min,
      x_max: dz.x_max,
      y_max: dz.y_max,
    }));

    scene.drop_zones = mappedDropZones;
    await scene.save();

    res.status(201).json({
      success: true,
      data: scene,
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
        message: 'Error creating scene',
        details: error.message,
      },
    });
  }
};

// @desc    Get all scenes (paginated)
// @route   GET /api/scenes
// @access  Private
exports.getScenes = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const offset = parseInt(req.query.offset) || 0;

    const scenes = await Scene.find({ isActive: true })
      .skip(offset)
      .limit(limit)
      .sort({ createdAt: -1 });

    const total = await Scene.countDocuments({ isActive: true });

    res.status(200).json({
      success: true,
      count: scenes.length,
      total,
      data: scenes,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching scenes',
        details: error.message,
      },
    });
  }
};

// @desc    Get single scene by ID
// @route   GET /api/scenes/:id
// @access  Private
exports.getScene = async (req, res) => {
  try {
    const scene = await Scene.findById(req.params.id);

    if (!scene || !scene.isActive) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Scene not found',
        },
      });
    }

    res.status(200).json({
      success: true,
      data: scene,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Scene not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error fetching scene',
        details: error.message,
      },
    });
  }
};

// @desc    Delete scene (soft delete)
// @route   DELETE /api/scenes/:id
// @access  Private/Admin
exports.deleteScene = async (req, res) => {
  try {
    const scene = await Scene.findById(req.params.id);

    if (!scene) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Scene not found',
        },
      });
    }

    scene.isActive = false;
    await scene.save();

    res.status(200).json({
      success: true,
      message: 'Scene deleted successfully',
      data: {},
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Scene not found',
        },
      });
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'SERVER_ERROR',
        message: 'Error deleting scene',
        details: error.message,
      },
    });
  }
};
