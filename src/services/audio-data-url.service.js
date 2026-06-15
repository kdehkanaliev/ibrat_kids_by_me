const http = require("node:http");
const https = require("node:https");

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;
const audioDataUrlCache = new Map();

function toAudioDataUrl(buffer, contentType = "audio/mpeg") {
  const mimeType =
    typeof contentType === "string" && contentType.startsWith("audio/")
      ? contentType
      : "audio/mpeg";

  return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

function downloadAudio(audioUrl) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(audioUrl);
    const client = parsedUrl.protocol === "http:" ? http : https;
    const request = client.get(parsedUrl, (response) => {
      if (
        response.statusCode >= 300 &&
        response.statusCode < 400 &&
        response.headers.location
      ) {
        response.resume();
        resolve(
          downloadAudio(new URL(response.headers.location, parsedUrl).href),
        );
        return;
      }

      if (response.statusCode !== 200) {
        response.resume();
        reject(
          new Error(
            `Audio download failed with status ${response.statusCode}`,
          ),
        );
        return;
      }

      const chunks = [];
      let totalBytes = 0;

      response.on("data", (chunk) => {
        totalBytes += chunk.length;

        if (totalBytes > MAX_AUDIO_BYTES) {
          request.destroy(new Error("Audio file exceeds 25 MB"));
          return;
        }

        chunks.push(chunk);
      });
      response.on("end", () => {
        resolve({
          buffer: Buffer.concat(chunks),
          contentType: response.headers["content-type"] || "audio/mpeg",
        });
      });
    });

    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new Error("Audio download timed out"));
    });
    request.on("error", reject);
  });
}

async function getAudioDataUrl(audioSource) {
  if (
    typeof audioSource !== "string" ||
    !audioSource.trim()
  ) {
    throw new Error("Audio source is required");
  }

  if (audioSource.startsWith("data:audio/")) {
    return audioSource;
  }

  if (!audioDataUrlCache.has(audioSource)) {
    const promise = downloadAudio(audioSource)
      .then(({ buffer, contentType }) => toAudioDataUrl(buffer, contentType))
      .catch((error) => {
        audioDataUrlCache.delete(audioSource);
        throw error;
      });

    audioDataUrlCache.set(audioSource, promise);
  }

  return audioDataUrlCache.get(audioSource);
}

module.exports = {
  getAudioDataUrl,
  toAudioDataUrl,
};
