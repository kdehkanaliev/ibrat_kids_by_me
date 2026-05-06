# Chain Word Game API

Base URL:

```text
https://enthusiastic-vibrancy-production-5bac.up.railway.app
```

All Chain Word requests require authorization.

Headers:

```http
Authorization: Bearer <token>
Content-Type: application/json
```

## Get Game

Use this endpoint to get Chain Word from the game types list.

```http
GET /api/game-types
```

Full URL:

```text
https://enthusiastic-vibrancy-production-5bac.up.railway.app/api/game-types
```

Chain Word item:

```json
{
  "id": "chain_word",
  "name": "Chain Word Game",
  "identifier": "chain_word",
  "coverImage": "https://example.com/chain-word-cover.png",
  "description": "AI-powered English word chain game",
  "isActive": true,
  "isDynamic": true
}
```

## Update Cover Image

Admin can update the Chain Word cover image. The new string replaces the old `coverImage`.

```http
PUT /api/game-types/chain_word/cover-image
```

Full URL:

```text
https://enthusiastic-vibrancy-production-5bac.up.railway.app/api/game-types/chain_word/cover-image
```

Headers:

```http
Authorization: Bearer <admin_token>
Content-Type: application/json
```

Request body:

```json
{
  "coverImage": "https://example.com/chain-word-cover.png"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "id": "chain_word",
    "name": "Chain Word Game",
    "identifier": "chain_word",
    "coverImage": "https://example.com/chain-word-cover.png",
    "description": "AI-powered English word chain game",
    "isActive": true,
    "isDynamic": true
  }
}
```

Use this endpoint to get only the Chain Word game data.

```http
GET /api/games?type=chain_word
```

Full URL:

```text
https://enthusiastic-vibrancy-production-5bac.up.railway.app/api/games?type=chain_word
```

Response:

```json
{
  "success": true,
  "count": 1,
  "data": [
    {
      "id": "chain_word",
      "name": "Chain Word Game",
      "type": "chain_word",
      "content": {
        "playEndpoint": "/game/play",
        "resetEndpoint": "/game/reset",
        "requiresSessionId": true
      }
    }
  ]
}
```

## Reset Game

Call this before starting a new game.

```http
POST /game/reset
```

Full URL:

```text
https://enthusiastic-vibrancy-production-5bac.up.railway.app/game/reset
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
    "lastLetter": null
  }
}
```

## Play Round

User sends one English word. AI returns a word that starts with the last letter of the user's word.

```http
POST /game/play
```

Full URL:

```text
https://enthusiastic-vibrancy-production-5bac.up.railway.app/game/play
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
    "usedWords": ["apple", "earth"]
  }
}
```

Next user word must start with `nextRequiredLetter`.

Example:

```text
User: apple
AI: earth
Next user word must start with: h
```

## Error Examples

Wrong required letter:

```json
{
  "success": false,
  "error": {
    "message": "Word must start with \"h\""
  }
}
```

Not English:

```json
{
  "success": false,
  "error": {
    "message": "Use only English words"
  }
}
```

Duplicate word:

```json
{
  "success": false,
  "error": {
    "message": "Word has already been used"
  }
}
```

Unauthorized:

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Not authorized to access this route"
  }
}
```

## Mobile Flow

1. Login or create guest user and save token.
2. Get Chain Word game type from `GET /api/game-types`.
3. Generate one stable `sessionId` per user/device.
4. Call `POST /game/reset` with `sessionId`.
5. Send user word to `POST /game/play`.
6. Show `data.aiWord`.
7. Save `data.nextRequiredLetter`.
8. Next user word must start with `data.nextRequiredLetter`.
