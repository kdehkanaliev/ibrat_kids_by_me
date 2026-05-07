// src/services/ai.service.js
const OpenAI = require("openai");
const validator = require("../utils/validator");

const MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const API_KEY = process.env.OPENAI_API_KEY;
const openai = API_KEY ? new OpenAI({ apiKey: API_KEY }) : null;

const FALLBACK_WORDS = [
  "apple",
  "banana",
  "cat",
  "dog",
  "elephant",
  "engine",
  "earth",
  "eagle",
  "energy",
  "flower",
  "grape",
  "garden",
  "house",
  "island",
  "juice",
  "kite",
  "lemon",
  "moon",
  "nest",
  "orange",
  "pencil",
  "queen",
  "river",
  "sun",
  "tree",
  "umbrella",
  "violin",
  "water",
  "xray",
  "yellow",
  "zebra",
];

function buildPrompt(word, letter, usedWords, rejectedWords) {
  return `
You are an AI assistant for a Word Chain Game API.

GAME RULES:
- Return ONLY one English word
- The word must start with the letter: "${letter}"
- Do NOT repeat words: ${usedWords.join(", ")}
- Do NOT return rejected words: ${rejectedWords.join(", ")}
- No explanations, no JSON, no punctuation
- Only return a single lowercase word
- If no valid word exists, return: NO_WORD

User word: ${word}
Last letter: ${letter}
Used words: ${usedWords.join(", ")}
Rejected words: ${rejectedWords.join(", ")}
`;
}

function buildEnglishValidationPrompt(word) {
  return `
Answer only yes or no.
Is "${word}" a real English word that a child could use in a word game?

Rules:
- Answer "yes" for common English words.
- Answer "no" for words from other languages.
- Answer "no" for misspellings, names, abbreviations, and random letters.
- Do not explain.
`;
}

function getFallbackWord(letter, usedWords) {
  return (
    FALLBACK_WORDS.find((word) =>
      validator.isPlayableAiWord(word, letter, usedWords),
    ) || "NO_WORD"
  );
}

async function askOpenAi(prompt, maxTokens, temperature) {
  if (!openai) {
    return null;
  }

  try {
    const response = await openai.chat.completions.create({
      model: MODEL,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      max_tokens: maxTokens,
      temperature: temperature,
    });

    return response.choices?.[0]?.message?.content || "";
  } catch (error) {
    console.warn(
      "OpenAI request failed:",
      error.status || error.code || error.message,
    );

    if (error.status === 429) {
      const rateLimitError = new Error("OpenAI rate limit exceeded");
      rateLimitError.statusCode = 429;
      rateLimitError.code = "AI_RATE_LIMITED";
      throw rateLimitError;
    }

    if (error.status === 401) {
      const authError = new Error("Invalid OpenAI API key");
      authError.statusCode = 500;
      authError.code = "AI_AUTH_ERROR";
      throw authError;
    }

    return null;
  }
}

async function isEnglishWordByAi(word) {
  const raw = await askOpenAi(buildEnglishValidationPrompt(word), 8, 0);

  if (!raw) {
    const error = new Error("AI word validation is unavailable");
    error.statusCode = 503;
    throw error;
  }

  return raw.trim().toLowerCase().startsWith("yes");
}

async function generateWord(word, letter, usedWords) {
  if (!openai) {
    return getFallbackWord(letter, usedWords);
  }

  const rejectedWords = [];

  for (let attempt = 0; attempt < 3; attempt++) {
    const raw = await askOpenAi(
      buildPrompt(word, letter, usedWords, rejectedWords),
      8,
      0.8,
    );

    if (!raw) {
      return getFallbackWord(letter, usedWords);
    }

    const normalized = validator.normalizeWord
      ? validator.normalizeWord(raw)
      : raw.trim().toLowerCase();

    if (normalized === "NO_WORD") {
      continue;
    }

    if (validator.isPlayableAiWord(normalized, letter, usedWords)) {
      return normalized;
    }

    rejectedWords.push(normalized);
  }

  return getFallbackWord(letter, usedWords);
}

module.exports = {
  generateWord,
  isEnglishWordByAi,
};
