const fs = require('fs');
const path = require('path');

const storageDir = path.join(__dirname, '../../data');
const storagePath = path.join(storageDir, 'audio-choice.json');

function readState() {
  try {
    if (!fs.existsSync(storagePath)) {
      return {};
    }

    return JSON.parse(fs.readFileSync(storagePath, 'utf8'));
  } catch (_error) {
    return {};
  }
}

function writeState(state) {
  fs.mkdirSync(storageDir, { recursive: true });
  fs.writeFileSync(storagePath, JSON.stringify(state, null, 2));
}

function getCoverImage() {
  const state = readState();

  return typeof state.coverImage === 'string' ? state.coverImage : '';
}

function setCoverImage(coverImage) {
  const state = readState();
  state.coverImage = coverImage;
  writeState(state);

  return state.coverImage;
}

module.exports = {
  getCoverImage,
  setCoverImage,
};
