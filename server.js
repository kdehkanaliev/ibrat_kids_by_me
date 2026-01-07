require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoSanitize = require("express-mongo-sanitize");
const connectDB = require("./src/config/database");
const { errorHandler, notFound } = require("./src/middleware/errorHandler");

const userRoutes = require("./src/routes/userRoutes");
const gameRoutes = require("./src/routes/gameRoutes");
const progressRoutes = require("./src/routes/progressRoutes");
const letterRoutes = require("./src/routes/letterRoutes");
const courseRoutes = require("./src/routes/courseRoutes");
const avatarRoutes = require("./src/routes/avatarRoutes");

const app = express();

connectDB();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use(mongoSanitize());

// Swagger
const swaggerUi = require("swagger-ui-express");
const swaggerJsdoc = require("swagger-jsdoc");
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

app.use("/api/users", userRoutes);
app.use("/api/games", gameRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/letters", letterRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/avatars", avatarRoutes);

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
      health: "/health",
    },
  });
});

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(
    `Server running in ${
      process.env.NODE_ENV || "development"
    } mode on port ${PORT}`
  );
});

process.on("unhandledRejection", (err, promise) => {
  console.log(`Error: ${err.message}`);
  server.close(() => process.exit(1));
});

module.exports = app;
