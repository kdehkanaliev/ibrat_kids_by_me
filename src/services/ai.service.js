// src/services/ai.service.js
const validator = require("../utils/validator");
const axios = require("axios");

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL_FALLBACKS = [
  MODEL,
  "gemini-flash-lite-latest",
  "gemini-2.0-flash-lite",
  "gemini-2.0-flash",
].filter((model, index, models) => models.indexOf(model) === index);
const VALIDATION_MODEL_FALLBACKS = [
  "gemini-flash-lite-latest",
  MODEL,
  "gemini-2.0-flash-lite",
  "gemini-2.0-flash",
].filter((model, index, models) => models.indexOf(model) === index);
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

async function askGemini(prompt, maxOutputTokens, models) {
  if (!API_KEY) {
    return null;
  }

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;

    try {
      const response = await axios.post(
        url,
        {
          contents: [
            {
              parts: [
                {
                  text: prompt,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: maxOutputTokens,
            thinkingConfig: {
              thinkingBudget: 0,
            },
          },
        },
        { timeout: 30000 },
      );

      const text =
        response?.data?.candidates?.[0]?.content?.parts?.[0]?.text || "";

      if (text) {
        return text;
      }
    } catch (error) {
      console.warn(
        `Gemini request failed with ${model}:`,
        error.response?.status || error.code || error.message,
      );
    }
  }

  return null;
}

async function isEnglishWordByAi(word) {
  const raw = await askGemini(
    buildEnglishValidationPrompt(word),
    8,
    VALIDATION_MODEL_FALLBACKS,
  );

  if (!raw) {
    const error = new Error("AI word validation is unavailable");
    error.statusCode = 503;
    throw error;
  }

  return raw.trim().toLowerCase().startsWith("yes");
}

async function generateWord(word, letter, usedWords) {
  if (!API_KEY) {
    return getFallbackWord(letter, usedWords);
  }

  const rejectedWords = [];

  for (const model of MODEL_FALLBACKS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;

    for (let attempt = 0; attempt < 2; attempt++) {
      let response;

      try {
        response = await axios.post(
          url,
          {
            contents: [
              {
                parts: [
                  {
                    text: buildPrompt(word, letter, usedWords, rejectedWords),
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.8,
              maxOutputTokens: 8,
              thinkingConfig: {
                thinkingBudget: 0,
              },
            },
          },
          { timeout: 15000 },
        );
      } catch (error) {
        break;
      }

      const raw =
        response?.data?.candidates?.[0]?.content?.parts?.[0]?.text || "NO_WORD";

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
  }

  return getFallbackWord(letter, usedWords);
}

module.exports = {
  generateWord,
  isEnglishWordByAi,
};
