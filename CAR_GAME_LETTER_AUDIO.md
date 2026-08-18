# Car Game Letter Audio API

This document explains the endpoints used for letter audio in the Car Game.

## How It Works

The Car Game endpoint (`GET /api/carGame`) returns a set of words. For each word it
also returns the letters that make up the word, and each letter carries an audio URL
of that letter's pronunciation.

The letter audio is stored on the `Letter` collection in the `letter_sound` field.
The backend maps each letter (`a`–`z`) to its `letter_sound` and attaches it to the
car game response.

If a letter has no audio, its `audio` field is `null`.

## Endpoints

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| `GET` | `/api/carGame` | Get car game words with letter audio |
| `GET` | `/api/letters` | Get all letters (including `letter_sound`) |
| `GET` | `/api/letters/:id` | Get a single letter |
| `POST` | `/api/letters` | Create a letter (admin only) |
| `PUT` | `/api/letters/:id` | Update a letter / letter audio (admin only) |
| `DELETE` | `/api/letters/:id` | Soft-delete a letter (admin only) |

All endpoints are protected. The frontend must send the logged-in user's token:

```http
Authorization: Bearer <token>
```

If the token is missing or invalid, the backend returns `401 Unauthorized`.

---

## 1. Car Game Words

```http
GET /api/carGame
Authorization: Bearer <token>
```

This endpoint collects words from active courses (titles matching `food`, `fruits`,
`animals`, `toys`, `clothes`, etc.) and builds the letter audio map from active letters.

**Response:**

```json
{
  "words": ["hello", "bye", "apple", "banana"],
  "target_words": [
    {
      "word": "apple",
      "letters": [
        { "letter": "a", "audio": "https://bucket.s3.amazonaws.com/letters/audio/a.mp3" },
        { "letter": "p", "audio": "https://bucket.s3.amazonaws.com/letters/audio/p.mp3" },
        { "letter": "p", "audio": "https://bucket.s3.amazonaws.com/letters/audio/p.mp3" },
        { "letter": "l", "audio": "https://bucket.s3.amazonaws.com/letters/audio/l.mp3" },
        { "letter": "e", "audio": "https://bucket.s3.amazonaws.com/letters/audio/e.mp3" }
      ]
    }
  ]
}
```

Notes:

- `words` is the full list of unique collected words (lowercased).
- `target_words` is a random selection of up to 5 words.
- Each target word's `letters` array is shuffled and mixed with 4 extra random letters,
  so the frontend must reorder them.
- `audio` is the `letter_sound` URL for that letter, or `null` if no audio exists.
- This endpoint also tracks a `car_game` open in the stats.

---

## 2. Get All Letters

```http
GET /api/letters?letter=A
Authorization: Bearer <token>
```

Query parameters:

- `letter` (optional): filter by a single letter (e.g. `A`, `B`).

**Response:**

```json
{
  "success": true,
  "count": 1,
  "data": [
    {
      "id": "...",
      "letter": "A",
      "letter_sound": "https://bucket.s3.amazonaws.com/letters/audio/a.mp3",
      "letter_video": "https://bucket.s3.amazonaws.com/letters/videos/a.mp4",
      "words": [
        {
          "word": "Apple",
          "image": "https://bucket.s3.amazonaws.com/letters/apple.png",
          "audio": "https://bucket.s3.amazonaws.com/letters/audio/apple.mp3"
        }
      ],
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

The `letter_sound` field is the audio that the car game uses for this letter.

---

## 3. Get Letter by ID

```http
GET /api/letters/:id
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "letter": "A",
    "letter_sound": "https://bucket.s3.amazonaws.com/letters/audio/a.mp3",
    "letter_video": "https://bucket.s3.amazonaws.com/letters/videos/a.mp4",
    "words": [...],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

Note: This endpoint costs **1 star** (see the star system in `README.md`).

---

## 4. Create Letter (Admin Only)

```http
POST /api/letters
Authorization: Bearer <token>
Content-Type: application/json

{
  "letter": "A",
  "letter_sound": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4...",
  "letter_video": "data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQ...",
  "words": [
    {
      "word": "Apple",
      "image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
      "audio": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4..."
    }
  ]
}
```

Required fields:

- `letter` - single uppercase letter (A-Z)

Optional fields:

- `letter_sound` - base64 audio **or** an S3 URL. This is the pronunciation used by the car game.
- `letter_video` - base64 video or S3 URL (with optional `letter_video_start_second` / `letter_video_end_second` cropping).
- `words` - array of `{ word, image, audio }` objects.
- `games` - array of game ids.

Base64 audio and images are automatically uploaded to S3 and replaced with S3 URLs.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "letter": "A",
    "letter_sound": "https://bucket.s3.amazonaws.com/letters/audio/a.mp3",
    "words": [...],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

---

## 5. Update Letter / Letter Audio (Admin Only)

```http
PUT /api/letters/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "letter_sound": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4..."
}
```

All fields are optional. Base64 audio/images are uploaded to S3 automatically.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "letter": "A",
    "letter_sound": "https://bucket.s3.amazonaws.com/letters/audio/a-new.mp3",
    "words": [...],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

---

## 6. Delete Letter (Admin Only)

```http
DELETE /api/letters/:id
Authorization: Bearer <token>
```

This is a soft delete (sets `isActive` to `false`). The backend also clears the cached
letter sound map so the car game stops using this letter's audio immediately.

**Response:**

```json
{
  "success": true,
  "message": "Letter deleted successfully",
  "data": {}
}
```

---

## How the Car Game Builds Letter Audio

1. The car game controller loads all active letters:

```js
Letter.find({ isActive: true }).select("letter letter_sound")
```

2. It builds a map from letter to audio URL:

```js
{
  "a": "https://.../a.mp3",
  "b": "https://.../b.mp3"
}
```

3. For every selected word it splits the word into characters and attaches the audio:

```json
{ "letter": "a", "audio": "https://.../a.mp3" }
```

If a letter has no `letter_sound`, it returns `null`.

---

## Frontend Example

```js
const response = await fetch("/api/carGame", {
  method: "GET",
  headers: {
    Authorization: `Bearer ${token}`,
  },
});

const data = await response.json();

for (const word of data.target_words) {
  for (const item of word.letters) {
    if (item.audio) {
      const audio = new Audio(item.audio);
      audio.play();
    }
  }
}
```

---

## Troubleshooting

If a letter plays no audio:

1. The `Letter` document must exist with `isActive: true`.
2. The `letter_sound` field must contain an S3 URL (or base64 audio that gets uploaded).
3. After updating `letter_sound` via `PUT /api/letters/:id`, the change is picked up
   immediately (cache is cleared on create/update/delete).
4. The audio URL must be publicly accessible from S3.

## Backend Files

```txt
src/routes/cargame.route.js          // car game route
src/controllers/cargame.controller.js // car game words + letter audio logic
src/routes/letterRoutes.js           // letter management routes
src/controllers/letterController.js  // letter CRUD + base64 audio upload
src/models/Letter.js                 // letter model (letter_sound field)
src/utils/wordBuilderHelper.js       // cached letter sound map used by games
```
