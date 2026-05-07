const mongoose = require("mongoose");
const Avatar = require("../models/Avatar");

const CACHE_TTL_MS = 60 * 1000;

let cachedAvatars = [];
let cacheExpiresAt = 0;
let nextAvatarIndex = 0;

function serializeAvatar(avatar) {
  if (!avatar) {
    return null;
  }

  return {
    id: (avatar._id || avatar.id).toString(),
    name: avatar.name,
    imageUrl: avatar.imageUrl,
  };
}

async function getChainWordAvatars() {
  const now = Date.now();

  if (cachedAvatars.length > 0 && now < cacheExpiresAt) {
    return cachedAvatars;
  }

  if (mongoose.connection.readyState !== 1) {
    return cachedAvatars;
  }

  const predefinedAvatars = await Avatar.find({
    isActive: true,
    pre_defined: true,
  })
    .sort({ createdAt: -1 })
    .select("name imageUrl")
    .lean();

  const avatars =
    predefinedAvatars.length > 0
      ? predefinedAvatars
      : await Avatar.find({ isActive: true })
          .sort({ createdAt: -1 })
          .select("name imageUrl")
          .lean();

  cachedAvatars = avatars.map(serializeAvatar);
  cacheExpiresAt = now + CACHE_TTL_MS;

  return cachedAvatars;
}

async function getNextChainWordAvatar(previousAvatarId) {
  const avatars = await getChainWordAvatars();

  if (avatars.length === 0) {
    return null;
  }

  const avatar = avatars[nextAvatarIndex % avatars.length];
  nextAvatarIndex += 1;

  if (avatars.length > 1 && avatar.id === previousAvatarId) {
    const nextAvatar = avatars[nextAvatarIndex % avatars.length];
    nextAvatarIndex += 1;

    return nextAvatar;
  }

  return avatar;
}

module.exports = {
  getNextChainWordAvatar,
};
