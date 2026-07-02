require("dotenv").config();

const fs = require("fs/promises");
const path = require("path");
const { generateTTSAudioBuffer, getTTSLogSummary } = require("../src/utils/tts");

function slugify(value) {
  return String(value || "sample")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

async function main() {
  const text = process.argv.slice(2).join(" ").trim() || "Apple";
  const outputPath =
    process.env.TTS_SAMPLE_OUTPUT ||
    path.join("tmp", `tts-sample-${slugify(text)}.mp3`);

  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  console.log(`TTS config: ${JSON.stringify(getTTSLogSummary())}`);
  const buffer = await generateTTSAudioBuffer(text);
  await fs.writeFile(outputPath, buffer);
  console.log(outputPath);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
