# Chain Word - Flutter Integration

Chain Word is a turn-based game. The AI word starts with the last letter of the
user word, and the next user word starts with the last letter of the AI word.

## API

| Action            | Method | Endpoint                     |
| ----------------- | ------ | ---------------------------- |
| Get game metadata | `GET`  | `/api/games?type=chain_word` |
| Play a round      | `POST` | `/game/play`                 |
| Start/restart     | `POST` | `/game/reset`                |

All requests require:

```http
Authorization: Bearer <token>
Content-Type: application/json
```

The game metadata contains:

```json
{
  "playEndpoint": "/game/play",
  "resetEndpoint": "/game/reset",
  "requiresSessionId": true
}
```

## Reset

Call reset when the game screen opens or the user presses Play/Restart.

```json
POST /game/reset

{
  "sessionId": "user-or-device-session-id"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "message": "Game reset successfully",
    "sessionId": "user-or-device-session-id",
    "usedWords": [],
    "lastLetter": null,
    "aiAvatar": {
      "id": "avatar-id",
      "name": "Koko",
      "imageUrl": "https://example.com/avatar.png"
    }
  }
}
```

`aiAvatar` may be `null`.

## Play

```json
POST /game/play

{
  "sessionId": "user-or-device-session-id",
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
    "sessionId": "user-or-device-session-id",
    "usedWords": ["apple", "earth"],
    "aiAvatar": {
      "id": "avatar-id",
      "name": "Koko",
      "imageUrl": "https://example.com/avatar.png"
    }
  }
}
```

- `requiredLetter`: the last letter of `userWord`, used by the AI.
- `nextRequiredLetter`: the letter required for the user's next word.
- `usedWords`: all accepted user and AI words in the current game.
- `aiWord: "NO_WORD"` means the AI could not continue;
  `nextRequiredLetter` will be `null`.

Flutter must use `nextRequiredLetter`, not `requiredLetter`, for the next input
hint.

## Errors

```json
{
  "success": false,
  "error": {
    "code": "SERVER_ERROR",
    "message": "Word must start with \"h\""
  }
}
```

Possible messages:

- `Use only English words`
- `Word must contain only English letters and be safe to use`
- `Word must start with "h"`
- `Word has already been used`
- `Not authorized to access this route`

Display `error.message` to the user.

## Flutter Flow

1. Read the saved `sessionId` from `SharedPreferences`.
2. If it does not exist, generate one random 32-character hex value and save it.
3. Send the same saved ID to both `/game/reset` and `/game/play`.
4. Call `/game/reset` when Play/Restart is pressed.
5. Clear the local UI after reset succeeds.
6. Send each word to `/game/play`.
7. Display `userWord` and `aiWord`.
8. Save `nextRequiredLetter` for the next turn.
9. Synchronize local history with `usedWords`.

## Important

- The API contract is unchanged; continue sending `sessionId`.
- Reuse the same `sessionId`; do not generate a new value when reopening the game.
- The ID remains stable until app data/cache is cleared or the app is reinstalled.
- Backend state is isolated by authenticated user and `sessionId`.
- Different devices can have separate states even when they use the same account.
- Changing `sessionId` selects another state; use `/game/reset` to start cleanly.
- Do not call reset before every word.
- Disable Submit while `/game/play` is loading to prevent double taps.
- The backend serializes turns and prevents concurrent duplicate requests.
- Backend restart clears the in-memory game state.

## Socket.IO

Existing events are unchanged:

```text
play -> result
reset -> reset
message -> message
error -> error
```

Play payload:

```json
{
  "sessionId": "user-or-device-session-id",
  "word": "apple"
}
```

REST is recommended unless the Flutter app already uses Socket.IO.

.
