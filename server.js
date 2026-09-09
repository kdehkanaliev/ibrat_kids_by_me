require("dotenv").config();

const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoSanitize = require("express-mongo-sanitize");
const connectDB = require("./src/config/database");
const { connectRedis, disconnectRedis } = require("./src/config/redis");
const { errorHandler, notFound } = require("./src/middleware/errorHandler");
const { protect, adminOnly } = require("./src/middleware/auth");
const {
  uploadAudio,
  uploadAudioChoiceWordImage,
} = require("./src/middleware/upload");

const userRoutes = require("./src/routes/userRoutes");
const revenuecatRoutes = require("./src/routes/revenuecatRoutes");
const gameRoutes = require("./src/routes/gameRoutes");
const progressRoutes = require("./src/routes/progressRoutes");
const letterRoutes = require("./src/routes/letterRoutes");
const courseRoutes = require("./src/routes/courseRoutes");
const avatarRoutes = require("./src/routes/avatarRoutes");
const taskRoutes = require("./src/routes/taskRoutes");
const colorRoutes = require("./src/routes/colorRoutes");
const coloringBookRoutes = require("./src/routes/coloringBookRoutes");
const gameTypeRoutes = require("./src/routes/gameTypeRoutes");
const sceneRoutes = require("./src/routes/sceneRoutes");
const clickRoutes = require("./src/routes/clickRoutes");
const carRouter = require("./src/routes/cargame.route");

const app = express();

// Connect to databases
connectDB();
connectRedis().catch((err) => {
  console.error("Failed to connect to Redis:", err);
  console.error("Star system will not work without Redis connection");
});

app.use(
  helmet({
    crossOriginOpenerPolicy: {
      policy: "same-origin-allow-popups",
    },
    contentSecurityPolicy: {
      directives: {
        "script-src": [
          "'self'",
          "https://accounts.google.com",
          "https://apis.google.com",
          "https://appleid.cdn-apple.com",
          "https://www.gstatic.com",
        ],
        "frame-src": [
          "'self'",
          "https://accounts.google.com",
          "https://apis.google.com",
          "https://appleid.apple.com",
          "https://www.google.com",
          "https://*.firebaseapp.com",
        ],
        "connect-src": [
          "'self'",
          "https://accounts.google.com",
          "https://apis.google.com",
          "https://appleid.apple.com",
          "https://*.googleapis.com",
          "https://identitytoolkit.googleapis.com",
          "https://securetoken.googleapis.com",
          "https://firebaseinstallations.googleapis.com",
          "https://www.googleapis.com",
          "https://www.gstatic.com",
          "https://*.firebaseapp.com",
        ],
        "img-src": [
          "'self'",
          "data:",
          "blob:",
          "https://*.googleusercontent.com",
          "https://www.gstatic.com",
          "https://ibrat-kids-new.s3.eu-north-1.amazonaws.com",
        ],
        "media-src": ["'self'", "data:", "blob:"],
      },
    },
  }),
);
app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use(mongoSanitize());

const swaggerUi = require("swagger-ui-express");
const swaggerJsdoc = require("swagger-jsdoc");

const { Socket } = require("./src/services/socket.service");
const authRoutes = require("./src/routes/authRoutes");
const swaggerOpts = {
  definition: {
    openapi: "3.0.0",
    info: { title: "Koko API definition", version: "1.0.0" },
    components: {
      schemas: {
        User: {
          type: "object",
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            email: { type: "string", format: "email" },
            age: { type: "integer" },
            totalScore: { type: "integer" },
            level: { type: "integer" },
            isAdmin: { type: "boolean" },
            guest: { type: "boolean" },
            avatar: { type: "object", nullable: true },
          },
        },
        Avatar: {
          type: "object",
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            imageUrl: { type: "string", format: "uri" },
            pre_defined: { type: "boolean" },
            createdBy: { type: "string" },
            isActive: { type: "boolean" },
            createdAt: { type: "string", format: "date-time" },
          },
        },
        Course: {
          type: "object",
          properties: {
            id: { type: "string" },
            title: { type: "string" },
            title_text_image: { type: "string", format: "uri" },
            background_image: { type: "string", format: "uri" },
            thumbnail: { type: "string", format: "uri" },
            description: { type: "string" },
            level: { type: "integer" },
            difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
            duration: { type: "integer" },
            introduction_text: { type: "string" },
            introduction_video: { type: "string", format: "uri" },
            course_videos: { type: "array", items: { type: "object" } },
            games: { type: "array", items: { type: "string" } },
            isActive: { type: "boolean" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        Game: {
          type: "object",
          properties: {
            id: { type: "string" },
            type: {
              type: "string",
              enum: [
                "word_builder",
                "multiple_choice",
                "drag_drop",
                "matching",
                "fill_blank",
              ],
            },
            difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
            content: { type: "object" },
            correctAnswer: { type: "string" },
            explanation: { type: "string" },
            isActive: { type: "boolean" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        Letter: {
          type: "object",
          properties: {
            id: { type: "string" },
            letter: { type: "string", maxLength: 1 },
            letter_sound: { type: "string", format: "uri" },
            letter_video: { type: "string", format: "uri" },
            words: { type: "array", items: { type: "object" } },
            games: { type: "array", items: { type: "string" } },
            isActive: { type: "boolean" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        Progress: {
          type: "object",
          properties: {
            id: { type: "string" },
            userId: { type: "string" },
            gameId: { type: "string" },
            score: { type: "integer", minimum: 0 },
            timeSpent: { type: "integer", minimum: 0 },
            userAnswer: { type: "string" },
            isCorrect: { type: "boolean" },
            completed: { type: "boolean" },
            attempts: { type: "integer", minimum: 1 },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        Task: {
          type: "object",
          properties: {
            id: { type: "string" },
            type: {
              type: "string",
              enum: ["assemble_sentence"],
              description: "Type of task",
            },
            title: { type: "string", description: "Task title" },
            description: {
              type: "string",
              description: "Task description",
            },
            level: {
              type: "integer",
              minimum: 1,
              maximum: 10,
              description: "Learning level",
            },
            difficulty: {
              type: "string",
              enum: ["easy", "medium", "hard"],
              description: "Task difficulty",
            },
            resultSentence: {
              type: "string",
              description: "The correct complete sentence",
            },
            finalSentenceAudio: {
              type: "string",
              format: "uri",
              description: "S3 URL for complete sentence audio",
            },
            words: {
              type: "array",
              description: "Array of word objects for assembly",
              items: {
                type: "object",
                properties: {
                  word: { type: "string", description: "Word text" },
                  audio: {
                    type: "string",
                    format: "uri",
                    description: "S3 URL for word audio",
                  },
                  order: {
                    type: "integer",
                    description: "Word position in correct sequence",
                  },
                },
              },
            },
            correctSequence: {
              type: "array",
              items: { type: "integer" },
              description: "Array of order numbers showing correct sequence",
            },
            video: {
              type: "string",
              format: "uri",
              description: "S3 URL for instructional video",
            },
            audio: {
              type: "string",
              format: "uri",
              description: "S3 URL for additional audio",
            },
            points: {
              type: "integer",
              minimum: 1,
              description: "Points awarded for completion",
            },
            timeLimit: {
              type: "integer",
              minimum: 1,
              description: "Time limit in seconds",
            },
            relatedLetters: {
              type: "array",
              items: { type: "string" },
              description: "Related letter IDs",
            },
            relatedCourse: {
              type: "string",
              description: "Related course ID",
            },
            isActive: { type: "boolean", description: "Task active status" },
            createdBy: {
              type: "string",
              description: "User who created the task",
            },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        Color: {
          type: "object",
          properties: {
            id: { type: "string", description: "Color ID" },
            name: { type: "string", description: "Color name in English" },
            hexCode: {
              type: "string",
              pattern: "^#[0-9A-F]{6}$",
              description: "Hex color code (e.g., #FF5733)",
            },
            audio: {
              type: "string",
              format: "uri",
              description: "S3 URL for color name pronunciation",
            },
            isActive: { type: "boolean", description: "Color active status" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        ColoringBook: {
          type: "object",
          properties: {
            id: { type: "string", description: "Coloring book ID" },
            name: {
              type: "string",
              description: "Object/scene name (e.g., Lion, Tree)",
            },
            svgImage: {
              type: "string",
              format: "uri",
              description: "S3 URL to SVG file with defined regions/paths",
            },
            finalResultAudio: {
              type: "string",
              format: "uri",
              description: "S3 URL for object name pronunciation",
            },
            theme: {
              type: "string",
              enum: [
                "animals",
                "nature",
                "objects",
                "vehicles",
                "food",
                "people",
                "buildings",
                "toys",
                "other",
              ],
              description: "Category/theme",
            },
            thumbnail: {
              type: "string",
              format: "uri",
              description: "S3 URL for preview thumbnail",
            },
            isActive: {
              type: "boolean",
              description: "Coloring book active status",
            },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        Scene: {
          type: "object",
          properties: {
            id: { type: "string", description: "Scene ID" },
            image_url: {
              type: "string",
              format: "uri",
              description: "S3 URL of scene background image",
            },
            objects: {
              type: "array",
              description: "Draggable objects in the scene",
              items: {
                type: "object",
                properties: {
                  id: { type: "string", description: "Object ID" },
                  name: { type: "string", description: "Object name" },
                  statement: {
                    type: "string",
                    description:
                      "Instruction for this object (e.g. 'Place the cat on the chair')",
                  },
                  image_url: {
                    type: "string",
                    format: "uri",
                    description: "S3 URL of object image",
                  },
                },
              },
            },
            drop_zones: {
              type: "array",
              description: "Drop zones with normalized coordinates",
              items: {
                type: "object",
                properties: {
                  object_id: {
                    type: "string",
                    description: "ID of the target object",
                  },
                  x_min: {
                    type: "number",
                    description: "Left boundary (0.0-1.0)",
                  },
                  y_min: {
                    type: "number",
                    description: "Top boundary (0.0-1.0)",
                  },
                  x_max: {
                    type: "number",
                    description: "Right boundary (0.0-1.0)",
                  },
                  y_max: {
                    type: "number",
                    description: "Bottom boundary (0.0-1.0)",
                  },
                },
              },
            },
            isActive: { type: "boolean", description: "Scene active status" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
      },
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
  },
  apis: ["./src/routes/*.js"],
};
const swaggerSpec = swaggerJsdoc(swaggerOpts);
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: "*",
  },
});

// Make io globally accessible for controllers and other services
global.io = io;

require("./src/sockets/chat.socket")(io);
require("./src/sockets/audioTest.socket")(io);
require("./src/sockets/audioChoice.socket")(io);

app.use("/auth", authRoutes);
app.use("/api", carRouter);
app.use("/api", require("./src/routes/rocketgame.route"));
app.use("/api/users", userRoutes);
app.use("/api/v1/webhooks", revenuecatRoutes);
app.use("/api/games", gameRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/letters", letterRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/avatars", avatarRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/colors", colorRoutes);
app.use("/api/coloring-books", coloringBookRoutes);
app.use("/api/game-types", gameTypeRoutes);
app.use("/api/stats", require("./src/routes/statsRoutes"));
app.use("/api/scenes", sceneRoutes);
app.use("/api/payments", clickRoutes);
app.use(
  "/chain-test",
  express.static(path.join(__dirname, "public/chain-test")),
);
app.use(
  "/audio-test",
  express.static(path.join(__dirname, "public/audio-test")),
);
app.use(
  "/audio-choice-rest",
  express.static(path.join(__dirname, "public/audio-choice-rest")),
);
app.use(
  "/game-type-cover",
  express.static(path.join(__dirname, "public/game-type-cover")),
);
app.use(
  "/pronunciation-test",
  express.static(path.join(__dirname, "public/pronunciation-test")),
);
app.use(
  "/social-auth-test",
  express.static(path.join(__dirname, "public/social-auth-test")),
);
app.use(
  "/firebase-auth-test",
  express.static(path.join(__dirname, "public/firebase-auth-test")),
);

const gameService = require("./src/services/game.service");
const gameController = require("./src/controllers/game.controller");
const User = require("./src/models/User");

app.post("/game/play", protect, gameController.playRound);
app.post("/game/reset", protect, gameController.resetGame);
app.post(
  "/game/audio-choice/start",
  protect,
  gameController.startAudioChoiceGame,
);
app.post(
  "/game/audio-choice/select",
  protect,
  gameController.selectAudioChoiceWord,
);
app.get(
  "/game/audio-choice/state",
  protect,
  gameController.getAudioChoiceState,
);
app.post(
  "/game/audio-choice/stop",
  protect,
  gameController.stopAudioChoiceGame,
);
app.put(
  "/game/audio-choice/word-image",
  protect,
  adminOnly,
  uploadAudioChoiceWordImage,
  gameController.uploadAudioChoiceWordImage,
);
app.put(
  "/game/audio-choice/word-audio",
  protect,
  adminOnly,
  uploadAudio,
  gameController.uploadAudioChoiceWordAudio,
);

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is running",
    timestamp: new Date().toISOString(),
  });
});

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Educational Games Platform API",
    version: "1.0.0",
    endpoints: {
      users: "/api/users",
      games: "/api/games",
      progress: "/api/progress",
      letters: "/api/letters",
      courses: "/api/courses",
      avatars: "/api/avatars",
      tasks: "/api/tasks",
      scenes: "/api/scenes",
      health: "/health",
    },
  });
});

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // 🎮 PLAY
  socket.on("play", async (data) => {
    try {
      const sessionId = data?.sessionId || socket.id;
      const result = await gameService.playRound({
        ...data,
        sessionId: sessionId,
        sessionKey: gameService.createSessionKey(
          "socket",
          sessionId,
          sessionId,
        ),
      });

      socket.emit("result", {
        success: true,
        data: result,
      });
    } catch (err) {
      socket.emit("error", {
        message: err.message,
      });
    }
  });

  // 🔄 RESET
  socket.on("reset", async (data) => {
    const sessionId = data?.sessionId || socket.id;
    const result = await gameService.resetGame({
      sessionId: sessionId,
      sessionKey: gameService.createSessionKey("socket", sessionId, sessionId),
    });

    socket.emit("reset", {
      message: "Game reset",
      success: true,
      data: result,
    });
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const server = httpServer.listen(PORT, () => {
  console.log(
    `Server running in ${
      process.env.NODE_ENV || "development"
    } mode on port ${PORT}`,
  );
});

process.on("unhandledRejection", (err, promise) => {
  console.log(`Error: ${err.message}`);
  server.close(async () => {
    await disconnectRedis();
    process.exit(1);
  });
});

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log("SIGTERM signal received: closing HTTP server");
  server.close(async () => {
    console.log("HTTP server closed");
    await disconnectRedis();
    process.exit(0);
  });
});

process.on("SIGINT", async () => {
  console.log("SIGINT signal received: closing HTTP server");
  server.close(async () => {
    console.log("HTTP server closed");
    await disconnectRedis();
    process.exit(0);
  });
});

module.exports = app;
