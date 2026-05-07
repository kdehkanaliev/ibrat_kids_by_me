# Chain Word AI Avatar Logic

This document explains how AI avatars work in the Chain Word game.

All Chain Word requests require authorization.

Headers:

```http
Authorization: Bearer <token>
Content-Type: application/json
```

## Overview

The Chain Word game uses existing avatars from the `avatars` collection.

The backend assigns one AI avatar per game session:

- The avatar is selected when a new game starts.
- The avatar stays the same during the current session.
- The avatar changes when the user starts a new game session.
- The avatar is returned in both reset and play responses as `aiAvatar`.

## Avatar Source

The backend first tries to use active pre-defined avatars:

```json
{
  "isActive": true,
  "pre_defined": true
}
```

If no pre-defined avatars exist, the backend falls back to any active avatar:

```json
{
  "isActive": true
}
```

Returned avatar shape:

```json
{
  "id": "avatar_id_here",
  "name": "Koko",
  "imageUrl": "https://bucket.s3.amazonaws.com/avatars/koko.png"
}
```

## Reset Game

Call this endpoint when the user opens the Chain Word screen or starts a new game.

```http
POST /game/reset
```

Request body:

```json
{
  "sessionId": "user-or-device-id"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "message": "Game reset successfully",
    "sessionId": "user-or-device-id",
    "usedWords": [],
    "lastLetter": null,
    "aiAvatar": {
      "id": "avatar_id_here",
      "name": "Koko",
      "imageUrl": "https://bucket.s3.amazonaws.com/avatars/koko.png"
    }
  }
}
```

Important behavior:

- `reset` clears the current Chain Word state.
- `reset` assigns a new AI avatar.
- If more than one avatar exists, the backend avoids returning the same avatar immediately after reset.

## Play Round

Call this endpoint when the user sends a word.

```http
POST /game/play
```

Request body:

```json
{
  "sessionId": "user-or-device-id",
  "word": "apple"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "userWord": "apple",
    "aiWord": "earth",
    "requiredLetter": "e",
    "nextRequiredLetter": "h",
    "sessionId": "user-or-device-id",
    "usedWords": ["apple", "earth"],
    "aiAvatar": {
      "id": "avatar_id_here",
      "name": "Koko",
      "imageUrl": "https://bucket.s3.amazonaws.com/avatars/koko.png"
    }
  }
}
```

Important behavior:

- `play` does not change the AI avatar.
- Every `play` request in the same session returns the same `aiAvatar`.
- The frontend should display `data.aiAvatar` as the AI character for the current game.

## Mobile Flow

1. User opens the Chain Word screen.
2. Frontend generates or reuses one `sessionId` for this game session.
3. Frontend calls `POST /game/reset` with `sessionId`.
4. Frontend displays `data.aiAvatar`.
5. Frontend sends user words to `POST /game/play`.
6. Frontend keeps showing the same `data.aiAvatar` during the game.
7. When the user exits and starts Chain Word again, frontend calls `POST /game/reset`.
8. Backend returns a new `data.aiAvatar` for the new game.

## Expected Test Result

Use this flow to confirm the behavior:

1. Call `POST /game/reset`.
2. Save `data.aiAvatar.id` as `firstAvatarId`.
3. Call `POST /game/play` several times with the same `sessionId`.
4. Confirm every play response has the same `data.aiAvatar.id`.
5. Call `POST /game/reset` again with the same `sessionId`.
6. Save `data.aiAvatar.id` as `secondAvatarId`.
7. Confirm `secondAvatarId` is different from `firstAvatarId` when more than one avatar exists.

Expected result:

```text
reset1 avatar: avatar-1
play1 avatar:  avatar-1
play2 avatar:  avatar-1
reset2 avatar: avatar-2
same during game: true
changed after reset: true
```

## Notes

- If the database has only one active avatar, the same avatar can appear after reset.
- If `sessionId` is missing, the backend uses the authenticated user id for HTTP requests.
- Socket requests use the socket id when `sessionId` is missing.
