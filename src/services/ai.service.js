// src/services/ai.service.js
const validator = require("../utils/validator");
const axios = require("axios");

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const API_KEY = process.env.GEMINI_API_KEY;
const FALLBACK_WORDS = [
  "apple",
  "banana",
  "cat",
  "dog",
  "earth",
  "flower",
  "grape",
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

function buildPrompt(word, letter, usedWords) {
  return `
You are an AI assistant for a Word Chain Game API.

GAME RULES:
- Return ONLY one English word
- The word must start with the letter: "${letter}"
- Do NOT repeat words: ${usedWords.join(", ")}
- No explanations, no JSON, no punctuation
- Only return a single lowercase word
- If no valid word exists, return: NO_WORD

User word: ${word}
Last letter: ${letter}
Used words: ${usedWords.join(", ")}
`;
}

function getFallbackWord(letter, usedWords) {
  return (
    FALLBACK_WORDS.find((word) =>
      validator.isPlayableAiWord(word, letter, usedWords),
    ) || "NO_WORD"
  );
}

async function generateWord(word, letter, usedWords) {
  if (!API_KEY) {
    return getFallbackWord(letter, usedWords);
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`;

  let response;

  try {
    response = await axios.post(url, {
      contents: [
        {
          parts: [
            {
              text: buildPrompt(word, letter, usedWords),
            },
          ],
        },
      ],
    });
  } catch (error) {
    return getFallbackWord(letter, usedWords);
  }

  const raw =
    response?.data?.candidates?.[0]?.content?.parts?.[0]?.text || "NO_WORD";

  const normalized = validator.normalizeWord
    ? validator.normalizeWord(raw)
    : raw.trim().toLowerCase();

  if (normalized === "no_word") return "NO_WORD";

  if (!validator.isPlayableAiWord(normalized, letter, usedWords)) {
    return "NO_WORD";
  }

  return normalized;
}

module.exports = {
  generateWord,
};
