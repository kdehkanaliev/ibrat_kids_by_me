# Rocket Game API

This document explains how the backend endpoint for the Rocket Game works.

## Endpoint

```http
GET /api/rocketGame
```

This endpoint is protected. The frontend must send the logged-in user's token in the request headers:

```http
Authorization: Bearer <token>
```

If the token is missing or invalid, the backend returns `401 Unauthorized`.

## Game Type Identifier

Rocket Game is registered as a dynamic game with this identifier:

```txt
audio_choice
```

It is returned together with the other games and game types:

```http
GET /api/game-types
GET /api/game-types/audio_choice
GET /api/game-types/audio_choice/games
GET /api/games?type=audio_choice
GET /api/games/random?type=audio_choice
```

## How It Differs From The Old Flow

Previously the Rocket Game was played round by round: the frontend called
`/game/audio-choice/start`, the backend picked a target word, built the three
options, checked each selected answer, and sent each round separately.

Now all the data is delivered in a single request. The frontend receives every
round up front, plays the audio, shows the options, compares the selected option
with the correct answer itself, and moves to the next round locally.

The backend logic that collects words and builds the rounds is the same as before.
The old endpoints still exist and are untouched:

```txt
POST /game/audio-choice/start
POST /game/audio-choice/select
GET  /game/audio-choice/state
POST /game/audio-choice/stop
```

## Where The Words Come From

The backend collects playable words from every active course in the database:

```js
Course.find({ isActive: true })
```

For each course it reads words from `course_videos[].words`. A word is playable
only when it is a single word (no spaces) and it has both an image and an audio:

```json
{
  "text": "apple",
  "image": "https://...",
  "audio": "https://..."
}
```

If a video has no words, its `title` is used instead when it is a single word.
Duplicate words are removed (compared case-insensitively after normalization).

## Response

A successful response looks like this:

```json
{
  "success": true,
  "data": {
    "totalRounds": 5,
    "optionsPerRound": 3,
    "secondsLimit": 5,
    "words": ["hello", "apple", "banana"],
    "rounds": [
      {
        "roundIndex": 0,
        "roundNumber": 1,
        "totalRounds": 5,
        "secondsLimit": 5,
        "audio": "data:audio/mpeg;base64,...",
        "correctAnswerId": "apple",
        "correctAnswerText": "apple",
        "correctAnswerImage": "https://...",
        "options": [
          { "id": "apple",  "text": "apple",  "image": "https://..." },
          { "id": "hello",  "text": "hello",  "image": "https://..." },
          { "id": "banana", "text": "banana", "image": "https://..." }
        ]
      }
    ]
  }
}
```

### Field description

| Field | Description |
| --- | --- |
| `totalRounds` | Total number of rounds in the game |
| `optionsPerRound` | Number of options shown in every round |
| `secondsLimit` | Seconds the frontend should allow per round |
| `words` | All playable words used to build the game |
| `rounds` | Every round delivered at once, in play order |
| `round.roundIndex` | Zero-based round position |
| `round.roundNumber` | One-based round position |
| `round.audio` | Base64 data URL of the target word audio for this round |
| `round.correctAnswerId` | `id` of the correct option. Compare the selected option against this value |
| `round.correctAnswerText` | Text of the correct answer |
| `round.correctAnswerImage` | Image of the correct answer |
| `round.options` | The selectable options for this round (includes the correct one) |

## How The Frontend Checks Answers

The frontend no longer sends each selection to the backend. For every round:

1. Play `round.audio`.
2. Show `round.options`.
3. When the user selects an option, compare its `id` with `round.correctAnswerId`.
4. If they match, the answer is correct. Otherwise it is wrong.
5. Advance to the next round and repeat until `rounds` is finished.

Example:

```js
const response = await fetch("/api/rocketGame", {
  method: "GET",
  headers: {
    Authorization: `Bearer ${token}`,
  },
});

const data = await response.json();

for (const round of data.data.rounds) {
  const audio = new Audio(round.audio);
  audio.play();

  const pickedId = await waitForSelection(round.options);
  const isCorrect = pickedId === round.correctAnswerId;
}
```

## Error Responses

If there are not enough playable words (fewer than three words with images and
audio), the backend returns `400`:

```json
{
  "success": false,
  "error": {
    "code": "NO_WORDS_WITH_IMAGES",
    "message": "At least three playable words with images and audio are required"
  }
}
```

If the user has no stars left, the backend returns `429` (same as the other games).

## If The Words Array Is Empty

Check these things:

1. The course must have `isActive: true`.
2. The course must have `course_videos`.
3. The video must have a `words` array with entries that have both `image` and `audio`.
4. Each word must be a single word (no spaces).
5. The frontend must send the auth token.

## Backend Files

Route:

```txt
src/routes/rocketgame.route.js
```

Controller:

```txt
src/controllers/game.controller.js  (getAudioChoiceRocketData)
```

Dynamic game metadata:

```txt
src/controllers/gameController.js
src/controllers/gameTypeController.js
```
