const OpenAI = require('openai');

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      maxRetries: 2,
      timeout: 30_000,
    })
  : null;

async function generateTTSAudioBuffer(word) {
  if (!openai) {
    throw new Error('OpenAI API key not configured');
  }

  try {
    const mp3 = await openai.audio.speech.create({
      model: "tts-1",
      voice: "alloy",
      input: word,
    });

    const buffer = Buffer.from(await mp3.arrayBuffer());
    return buffer;
  } catch (error) {
    console.error('TTS API Error:', error);

    if (error.code === 'invalid_api_key') {
      throw new Error('Invalid OpenAI API key');
    }

    if (error.code === 'insufficient_quota') {
      throw new Error('OpenAI API quota exceeded');
    }

    throw new Error('TTS service failed.');
  }
}

async function generateTTSAudio(word) {
  const buffer = await generateTTSAudioBuffer(word);
  return `data:audio/mpeg;base64,${buffer.toString('base64')}`;
}

module.exports = { generateTTSAudio, generateTTSAudioBuffer };
