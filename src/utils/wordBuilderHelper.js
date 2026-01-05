const letterSoundMap = require('./letters_mapping');
const { generateTTSAudio } = require('./tts');
const { uploadBase64AudioToS3 } = require('../middleware/upload');

/**
 * Process a word for word_builder game:
 * - Splits word into letters
 * - Maps each letter to its audio from letters_mapping.js
 * - Generates word audio using TTS and uploads to S3
 *
 * @param {string} word - The word to process
 * @returns {Promise<Object>} - Processed word object with letters and audio
 */
async function processWordBuilderWord(word) {
  if (!word || typeof word !== 'string') {
    throw new Error('Word must be a non-empty string');
  }

  const upperWord = word.toUpperCase().trim();

  // Split word into letters with audio
  const letters = upperWord.split('').map((letter) => {
    const letterAudio = letterSoundMap[letter];
    if (!letterAudio) {
      console.warn(`No audio found for letter: ${letter}`);
    }
    return {
      letter,
      letter_audio: letterAudio || null,
    };
  });

  // Generate word audio using TTS and upload to S3
  let wordAudio = null;
  try {
    const ttsBase64 = await generateTTSAudio(word);
    wordAudio = await uploadBase64AudioToS3(ttsBase64, 'games/word_builder');
  } catch (error) {
    console.error(`Failed to generate TTS audio for word "${word}":`, error.message);
    // Continue without word audio if TTS fails
  }

  return {
    word: upperWord,
    word_audio: wordAudio,
    letters,
  };
}

/**
 * Process word_builder game content:
 * - Processes each word in the words array
 * - Auto-generates correctAnswer based on the words
 *
 * @param {Object} content - The game content with words array
 * @returns {Promise<Object>} - Processed content and correctAnswer
 */
async function processWordBuilderContent(content) {
  if (!content || !content.words || !Array.isArray(content.words)) {
    throw new Error('Content must have a words array');
  }

  const processedWords = await Promise.all(
    content.words.map(async (wordObj) => {
      // If word is already processed (has letters array with objects), skip processing
      if (wordObj.letters && Array.isArray(wordObj.letters) &&
          wordObj.letters.length > 0 && typeof wordObj.letters[0] === 'object') {
        return wordObj;
      }

      const word = typeof wordObj === 'string' ? wordObj : wordObj.word;
      if (!word) {
        throw new Error('Each word object must have a word property');
      }

      const processed = await processWordBuilderWord(word);

      // Preserve any additional fields from original wordObj (like image)
      return {
        ...wordObj,
        ...processed,
      };
    })
  );

  // Auto-generate correctAnswer
  const correctAnswerWords = processedWords.map((wordObj) => ({
    word: wordObj.word,
    order: wordObj.letters.map((l) => l.letter),
  }));

  return {
    content: {
      ...content,
      words: processedWords,
    },
    correctAnswer: {
      words: correctAnswerWords,
    },
  };
}

module.exports = {
  processWordBuilderWord,
  processWordBuilderContent,
};
