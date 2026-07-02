const OpenAI = require('openai');

const DEFAULT_OPENAI_TTS_MODEL = 'gpt-4o-mini-tts';
const DEFAULT_OPENAI_TTS_VOICE = 'nova';
const DEFAULT_OPENAI_TTS_SPEED = 0.95;
const DEFAULT_OPENAI_TTS_INSTRUCTIONS =
  'Pronounce only the given word, with no extra words or sounds.';

const DEFAULT_ELEVENLABS_MODEL = 'eleven_multilingual_v2';
const DEFAULT_ELEVENLABS_OUTPUT_FORMAT = 'mp3_44100_128';
const DEFAULT_ELEVENLABS_VOICE_ID = 'XrExE9yKIg1WjnnlVkGX';
const DEFAULT_ELEVENLABS_STABILITY = 0.45;
const DEFAULT_ELEVENLABS_SIMILARITY_BOOST = 0.85;
const DEFAULT_ELEVENLABS_STYLE = 0.2;
const DEFAULT_ELEVENLABS_USE_SPEAKER_BOOST = true;

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      maxRetries: 2,
      timeout: 30_000,
    })
  : null;

function parseNumberInRange(value, fallback, min, max, name) {
  const parsed = Number(value || fallback);

  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be a number between ${min} and ${max}`);
  }

  return parsed;
}

function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return ['1', 'true', 'yes'].includes(String(value).toLowerCase());
}

function supportsInstructions(model) {
  return model !== 'tts-1' && model !== 'tts-1-hd';
}

function getTTSConfig() {
  const provider = (
    process.env.TTS_PROVIDER ||
    (process.env.ELEVENLABS_API_KEY ? 'elevenlabs' : 'openai')
  )
    .trim()
    .toLowerCase();

  if (provider === 'elevenlabs') {
    return {
      provider,
      model: (
        process.env.ELEVENLABS_MODEL_ID || DEFAULT_ELEVENLABS_MODEL
      ).trim(),
      voice: (
        process.env.ELEVENLABS_VOICE_ID || DEFAULT_ELEVENLABS_VOICE_ID
      ).trim(),
      outputFormat: (
        process.env.ELEVENLABS_OUTPUT_FORMAT ||
        DEFAULT_ELEVENLABS_OUTPUT_FORMAT
      ).trim(),
      voiceSettings: {
        stability: parseNumberInRange(
          process.env.ELEVENLABS_STABILITY,
          DEFAULT_ELEVENLABS_STABILITY,
          0,
          1,
          'ELEVENLABS_STABILITY',
        ),
        similarity_boost: parseNumberInRange(
          process.env.ELEVENLABS_SIMILARITY_BOOST,
          DEFAULT_ELEVENLABS_SIMILARITY_BOOST,
          0,
          1,
          'ELEVENLABS_SIMILARITY_BOOST',
        ),
        style: parseNumberInRange(
          process.env.ELEVENLABS_STYLE,
          DEFAULT_ELEVENLABS_STYLE,
          0,
          1,
          'ELEVENLABS_STYLE',
        ),
        use_speaker_boost: parseBoolean(
          process.env.ELEVENLABS_USE_SPEAKER_BOOST,
          DEFAULT_ELEVENLABS_USE_SPEAKER_BOOST,
        ),
      },
    };
  }

  if (provider !== 'openai') {
    throw new Error('TTS_PROVIDER must be either "openai" or "elevenlabs"');
  }

  return {
    provider,
    model: (process.env.OPENAI_TTS_MODEL || DEFAULT_OPENAI_TTS_MODEL).trim(),
    voice: (process.env.OPENAI_TTS_VOICE || DEFAULT_OPENAI_TTS_VOICE).trim(),
    speed: parseNumberInRange(
      process.env.OPENAI_TTS_SPEED,
      DEFAULT_OPENAI_TTS_SPEED,
      0.25,
      4,
      'OPENAI_TTS_SPEED',
    ),
    instructions: (
      process.env.OPENAI_TTS_INSTRUCTIONS ||
      DEFAULT_OPENAI_TTS_INSTRUCTIONS
    ).trim(),
  };
}

async function generateOpenAITTSAudioBuffer(word, ttsConfig) {
  if (!openai) {
    throw new Error('OpenAI API key not configured');
  }

  const speechPayload = {
    model: ttsConfig.model,
    voice: ttsConfig.voice,
    input: word,
    response_format: 'mp3',
    speed: ttsConfig.speed,
  };

  if (ttsConfig.instructions && supportsInstructions(ttsConfig.model)) {
    speechPayload.instructions = ttsConfig.instructions;
  }

  const mp3 = await openai.audio.speech.create(speechPayload);
  return Buffer.from(await mp3.arrayBuffer());
}

async function generateElevenLabsTTSAudioBuffer(word, ttsConfig) {
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!apiKey) {
    throw new Error('ElevenLabs API key not configured');
  }

  const url = new URL(
    `https://api.elevenlabs.io/v1/text-to-speech/${ttsConfig.voice}`,
  );
  url.searchParams.set('output_format', ttsConfig.outputFormat);

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'audio/mpeg',
      'Content-Type': 'application/json',
      'xi-api-key': apiKey,
    },
    body: JSON.stringify({
      text: word,
      model_id: ttsConfig.model,
      voice_settings: ttsConfig.voiceSettings,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(
      `ElevenLabs TTS failed (${response.status}): ${errorText || response.statusText}`,
    );
  }

  return Buffer.from(await response.arrayBuffer());
}

function getTTSLogSummary(config = getTTSConfig()) {
  if (config.provider === 'elevenlabs') {
    return {
      provider: config.provider,
      model: config.model,
      voice: config.voice,
      outputFormat: config.outputFormat,
      voiceSettings: config.voiceSettings,
    };
  }

  return {
    provider: config.provider,
    model: config.model,
    voice: config.voice,
    speed: config.speed,
    instructions: config.instructions,
  };
}

async function generateTTSAudioBuffer(word) {
  try {
    const ttsConfig = getTTSConfig();

    if (ttsConfig.provider === 'elevenlabs') {
      return await generateElevenLabsTTSAudioBuffer(word, ttsConfig);
    }

    return await generateOpenAITTSAudioBuffer(word, ttsConfig);
  } catch (error) {
    console.error('TTS API Error:', error);

    if (
      error.message === 'ElevenLabs API key not configured' ||
      error.message.startsWith('ElevenLabs TTS failed')
    ) {
      throw error;
    }

    if (error.message === 'OpenAI API key not configured') {
      throw error;
    }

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

module.exports = {
  generateTTSAudio,
  generateTTSAudioBuffer,
  getTTSConfig,
  getTTSLogSummary,
};
