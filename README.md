## Configuration

### Environment Variables

Create a `.env` file in the root directory with the following variables:

```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/ibrat_kids
JWT_SECRET=your_jwt_secret_key_here_change_in_production
NODE_ENV=development

# Redis Configuration for star system
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# AWS S3 Configuration for file uploads
AWS_ACCESS_KEY_ID=your_aws_access_key_id
AWS_SECRET_ACCESS_KEY=your_aws_secret_access_key
AWS_REGION=us-east-1
AWS_S3_BUCKET=your_s3_bucket_name

# Text-to-Speech for generated word audio
TTS_PROVIDER=elevenlabs
ELEVENLABS_API_KEY=your_elevenlabs_api_key
ELEVENLABS_VOICE_ID=XrExE9yKIg1WjnnlVkGX
ELEVENLABS_MODEL_ID=eleven_multilingual_v2
ELEVENLABS_OUTPUT_FORMAT=mp3_44100_128
ELEVENLABS_STABILITY=0.45
ELEVENLABS_SIMILARITY_BOOST=0.85
ELEVENLABS_STYLE=0.2
ELEVENLABS_USE_SPEAKER_BOOST=true

# OpenAI API for pronunciation evaluation and optional TTS fallback
OPENAI_API_KEY=your_openai_api_key
OPENAI_TTS_MODEL=gpt-4o-mini-tts
OPENAI_TTS_VOICE=nova
OPENAI_TTS_SPEED=0.95
OPENAI_TTS_INSTRUCTIONS=Pronounce only the given word, with no extra words or sounds.
```

**Required for Star System (Rate Limiting):**

- `REDIS_HOST`: Redis server host (default: localhost)
- `REDIS_PORT`: Redis server port (default: 6379)
- `REDIS_PASSWORD`: Redis password (leave empty if no password)

**Required for Course Video Uploads:**

- `AWS_ACCESS_KEY_ID`: Your AWS access key
- `AWS_SECRET_ACCESS_KEY`: Your AWS secret access key
- `AWS_REGION`: AWS region where your S3 bucket is located
- `AWS_S3_BUCKET`: Name of your S3 bucket for storing course media

**Required for generated audio features:**

- `OPENAI_API_KEY`: Your OpenAI API key for pronunciation evaluation and OpenAI TTS fallback
- `TTS_PROVIDER`: Generated audio provider, either `elevenlabs` or `openai` (default: `elevenlabs` when `ELEVENLABS_API_KEY` exists, otherwise `openai`)
- `ELEVENLABS_API_KEY`: ElevenLabs API key for the selected Rocket voice
- `ELEVENLABS_VOICE_ID`: ElevenLabs voice ID for generated word audio (default: `XrExE9yKIg1WjnnlVkGX`, Matilda)
- `ELEVENLABS_MODEL_ID`: ElevenLabs model for generated word audio (default: `eleven_multilingual_v2`)
- `ELEVENLABS_OUTPUT_FORMAT`: ElevenLabs output format (default: `mp3_44100_128`)
- `OPENAI_TTS_MODEL`, `OPENAI_TTS_VOICE`, `OPENAI_TTS_SPEED`, `OPENAI_TTS_INSTRUCTIONS`: OpenAI TTS fallback settings

Chain Word validates and generates words locally using `word-exists` and
`src/data/chain-word-words.json`; it does not require OpenAI.

## API Documentation

### Authentication

All routes (except registration and login) require JWT authentication.

**Headers:**

```
Authorization: Bearer <token>
```

---

### Star System (Rate Limiting)

The API implements a star-based rate limiting system to control user access to content.

#### Overview

- Each user starts with **5 stars** every 24 hours
- Retrieving individual content (games, courses, letters, etc.) costs **1 star**
- When stars reach 0, users must wait for the reset
- Stars reset **exactly 24 hours** after the last reset (rolling 24h window)
- **Admin users are exempt** from star deduction

#### Routes That Cost Stars

The following routes deduct **1 star per request**:

**Individual Content Retrieval:**

- `GET /api/courses/:id`
- `GET /api/games/:id`
- `GET /api/letters/:id`
- `GET /api/tasks/:id`
- `GET /api/colors/:id`
- `GET /api/coloring-books/:id`
- `GET /api/game-types/:id`
- `GET /api/scenes/:id`

**Random Content Retrieval:**

- `GET /api/games/random`
- `GET /api/tasks/random`

#### Skipping Star Deduction

For nested activities, you can skip star deduction by adding the query parameter:

```http
GET /api/games/:id?skipStarDeduction=true
Authorization: Bearer <token>
```

**Use Cases:**

- When a game is already part of a course that cost a star
- When content is accessed for preview purposes
- Any nested activity where the parent already deducted a star

#### Response Format

**Successful Response (with stars):**

```json
{
  "success": true,
  "data": {
    // Resource data...
  },
  "stars": {
    "remaining": 4,
    "resetAt": "2026-01-14T10:30:00.000Z"
  }
}
```

**Rate Limited Response (no stars remaining):**

```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/json

{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "No stars remaining. Please wait for reset.",
    "starsRemaining": 0,
    "resetAt": "2026-01-14T10:30:00.000Z"
  }
}
```

#### Checking Star Balance

Get current user's star count:

```http
GET /api/users/me
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "John Doe",
    "email": "john@example.com",
    // ... other user fields
    "stars": {
      "remaining": 4,
      "resetAt": "2026-01-14T10:30:00.000Z"
    }
  }
}
```

#### Examples

**Example 1: Accessing a game (costs 1 star)**

```bash
curl -H "Authorization: Bearer YOUR_TOKEN" \
  http://localhost:5000/api/games/60f7b3b3b3b3b3b3b3b3b3b3
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "60f7b3b3b3b3b3b3b3b3b3b3",
    "name": "Match the Shapes",
    "type": "match_card"
    // ... game data
  },
  "stars": {
    "remaining": 4,
    "resetAt": "2026-01-14T15:30:00.000Z"
  }
}
```

**Example 2: Accessing nested content (no star cost)**

```bash
curl -H "Authorization: Bearer YOUR_TOKEN" \
  "http://localhost:5000/api/games/60f7b3b3b3b3b3b3b3b3b3b3?skipStarDeduction=true"
```

**Response:**

```json
{
  "success": true,
  "data": {
    // ... game data
  },
  "stars": {
    "remaining": 5,
    "resetAt": "2026-01-14T15:30:00.000Z"
  }
}
```

**Example 3: Out of stars**

```bash
curl -H "Authorization: Bearer YOUR_TOKEN" \
  http://localhost:5000/api/courses/60f7b3b3b3b3b3b3b3b3b3b3
```

**Response (HTTP 429):**

```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "No stars remaining. Please wait for reset.",
    "starsRemaining": 0,
    "resetAt": "2026-01-14T15:30:00.000Z"
  }
}
```

#### Important Notes

- **Admin Exemption**: Users with `isAdmin: true` are not subject to star limits
- **Reset Logic**: Stars reset exactly 24 hours after the last reset (e.g., if reset at 3:30 PM, next reset is 3:30 PM the next day)
- **List Endpoints**: Getting lists of content (e.g., `GET /api/games`) does NOT cost stars - only individual retrieval
- **Redis Required**: The star system requires Redis to be running and properly configured

---

### User Routes

#### Register User

```http
POST /api/users
Content-Type: application/json

{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123",
  "age": 8
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "...",
      "name": "John Doe",
      "email": "john@example.com",
      "age": 8,
      "totalScore": 0,
      "level": 1,
      "isAdmin": false,
      "completedCourses": []
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

#### Login User

```http
POST /api/users/login
Content-Type: application/json

{
  "email": "john@example.com",
  "password": "password123"
}
```

#### Create Guest User

```http
POST /api/users/guest
```

Creates a guest user account with auto-generated credentials. No request body required.

**Response:**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "...",
      "name": "Guest_a1b2c3d4e5f6",
      "guest": true,
      "totalScore": 0,
      "level": 1,
      "createdAt": "..."
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

**Notes:**

- Public endpoint (no authentication required)
- Guest name is auto-generated in format `Guest_<random12chars>`
- No password required for guest accounts
- JWT token includes `guest: true` flag
- Guest users can play games and track progress
- Business logic should restrict what guest users can do

#### Convert Guest to Regular User

```http
POST /api/users/convert
Authorization: Bearer <guest_token>
Content-Type: application/json

{
  "username": "JohnDoe",
  "email": "john@example.com",
  "password": "password123"
}
```

Converts a guest user account to a regular user account. Requires guest JWT token.

**Response:**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "...",
      "name": "JohnDoe",
      "email": "john@example.com",
      "age": null,
      "totalScore": 150,
      "level": 3,
      "isAdmin": false,
      "guest": false,
      "avatar": null
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

**Notes:**

- Protected endpoint (requires guest JWT token)
- Only works for guest users (returns 400 if user is not a guest)
- All fields (username, email, password) are required
- Returns 400 error if username or email already exists
- Preserves guest user's progress (totalScore, level, etc.)
- Returns new JWT token with `guest: false`
- Old token becomes invalid after conversion

#### Get All Users

```http
GET /api/users
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "...",
      "name": "John Doe",
      "email": "john@example.com",
      "age": 8,
      "totalScore": 100,
      "level": 2,
      "isAdmin": false,
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

#### Get Current User

```http
GET /api/users/me
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "John Doe",
    "email": "john@example.com",
    "age": 8,
    "totalScore": 1500,
    "level": 5,
    "isAdmin": false,
    "avatar": {
      "id": "...",
      "name": "Cool Avatar",
      "imageUrl": "https://..."
    },
    "stars": {
      "remaining": 4,
      "resetAt": "2026-01-14T10:30:00.000Z"
    }
  }
}
```

**Note:** The `stars` object shows the user's current star balance and when it will reset.

#### Get User by ID

```http
GET /api/users/:id
Authorization: Bearer <token>
```

#### Update User

```http
PUT /api/users/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "John Updated",
  "age": 9
}
```

---

### Avatar Routes

#### Get All Avatars

```http
GET /api/avatars
Authorization: Bearer <token>
```

**Note:** This endpoint returns avatars that are either pre-defined (system avatars) or created by the requesting user. Users will not see avatars uploaded by other users unless they are marked as pre-defined.

**Response:**

```json
{
  "success": true,
  "count": 5,
  "data": [
    {
      "id": "...",
      "name": "Cool Cat",
      "imageUrl": "https://bucket.s3.amazonaws.com/avatars/cool-cat.png",
      "isActive": true,
      "pre_defined": true,
      "createdBy": "user_id",
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

#### Get Avatar by ID

```http
GET /api/avatars/:id
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Cool Cat",
    "imageUrl": "https://bucket.s3.amazonaws.com/avatars/cool-cat.png",
    "isActive": true,
    "pre_defined": true,
    "createdBy": "user_id",
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Create Avatar

```http
POST /api/avatars
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Cool Cat",
  "imageUrl": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "pre_defined": false
}
```

**Parameters:**

- `name` (required): Name of the avatar
- `imageUrl` (required): Base64 encoded image (will be uploaded to S3) or a direct S3 URL
- `pre_defined` (optional, default: `false`): Set to `true` to mark as a system avatar. **Admin only** - non-admin users will receive a 403 error if they try to set this to `true`

**Notes:**

- Any authenticated user can upload avatars
- The `createdBy` field is automatically set to the requesting user
- Only admins can create pre-defined avatars by setting `pre_defined: true`
- Pre-defined avatars are visible to all users, while regular avatars are only visible to their creator

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Cool Cat",
    "imageUrl": "https://bucket.s3.amazonaws.com/avatars/...",
    "isActive": true,
    "pre_defined": false,
    "createdBy": "user_id",
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Update Avatar (Admin Only)

```http
PUT /api/avatars/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Updated Avatar Name",
  "imageUrl": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
}
```

#### Delete Avatar (Admin Only)

```http
DELETE /api/avatars/:id
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "message": "Avatar deleted successfully",
  "data": {}
}
```

#### Assign Avatar to User

```http
PATCH /api/users/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "avatarId": "avatar_id_here"
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "John Doe",
    "email": "john@example.com",
    "age": 8,
    "totalScore": 100,
    "level": 2,
    "isAdmin": false,
    "avatar": {
      "id": "...",
      "name": "Cool Cat",
      "imageUrl": "https://bucket.s3.amazonaws.com/avatars/cool-cat.png"
    },
    "updatedAt": "..."
  }
}
```

**Note:** All user GET endpoints (GET /api/users, GET /api/users/:id, GET /api/users/me, POST /api/users/login, POST /api/users) now include the `avatar` object in the response if the user has an avatar assigned, and the `completedCourses` array containing IDs of courses the user has completed.

---

### Game Routes

#### Get All Games

```http
GET /api/games?type=match_card&level=1&difficulty=easy
Authorization: Bearer <token>
```

**Query Parameters:**

- `type` (optional): Game type filter
- `level` (optional): Level filter (1-10)
- `difficulty` (optional): easy, medium, hard

#### Get Game by ID

```http
GET /api/games/:id?skipStarDeduction=true
Authorization: Bearer <token>
```

**Query Parameters:**

- `skipStarDeduction` (optional): Set to `true` to skip star deduction (for nested activities)

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Match the Shapes",
    "type": "match_card",
    "level": 1,
    "difficulty": "easy",
    "content": { ... },
    "correctAnswer": { ... },
    "points": 10,
    "isActive": true
  },
  "stars": {
    "remaining": 4,
    "resetAt": "2026-01-14T10:30:00.000Z"
  }
}
```

**Note:** This endpoint costs **1 star** unless `skipStarDeduction=true` is provided.

#### Get Random Game

```http
GET /api/games/random?type=match_card&level=1&skipStarDeduction=true
Authorization: Bearer <token>
```

**Query Parameters:**

- `type` (optional): Game type filter
- `level` (optional): Level filter (1-10)
- `difficulty` (optional): easy, medium, hard
- `skipStarDeduction` (optional): Set to `true` to skip star deduction (for nested activities)

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Match the Shapes",
    "type": "match_card",
    "level": 1,
    "difficulty": "easy",
    "content": { ... },
    "correctAnswer": { ... },
    "points": 10,
    "isActive": true
  },
  "stars": {
    "remaining": 4,
    "resetAt": "2026-01-14T10:30:00.000Z"
  }
}
```

**Note:** This endpoint costs **1 star** unless `skipStarDeduction=true` is provided.

#### Create Game (Admin Only)

```http
POST /api/games
Authorization: Bearer <token>
Content-Type: application/json

{
  "type": "match_card",
  "level": 1,
  "difficulty": "easy",
  "content": { ... },
  "correctAnswer": { ... },
  "points": 10
}
```

#### Update Game (Admin Only)

```http
PUT /api/games/:id
Authorization: Bearer <token>
Content-Type: application/json
```

#### Delete Game (Admin Only)

```http
DELETE /api/games/:id
Authorization: Bearer <token>
```

---

### Progress Routes

#### Submit Game Attempt

```http
POST /api/progress
Authorization: Bearer <token>
Content-Type: application/json

{
  "userId": "user_id",
  "gameId": "game_id",
  "score": 85,
  "timeSpent": 45,
  "userAnswer": { ... },
  "isCorrect": true
}
```

#### Get User Progress

```http
GET /api/progress/user/:userId?limit=50&gameType=match_card
Authorization: Bearer <token>
```

#### Get User Statistics

```http
GET /api/progress/user/:userId/stats
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "data": {
    "totalGamesPlayed": 150,
    "totalScore": 1250,
    "averageScore": 83.3,
    "gamesCompleted": 140,
    "gamesByType": {
      "match_card": 25,
      "word_builder": 30
    },
    "averageTimePerGame": 35,
    "currentLevel": 13
  }
}
```

---

### Letter Routes

#### Get All Letters

```http
GET /api/letters?letter=A
Authorization: Bearer <token>
```

**Query Parameters:**

- `letter` (optional): Filter by specific letter (e.g., "A", "B")

**Response:**

```json
{
  "success": true,
  "count": 26,
  "data": [
    {
      "id": "...",
      "letter": "A",
      "letter_sound": "https://bucket.s3.amazonaws.com/letters/audio/abc123.mp3",
      "letter_video": "https://bucket.s3.amazonaws.com/letters/videos/xyz789.mp4",
      "words": [
        {
          "word": "Apple",
          "image": "https://bucket.s3.amazonaws.com/letters/def456.png",
          "audio": "https://bucket.s3.amazonaws.com/letters/audio/ghi789.mp3"
        }
      ],
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

#### Get Letter by ID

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
    "letter_sound": "https://bucket.s3.amazonaws.com/letters/audio/abc123.mp3",
    "letter_video": "https://bucket.s3.amazonaws.com/letters/videos/xyz789.mp4",
    "words": [
      {
        "word": "Apple",
        "image": "https://bucket.s3.amazonaws.com/letters/def456.png",
        "audio": "https://bucket.s3.amazonaws.com/letters/audio/ghi789.mp3"
      }
    ],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Create Letter (Admin Only)

```http
POST /api/letters
Authorization: Bearer <token>
Content-Type: application/json

{
  "letter": "A",
  "letter_sound": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4...",
  "letter_video": "data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQ...",
  "letter_video_start_second": 2,
  "letter_video_end_second": 1,
  "words": [
    {
      "word": "Apple",
      "image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
      "audio": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4..."
    },
    {
      "word": "Ant",
      "image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
      "audio": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4..."
    }
  ]
}
```

**Note:** The `letter_sound`, `letter_video`, `words[].image`, and `words[].audio` fields accept base64 encoded files which will be automatically uploaded to S3 and replaced with S3 URLs. Supported video formats: MP4, MPEG, MOV, AVI, WMV, WebM.

**Video Cropping (letter_video):**

- `letter_video_start_second`: Number of seconds to trim from the beginning (optional)
- `letter_video_end_second`: Number of seconds to trim from the end (optional)
- Example: A 10-second video with `start_second: 2` and `end_second: 1` will result in a 7-second video
- If cropping params exceed video duration, a 400 Bad Request error is returned

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "letter": "A",
    "letter_sound": "https://bucket.s3.amazonaws.com/letters/audio/abc123.mp3",
    "letter_video": "https://bucket.s3.amazonaws.com/letters/videos/xyz789.mp4",
    "words": [
      {
        "word": "Apple",
        "image": "https://bucket.s3.amazonaws.com/letters/def456.png",
        "audio": "https://bucket.s3.amazonaws.com/letters/audio/ghi789.mp3"
      }
    ],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Update Letter (Admin Only)

```http
PUT /api/letters/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "letter_sound": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4...",
  "letter_video": "data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQ...",
  "letter_video_start_second": 2,
  "letter_video_end_second": 1,
  "words": [
    {
      "word": "Apple",
      "image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
      "audio": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4..."
    }
  ]
}
```

**Note:** All fields are optional. Base64 encoded files (images, audio, video) will be automatically uploaded to S3. Video cropping params (`letter_video_start_second`, `letter_video_end_second`) can be used when uploading a new video.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "letter": "A",
    "letter_sound": "https://bucket.s3.amazonaws.com/letters/audio/abc123.mp3",
    "letter_video": "https://bucket.s3.amazonaws.com/letters/videos/xyz789.mp4",
    "words": [...],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Delete Letter (Admin Only)

```http
DELETE /api/letters/:id
Authorization: Bearer <token>
```

**Note:** This performs a soft delete (sets `isActive` to `false`).

**Response:**

```json
{
  "success": true,
  "message": "Letter deleted successfully",
  "data": {}
}
```

---

### Color Routes

Colors are used in the coloring book games. Each color has a name, hex code, and optional audio pronunciation.

#### Get All Colors

```http
GET /api/colors
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "count": 12,
  "data": [
    {
      "id": "...",
      "name": "Red",
      "hexCode": "#FF0000",
      "audio": "https://bucket.s3.amazonaws.com/colors/audio/red.mp3",
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    },
    {
      "id": "...",
      "name": "Blue",
      "hexCode": "#0000FF",
      "audio": "https://bucket.s3.amazonaws.com/colors/audio/blue.mp3",
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

#### Get Color by ID

```http
GET /api/colors/:id
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Red",
    "hexCode": "#FF0000",
    "audio": "https://bucket.s3.amazonaws.com/colors/audio/red.mp3",
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Create Color (Admin Only)

```http
POST /api/colors
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Red",
  "hexCode": "#FF0000",
  "audio": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4..."
}
```

**Required Fields:**

- `name` - Color name in English (minimum 2 characters)
- `hexCode` - Hex color code in format #RRGGBB (e.g., #FF0000)

**Optional Fields:**

- `audio` - Base64 encoded audio or S3 URL for color name pronunciation

**Note:** The `audio` field accepts base64 encoded audio which will be automatically uploaded to S3 and replaced with an S3 URL.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Red",
    "hexCode": "#FF0000",
    "audio": "https://bucket.s3.amazonaws.com/colors/audio/abc123.mp3",
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Update Color (Admin Only)

```http
PUT /api/colors/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Dark Red",
  "hexCode": "#8B0000",
  "audio": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4..."
}
```

**Note:** All fields are optional. Base64 encoded audio will be automatically uploaded to S3.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Dark Red",
    "hexCode": "#8B0000",
    "audio": "https://bucket.s3.amazonaws.com/colors/audio/def456.mp3",
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Delete Color (Admin Only)

```http
DELETE /api/colors/:id
Authorization: Bearer <token>
```

**Note:** This performs a soft delete (sets `isActive` to `false`).

**Response:**

```json
{
  "success": true,
  "message": "Color deleted successfully",
  "data": {}
}
```

---

### Coloring Book Routes

Coloring books are creative activities where users color SVG images. Each coloring book has an SVG file, theme, and audio that plays when completed.

#### Get All Coloring Books

```http
GET /api/coloring-books?theme=animals
Authorization: Bearer <token>
```

**Query Parameters:**

- `theme` (optional): Filter by theme (animals, nature, objects, vehicles, food, people, buildings, toys, other)

**Response:**

```json
{
  "success": true,
  "count": 5,
  "data": [
    {
      "id": "...",
      "name": "Lion",
      "svgImage": "https://bucket.s3.amazonaws.com/coloring-books/lion.svg",
      "finalResultAudio": "https://bucket.s3.amazonaws.com/coloring-books/audio/lion.mp3",
      "theme": "animals",
      "thumbnail": "https://bucket.s3.amazonaws.com/coloring-books/thumbnails/lion.png",
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    },
    {
      "id": "...",
      "name": "Tree",
      "svgImage": "https://bucket.s3.amazonaws.com/coloring-books/tree.svg",
      "finalResultAudio": "https://bucket.s3.amazonaws.com/coloring-books/audio/tree.mp3",
      "theme": "nature",
      "thumbnail": "https://bucket.s3.amazonaws.com/coloring-books/thumbnails/tree.png",
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

#### Get Coloring Book by ID

```http
GET /api/coloring-books/:id
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Lion",
    "svgImage": "https://bucket.s3.amazonaws.com/coloring-books/lion.svg",
    "finalResultAudio": "https://bucket.s3.amazonaws.com/coloring-books/audio/lion.mp3",
    "theme": "animals",
    "thumbnail": "https://bucket.s3.amazonaws.com/coloring-books/thumbnails/lion.png",
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Create Coloring Book (Admin Only)

```http
POST /api/coloring-books
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Lion",
  "svgImage": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPi4uLjwvc3ZnPg==",
  "finalResultAudio": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4...",
  "theme": "animals",
  "thumbnail": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
}
```

**Required Fields:**

- `name` - Object/scene name (minimum 2 characters)
- `svgImage` - Base64 encoded SVG or S3 URL. SVG must have defined regions/paths for coloring
- `theme` - Category (animals, nature, objects, vehicles, food, people, buildings, toys, other)

**Optional Fields:**

- `finalResultAudio` - Base64 encoded audio or S3 URL for object name pronunciation (plays when coloring is complete)
- `thumbnail` - Base64 encoded image or S3 URL for preview thumbnail

**Note:**

- The SVG file should contain defined regions/paths with IDs that the mobile app can identify and allow users to color
- Mobile app handles the coloring logic - the API only stores and serves the SVG file and metadata
- Base64 encoded files (SVG, audio, images) will be automatically uploaded to S3

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Lion",
    "svgImage": "https://bucket.s3.amazonaws.com/coloring-books/abc123.svg",
    "finalResultAudio": "https://bucket.s3.amazonaws.com/coloring-books/audio/def456.mp3",
    "theme": "animals",
    "thumbnail": "https://bucket.s3.amazonaws.com/coloring-books/thumbnails/ghi789.png",
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Update Coloring Book (Admin Only)

```http
PUT /api/coloring-books/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Majestic Lion",
  "svgImage": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPi4uLjwvc3ZnPg==",
  "finalResultAudio": "data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4...",
  "theme": "animals",
  "thumbnail": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
}
```

**Note:** All fields are optional. Base64 encoded files will be automatically uploaded to S3.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Majestic Lion",
    "svgImage": "https://bucket.s3.amazonaws.com/coloring-books/jkl012.svg",
    "finalResultAudio": "https://bucket.s3.amazonaws.com/coloring-books/audio/mno345.mp3",
    "theme": "animals",
    "thumbnail": "https://bucket.s3.amazonaws.com/coloring-books/thumbnails/pqr678.png",
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Delete Coloring Book (Admin Only)

```http
DELETE /api/coloring-books/:id
Authorization: Bearer <token>
```

**Note:** This performs a soft delete (sets `isActive` to `false`).

**Response:**

```json
{
  "success": true,
  "message": "Coloring book deleted successfully",
  "data": {}
}
```

---

### Game Type Routes

Game types are fully manageable categories that define what types of games exist in the system. Unlike hardcoded enums, game types can be created, updated, and deleted through the API, giving you complete control over game categorization.

**How it works:**

- Each GameType has a unique `identifier` (e.g., "match_card", "word_builder") and a display `name` (e.g., "Match Card", "Word Builder")
- When creating a game, you reference the GameType's `identifier` in the game's `type` field
- The system validates that the game type exists before allowing game creation
- You can add new game types without modifying code - perfect for expanding your game library

**Example workflow:**

1. Admin creates GameType: `{ name: "Match Card", identifier: "match_card", coverImage: "..." }`
2. Admin creates games with `type: "match_card"`
3. Users can fetch all "Match Card" games via the GameType ID
4. To add a new game type, just create a new GameType - no code changes needed!

#### Get All Game Types

```http
GET /api/game-types
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "count": 3,
  "data": [
    {
      "id": "...",
      "name": "Match Card",
      "identifier": "match_card",
      "coverImage": "https://bucket.s3.amazonaws.com/game-types/match-card.png",
      "description": "Match pairs of cards",
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    },
    {
      "id": "...",
      "name": "Word Builder",
      "identifier": "word_builder",
      "coverImage": "https://bucket.s3.amazonaws.com/game-types/word-builder.png",
      "description": "Build words from letters",
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

#### Get Game Type by ID

```http
GET /api/game-types/:id
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Match Card",
    "identifier": "match_card",
    "coverImage": "https://bucket.s3.amazonaws.com/game-types/match-card.png",
    "description": "Match pairs of cards",
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Get Games by Game Type

```http
GET /api/game-types/:id/games?difficulty=easy&level=1
Authorization: Bearer <token>
```

**Query Parameters:**

- `difficulty` (optional): Filter by difficulty (easy, medium, hard)
- `level` (optional): Filter by level (1-10)

**Response:**

```json
{
  "success": true,
  "gameType": "Match Card",
  "identifier": "match_card",
  "count": 5,
  "data": [
    {
      "id": "...",
      "name": "Match the Shapes",
      "type": "match_card",
      "level": 1,
      "difficulty": "easy",
      "content": { ... },
      "correctAnswer": { ... },
      "points": 10,
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    },
    {
      "id": "...",
      "name": "Match the Colors",
      "type": "match_card",
      "level": 1,
      "difficulty": "easy",
      "content": { ... },
      "correctAnswer": { ... },
      "points": 10,
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

**Notes:**

- Returns all active games whose `type` field matches the GameType's `identifier`
- The response includes the `identifier` showing which game type is being filtered
- Can combine difficulty and level filters for more specific results

#### Create Game Type (Admin Only)

```http
POST /api/game-types
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Match Card",
  "identifier": "match_card",
  "coverImage": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "description": "Match pairs of cards to find matching items"
}
```

**Required Fields:**

- `name` - Display name for the game type (minimum 2 characters)
- `identifier` - Unique identifier using lowercase letters and underscores only (e.g., "match_card", "word_builder")
- `coverImage` - Base64 encoded image or S3 URL for cover image

**Optional Fields:**

- `description` - Description of what this game type involves

**Important Notes:**

- The `identifier` must be unique across all game types
- Once created, games can reference this identifier in their `type` field
- The system will validate that game types exist when creating/updating games
- The `coverImage` field accepts base64 encoded images which will be automatically uploaded to S3

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Match Card",
    "identifier": "match_card",
    "coverImage": "https://bucket.s3.amazonaws.com/game-types/abc123.png",
    "description": "Match pairs of cards to find matching items",
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

**Example: Creating Common Game Types**

```json
// Match Card
{ "name": "Match Card", "identifier": "match_card", "coverImage": "..." }

// Word Builder
{ "name": "Word Builder", "identifier": "word_builder", "coverImage": "..." }

// Odd One Out
{ "name": "Odd One Out", "identifier": "odd_one_out", "coverImage": "..." }

// Coloring Book
{ "name": "Coloring Book", "identifier": "coloring_book", "coverImage": "..." }
```

#### Update Game Type (Admin Only)

```http
PUT /api/game-types/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Advanced Match Card",
  "identifier": "match_card",
  "coverImage": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "description": "Updated description for match card games"
}
```

**Note:** All fields are optional. Base64 encoded images will be automatically uploaded to S3. If you change the `identifier`, make sure to update all games that reference the old identifier.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Advanced Match Card",
    "identifier": "match_card",
    "coverImage": "https://bucket.s3.amazonaws.com/game-types/def456.png",
    "description": "Updated description for match card games",
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Delete Game Type (Admin Only)

```http
DELETE /api/game-types/:id
Authorization: Bearer <token>
```

**Note:** This performs a soft delete (sets `isActive` to `false`).

**Response:**

```json
{
  "success": true,
  "message": "Game type deleted successfully",
  "data": {}
}
```

---

### Course Routes

#### Sequential Course Unlocking

Courses are unlocked sequentially based on their `order` field:

- The first course (lowest `order`) is always unlocked
- Other courses unlock when the user completes the previous course (by `order`)
- **Admin users** are exempt — all courses appear unlocked and accessible
- Each course in the list response includes an `isLocked` field
- Attempting to access a locked course via `GET /api/courses/:id` returns 403

#### Get All Courses

```http
GET /api/courses?level=1&difficulty=easy&path=1
Authorization: Bearer <token>
```

**Query Parameters:**

- `level` (optional): Level filter (1-10)
- `difficulty` (optional): easy, medium, hard
- `path` (optional): Path filter (positive integer)

**Response:**

```json
{
  "success": true,
  "count": 2,
  "data": [
    {
      "id": "...",
      "title": "Learn the Alphabet",
      "title_text_image": "https://bucket.s3.amazonaws.com/courses/title-image.png",
      "description": "Introduction to letters A-Z",
      "level": 1,
      "difficulty": "easy",
      "order": 1,
      "path": 1,
      "thumbnail": "https://bucket.example.com/thumbnails/alphabet.jpg",
      "background_image": "https://bucket.s3.amazonaws.com/courses/images/background.png",
      "duration": 3600,
      "introduction_video": "https://bucket.example.com/videos/intro.mp4",
      "introduction_text": "Welcome to the alphabet course!",
      "course_videos": [...],
      "games": ["game_id_1", "game_id_2"],
      "tasks": ["task_id_1", "task_id_2"],
      "isActive": true,
      "isLocked": false,
      "createdAt": "...",
      "updatedAt": "..."
    },
    {
      "id": "...",
      "title": "Numbers 1-10",
      "order": 2,
      "isLocked": true,
      "..."
    }
  ]
}
```

**Notes:**

- Courses are sorted by `order` (ascending)
- `isLocked: false` for the first course and any course whose predecessor is in the user's `completedCourses`
- Admin users always see `isLocked: false` for all courses

#### Complete Course

```http
POST /api/courses/:id/complete
Authorization: Bearer <token>
```

Marks a course as completed for the authenticated user. The course must be unlocked (accessible) for the user.

**Response:**

```json
{
  "success": true,
  "message": "Course completed successfully",
  "data": {
    "completedCourses": ["course_id_1", "course_id_2"]
  }
}
```

**Notes:**

- Returns success if the course is already completed (idempotent)
- Returns 403 if the course is locked for the user
- After completing course with order N, the course with order N+1 becomes unlocked

#### Get Course by ID

```http
GET /api/courses/:id
Authorization: Bearer <token>
```

**Note:** Returns 403 `FORBIDDEN` if the course is locked for the requesting user (non-admin). Admin users can access any course.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "title": "Learn the Alphabet",
    "title_text_image": "https://bucket.s3.amazonaws.com/courses/title-image.png",
    "description": "Introduction to letters A-Z",
    "level": 1,
    "difficulty": "easy",
    "path": 1,
    "thumbnail": "https://bucket.example.com/thumbnails/alphabet.jpg",
    "background_image": "https://bucket.s3.amazonaws.com/courses/images/background.png",
    "duration": 3600,
    "introduction_video": "https://bucket.example.com/videos/intro.mp4",
    "introduction_text": "Welcome to the alphabet course!",
    "course_videos": [
      {
        "title": "Letter A",
        "description": "Learn the letter A",
        "video_url": "https://bucket.example.com/videos/letter-a.mp4",
        "tests": [
          {
            "question": "What letter is this?",
            "options": ["A", "B", "C", "D"],
            "correct_answer": "A",
            "points": 10
          }
        ],
        "words": ["apple", "ant", "alligator"]
      }
    ],
    "games": [
      {
        "id": "...",
        "name": "Game Name",
        "type": "match_card"
      }
    ],
    "tasks": [
      {
        "id": "...",
        "title": "Task Title",
        "type": "assemble_sentence"
      }
    ],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Create Course (Admin Only)

```http
POST /api/courses
Authorization: Bearer <token>
Content-Type: multipart/form-data OR application/json

Form Fields (multipart/form-data):
- title: "Learn the Alphabet" (required)
- order: 1 (required) - Sequential order for course unlocking (unique, min: 1)
- path: 1 (required) - Path number for grouping courses (positive integer)
- title_text_image: base64 encoded image (optional) - Visual representation of the title
- description: "Introduction to letters A-Z" (optional)
- level: 1 (optional, default: 1)
- difficulty: "easy" (optional, default: "easy")
- duration: 3600 (optional)
- introduction_text: "Welcome to the alphabet course!" (optional)
- games: "[\"game_id1\", \"game_id2\"]" (optional) - JSON array of game IDs
- tasks: "[\"task_id1\", \"task_id2\"]" (optional) - JSON array of task IDs
- thumbnail: <image file> (optional)
- background_image: <image file> (optional) - Background image for the course
- introduction_video: <video file> (optional)
- introduction_video_start_second: 2 (optional) - Seconds to trim from beginning of introduction video
- introduction_video_end_second: 1 (optional) - Seconds to trim from end of introduction video
- course_videos: <video file 1> (optional, can upload multiple)
- course_videos: <video file 2> (optional)
- course_videos_data: JSON string with video metadata (required if uploading course_videos)

JSON Body (application/json) - For base64 uploads:
{
  "title": "Learn the Alphabet",
  "title_text_image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "background_image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "description": "Introduction to letters A-Z",
  "level": 1,
  "difficulty": "easy",
  "path": 1,
  "duration": 3600,
  "introduction_text": "Welcome to the alphabet course!",
  "games": ["game_id1", "game_id2"],
  "tasks": ["task_id1", "task_id2"]
}

> [!IMPORTANT]
> **Automatic Relationship Synchronization**: When you add task IDs to a course's `tasks` array, those tasks automatically have their `relatedCourse` field set to this course. Similarly, when you set `relatedCourse` on a task, it is automatically added to that course's `tasks` array. This bidirectional relationship is maintained automatically when tasks or courses are created, updated, or deleted.

Note: The title_text_image and background_image fields accept base64 encoded images (PNG, JPEG, GIF, WebP, SVG)
which will be automatically uploaded to S3 and replaced with the S3 URL.

Example course_videos_data:
[
  {
    "title": "Letter A",
    "description": "Learn the letter A",
    "start_second": 2,
    "end_second": 1,
    "tests": [
      {
        "question": "What letter is this?",
        "options": ["A", "B", "C", "D"],
        "correct_answer": "A",
        "points": 10
      }
    ],
    "words": ["apple", "ant", "alligator"]
  },
  {
    "title": "Letter B",
    "description": "Learn the letter B",
    "start_second": 0,
    "end_second": 0,
    "tests": [],
    "words": ["ball", "bat", "boat"]
  }
]

**Lesson Words (Pronunciation Practice):**
- `words`: Array of strings - pronunciation practice words for this lesson (optional)
- Example: `["apple", "ant", "alligator"]`
- All words must be non-empty strings
- Used for pronunciation exercises and vocabulary building

**Video Cropping:**
- `start_second`: Number of seconds to trim from the beginning of the video (optional)
- `end_second`: Number of seconds to trim from the end of the video (optional)
- Example: A 10-second video with `start_second: 2` and `end_second: 1` will result in a 7-second video (seconds 2-9)
- If cropping params exceed video duration, a 400 Bad Request error is returned
- Videos are re-encoded for frame-accurate cuts (output format: MP4)
```

**cURL Example:**

```bash
curl -X POST http://localhost:5000/api/courses \
  -H "Authorization: Bearer <token>" \
  -F "title=Learn the Alphabet" \
  -F "description=Introduction to letters A-Z" \
  -F "level=1" \
  -F "difficulty=easy" \
  -F "duration=3600" \
  -F "introduction_text=Welcome to the alphabet course!" \
  -F 'games=["game_id1", "game_id2"]' \
  -F 'tasks=["task_id1", "task_id2"]' \
  -F "thumbnail=@/path/to/thumbnail.jpg" \
  -F "introduction_video=@/path/to/intro.mp4" \
  -F "introduction_video_start_second=2" \
  -F "introduction_video_end_second=1" \
  -F "course_videos=@/path/to/letter-a.mp4" \
  -F "course_videos=@/path/to/letter-b.mp4" \
  -F 'course_videos_data=[{"title":"Letter A","description":"Learn the letter A","start_second":2,"end_second":1,"tests":[{"question":"What letter is this?","options":["A","B","C","D"],"correct_answer":"A","points":10}],"words":["apple","ant","alligator"]},{"title":"Letter B","description":"Learn the letter B","tests":[],"words":["ball","bat","boat"]}]'
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "title": "Learn the Alphabet",
    "title_text_image": "https://bucket.s3.amazonaws.com/courses/abc123.png",
    "background_image": "https://bucket.s3.amazonaws.com/courses/images/background.png",
    "thumbnail": "https://bucket.s3.amazonaws.com/courses/images/...",
    "introduction_video": "https://bucket.s3.amazonaws.com/courses/videos/...",
    "course_videos": [
      {
        "title": "Letter A",
        "description": "Learn the letter A",
        "video_url": "https://bucket.s3.amazonaws.com/courses/videos/...",
        "tests": [...],
        "words": ["apple", "ant", "alligator"]
      }
    ],
    ...
  }
}
```

#### Update Course (Admin Only)

```http
PUT /api/courses/:id
Authorization: Bearer <token>
Content-Type: multipart/form-data OR application/json

Form Fields (all optional):
- title: "Updated Course Title"
- title_text_image: base64 encoded image OR S3 URL - Visual representation of the title
- description: "Updated description"
- level: 2
- difficulty: "medium"
- path: 2 - Path number for grouping courses (positive integer)
- duration: 4000
- introduction_text: "Updated introduction"
- games: "[\"game_id1\", \"game_id2\"]" (replaces all existing games)
- tasks: "[\"task_id1\", \"task_id2\"]" (replaces all existing tasks)
- thumbnail: <new image file>
- background_image: <new image file> - Background image for the course
- introduction_video: <new video file>
- course_videos: <video file 1> (replaces all existing videos)
- course_videos: <video file 2>
- course_videos_data: JSON string with video metadata (required if uploading new course_videos)

JSON Body Example (application/json):
{
  "title": "Updated Course Title",
  "title_text_image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "background_image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "description": "Updated description"
}

Note:
- If you upload new course_videos, they will replace ALL existing course videos.
- If you want to keep existing videos, don't include the course_videos field.
- The title_text_image and background_image fields accept base64 encoded images which will be automatically uploaded to S3.
```

**cURL Example:**

```bash
curl -X PUT http://localhost:5000/api/courses/:id \
  -H "Authorization: Bearer <token>" \
  -F "title=Updated Course Title" \
  -F "description=Updated description" \
  -F "thumbnail=@/path/to/new-thumbnail.jpg"
```

#### Delete Course (Admin Only)

```http
DELETE /api/courses/:id
Authorization: Bearer <token>
```

**Response:**

```json
{
  "success": true,
  "message": "Course deleted successfully",
  "data": {}
}
```

---

### Task Routes

Tasks are interactive exercises for learning activities. Two types are supported:

- `assemble_sentence`: Students arrange words in the correct order to build sentences
- `fill_in_gaps`: Students fill in missing words in a sentence by selecting from multiple choice options

#### Get All Tasks

```http
GET /api/tasks?type=fill_in_gaps&level=1&difficulty=easy
Authorization: Bearer <token>
```

**Query Parameters:**

- `type` (optional): Task type filter (`assemble_sentence` or `fill_in_gaps`)
- `level` (optional): Level filter (1-10)
- `difficulty` (optional): easy, medium, hard

**Response:**

```json
{
  "success": true,
  "count": 5,
  "data": [
    {
      "id": "...",
      "type": "assemble_sentence",
      "title": "Build a Greeting Sentence",
      "description": "Learn to build simple greeting sentences",
      "level": 1,
      "difficulty": "easy",
      "resultSentence": "Hello, how are you?",
      "finalSentenceAudio": "https://bucket.s3.amazonaws.com/tasks/audio/hello-complete.mp3",
      "words": [
        {
          "word": "Hello",
          "audio": "https://bucket.s3.amazonaws.com/tasks/audio/hello.mp3",
          "order": 0
        },
        {
          "word": "how",
          "audio": "https://bucket.s3.amazonaws.com/tasks/audio/how.mp3",
          "order": 1
        },
        {
          "word": "are",
          "audio": "https://bucket.s3.amazonaws.com/tasks/audio/are.mp3",
          "order": 2
        },
        {
          "word": "you",
          "audio": "https://bucket.s3.amazonaws.com/tasks/audio/you.mp3",
          "order": 3
        }
      ],
      "correctSequence": [0, 1, 2, 3],
      "video": "https://bucket.s3.amazonaws.com/tasks/videos/instruction.mp4",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/instruction.mp3",
      "points": 10,
      "timeLimit": 60,
      "relatedLetters": [],
      "relatedCourse": null,
      "isActive": true,
      "createdBy": "user_id",
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

#### Get Task by ID

```http
GET /api/tasks/:id?shuffle=true
Authorization: Bearer <token>
```

**Query Parameters:**

- `shuffle` (optional): Shuffle words array for display (default: true). Set to `false` to get words in their original order.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "type": "assemble_sentence",
    "title": "Build a Greeting Sentence",
    "description": "Learn to build simple greeting sentences",
    "level": 1,
    "difficulty": "easy",
    "resultSentence": "Hello, how are you?",
    "finalSentenceAudio": "https://bucket.s3.amazonaws.com/tasks/audio/hello-complete.mp3",
    "words": [
      {
        "word": "you",
        "audio": "https://bucket.s3.amazonaws.com/tasks/audio/you.mp3",
        "order": 3
      },
      {
        "word": "Hello",
        "audio": "https://bucket.s3.amazonaws.com/tasks/audio/hello.mp3",
        "order": 0
      },
      {
        "word": "are",
        "audio": "https://bucket.s3.amazonaws.com/tasks/audio/are.mp3",
        "order": 2
      },
      {
        "word": "how",
        "audio": "https://bucket.s3.amazonaws.com/tasks/audio/how.mp3",
        "order": 1
      }
    ],
    "correctSequence": [0, 1, 2, 3],
    "video": "https://bucket.s3.amazonaws.com/tasks/videos/instruction.mp4",
    "audio": "https://bucket.s3.amazonaws.com/tasks/audio/instruction.mp3",
    "points": 10,
    "timeLimit": 60,
    "relatedLetters": [],
    "relatedCourse": null,
    "isActive": true,
    "createdBy": "user_id",
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

**Note:** When `shuffle=true` (default), the words array is randomized to make the task challenging. The `correctSequence` array indicates the correct order using the `order` values from each word object.

#### Get Random Task

```http
GET /api/tasks/random?type=fill_in_gaps&level=1&difficulty=easy
Authorization: Bearer <token>
```

**Query Parameters:**

- `type` (optional): Task type filter (`assemble_sentence` or `fill_in_gaps`)
- `level` (optional): Level filter (1-10)
- `difficulty` (optional): easy, medium, hard

**Response:** Returns a random task matching the filters. Response structure depends on task type (see Create Task examples above).

#### Create Task (Admin Only)

There are two task types: `assemble_sentence` and `fill_in_gaps`. Each has different required fields.

##### Type 1: Assemble Sentence Task

```http
POST /api/tasks
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Build a Greeting Sentence",
  "description": "Learn to build simple greeting sentences",
  "type": "assemble_sentence",
  "level": 1,
  "difficulty": "easy",
  "resultSentence": "Hello, how are you?",
  "finalSentenceAudio": "https://bucket.s3.amazonaws.com/tasks/audio/hello-complete.mp3",
  "words": [
    {
      "word": "Hello",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/hello.mp3",
      "order": 0
    },
    {
      "word": "how",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/how.mp3",
      "order": 1
    },
    {
      "word": "are",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/are.mp3",
      "order": 2
    },
    {
      "word": "you",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/you.mp3",
      "order": 3
    }
  ],
  "correctSequence": [0, 1, 2, 3],
  "video": "https://bucket.s3.amazonaws.com/tasks/videos/instruction.mp4",
  "audio": "https://bucket.s3.amazonaws.com/tasks/audio/instruction.mp3",
  "points": 10,
  "timeLimit": 60,
  "relatedLetters": ["letter_id_1", "letter_id_2"],
  "relatedCourse": "course_id"
}
```

**Required Fields (assemble_sentence):**

- `title` - Task title
- `type` - Must be `"assemble_sentence"`
- `resultSentence` - The correct complete sentence
- `finalSentenceAudio` - S3 URL or base64 encoded audio for the complete sentence
- `words` - Array of word objects (at least one required)
  - Each word must have: `word` (text), `audio` (S3 URL or base64), `order` (integer)
- `correctSequence` - Array of order numbers showing the correct sequence

##### Type 2: Fill in the Gaps Task

```http
POST /api/tasks
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Complete the Sentence",
  "description": "Fill in the missing words",
  "type": "fill_in_gaps",
  "level": 1,
  "difficulty": "easy",
  "sentence": "The cat sat on the mat",
  "sentenceAudio": "https://bucket.s3.amazonaws.com/tasks/audio/sentence.mp3",
  "gaps": [
    {
      "order": 2,
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/cat.mp3",
      "options": ["cat", "bat", "rat"],
      "correctAnswerIndex": 0
    },
    {
      "order": 5,
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/mat.mp3",
      "options": ["mat", "hat", "bat"],
      "correctAnswerIndex": 0
    }
  ],
  "video": "https://bucket.s3.amazonaws.com/tasks/videos/scene.mp4",
  "points": 15,
  "timeLimit": 120,
  "relatedLetters": ["letter_id_1"],
  "relatedCourse": "course_id"
}
```

**Required Fields (fill_in_gaps):**

- `title` - Task title
- `type` - Must be `"fill_in_gaps"`
- `sentence` - The complete original sentence (e.g., "The cat sat on the mat")
- `sentenceAudio` - S3 URL or base64 encoded audio for the complete sentence
- `gaps` - Array of gap objects (at least one required)
  - Each gap must have:
    - `order` (integer, 1-indexed) - Word position in the sentence
    - `audio` (string) - S3 URL or base64 encoded audio for the gap word
    - `options` (array of strings) - Multiple choice options (minimum 2)
    - `correctAnswerIndex` (integer, 0-indexed) - Index of the correct option

**How it works:**

- The `sentence` field stores the complete sentence
- Gap `order` indicates which word position to replace (1-indexed: 1 = first word, 2 = second word, etc.)
- The client should display the sentence with gap words replaced by underscores (e.g., "The \_**\_ sat on the \_\_**")
- Users select the correct word from the `options` array
- Answer is validated using `correctAnswerIndex`

**Validation:**

- Gap orders must not exceed the sentence word count
- `correctAnswerIndex` must be within the bounds of the `options` array
- No duplicate gap orders allowed
- At least 2 options required per gap

**Optional Fields (both types):**

- `description` - Task description
- `level` - Learning level (1-10, default: 1)
- `difficulty` - Task difficulty (easy/medium/hard, default: easy)
- `video` - S3 URL or base64 encoded instructional video (optional for both types)
- `audio` - S3 URL or base64 encoded additional audio (optional for assemble_sentence)
- `points` - Points awarded for completion (default: 10)
- `timeLimit` - Time limit in seconds (default: 60)
- `relatedLetters` - Array of related letter IDs
- `relatedCourse` - Related course ID

> [!IMPORTANT]
> **Automatic Relationship Synchronization**: When you set `relatedCourse` on a task, it is automatically added to that course's `tasks` array. Similarly, when you add a task ID to a course's `tasks` array, that task's `relatedCourse` field is automatically set. This bidirectional relationship is maintained automatically when tasks or courses are created, updated, or deleted.

**Notes:**

- Base64 encoded files (audio, video, images) in the request body will be automatically uploaded to S3
- The `createdBy` field is automatically set to the authenticated user
- For `assemble_sentence`: The `correctSequence` array must contain order numbers that exist in the `words` array
- For `fill_in_gaps`: All validations are performed automatically (gap order bounds, duplicate checks, etc.)

**Response (assemble_sentence):**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "type": "assemble_sentence",
    "title": "Build a Greeting Sentence",
    "resultSentence": "Hello, how are you?",
    "finalSentenceAudio": "https://bucket.s3.amazonaws.com/tasks/audio/...",
    "words": [...],
    "correctSequence": [0, 1, 2, 3],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

**Response (fill_in_gaps):**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "type": "fill_in_gaps",
    "title": "Complete the Sentence",
    "sentence": "The cat sat on the mat",
    "sentenceAudio": "https://bucket.s3.amazonaws.com/tasks/audio/...",
    "gaps": [
      {
        "order": 2,
        "audio": "https://bucket.s3.amazonaws.com/tasks/audio/...",
        "options": ["cat", "bat", "rat"],
        "correctAnswerIndex": 0
      },
      {
        "order": 5,
        "audio": "https://bucket.s3.amazonaws.com/tasks/audio/...",
        "options": ["mat", "hat", "bat"],
        "correctAnswerIndex": 0
      }
    ],
    "video": "https://bucket.s3.amazonaws.com/tasks/videos/...",
    "points": 15,
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Update Task (Admin Only)

Update any task field. The request body depends on the task type (`assemble_sentence` or `fill_in_gaps`).

**Example (assemble_sentence):**

```http
PUT /api/tasks/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Updated Task Title",
  "description": "Updated description",
  "level": 2,
  "difficulty": "medium",
  "resultSentence": "Hi, how are you doing?",
  "finalSentenceAudio": "https://bucket.s3.amazonaws.com/tasks/audio/hi-complete.mp3",
  "words": [
    {
      "word": "Hi",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/hi.mp3",
      "order": 0
    },
    {
      "word": "how",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/how.mp3",
      "order": 1
    },
    {
      "word": "are",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/are.mp3",
      "order": 2
    },
    {
      "word": "you",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/you.mp3",
      "order": 3
    },
    {
      "word": "doing",
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/doing.mp3",
      "order": 4
    }
  ],
  "correctSequence": [0, 1, 2, 3, 4],
  "points": 15,
  "timeLimit": 90
}
```

**Example (fill_in_gaps):**

```http
PUT /api/tasks/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Updated Fill in the Gaps",
  "sentence": "The dog ran to the park",
  "gaps": [
    {
      "order": 2,
      "audio": "https://bucket.s3.amazonaws.com/tasks/audio/dog.mp3",
      "options": ["dog", "cat", "bird"],
      "correctAnswerIndex": 0
    }
  ],
  "points": 20
}
```

**Note:** All fields are optional. Base64 encoded files will be automatically uploaded to S3 and replaced with S3 URLs. You can update any fields specific to the task type.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "title": "Updated Task Title",
    "level": 2,
    "difficulty": "medium",
    ...
  }
}
```

#### Delete Task (Admin Only)

```http
DELETE /api/tasks/:id
Authorization: Bearer <token>
```

**Note:** This performs a soft delete (sets `isActive` to `false`).

**Response:**

```json
{
  "success": true,
  "message": "Task deleted successfully",
  "data": {}
}
```

#### Evaluate Pronunciation

Evaluates the pronunciation of a spoken word using OpenAI. Returns a detailed score (0-100) with feedback on pronunciation accuracy.

```http
POST /api/tasks/evaluate-pronunciation
Authorization: Bearer <token>
Content-Type: multipart/form-data

Form Data:
- word: "hello" (required) - The target word to evaluate
- audio: <audio file> (required) - Recording of the pronunciation
```

**Supported Audio Formats:**

- MP3, WAV, OGG, WebM, AAC, M4A, FLAC
- Maximum file size: 25MB

**Response:**

```json
{
  "success": true,
  "data": {
    "target_word": "hello",
    "score": 85,
    "recognized_as": "hello",
    "issues": ["Slight vowel quality difference in /e/"],
    "tips": [
      "Try to hold the /e/ sound a bit longer",
      "Ensure clear /l/ articulation"
    ],
    "confidence": 0.95,
    "status": "ok"
  }
}
```

**Response Fields:**

- `target_word` - The word that was evaluated
- `score` - Pronunciation score from 0-100
  - 95-100: Native-like or near-perfect
  - 85-94: Clearly correct with minor issues
  - 70-84: Mostly correct but noticeable issues
  - 50-69: Mixed accuracy, multiple errors
  - 30-49: Major mispronunciation
  - 1-29: Mostly incorrect
  - 0: Unscorable (no audio/corrupted)
- `recognized_as` - What word the AI recognized (empty if unscorable)
- `issues` - Array of specific pronunciation problems identified
- `tips` - Array of actionable practice tips
- `confidence` - AI confidence level (0-1)
- `status` - Evaluation status:
  - `"ok"` - Successfully evaluated
  - `"unclear"` - Audio ambiguous but gradable
  - `"unscorable"` - Cannot evaluate (score will be 0)

**cURL Example:**

```bash
curl -X POST http://localhost:5000/api/tasks/evaluate-pronunciation \
  -H "Authorization: Bearer <token>" \
  -F "word=hello" \
  -F "audio=@/path/to/recording.mp3"
```

**Error Responses:**

Missing audio file (400):

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Audio file is required"
  }
}
```

Missing target word (400):

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Target word is required"
  }
}
```

API error (500):

```json
{
  "success": false,
  "error": {
    "code": "API_ERROR",
    "message": "OpenAI API quota exceeded",
    "details": "..."
  }
}
```

**Notes:**

- This endpoint does NOT cost stars - it's free to use
- Uses `OPENAI_PRONUNCIATION_MODEL` for OpenAI pronunciation evaluation (default: `gpt-audio`)
- Audio is processed synchronously (response may take a few seconds)
- Evaluation is based on General American or Standard British pronunciation standards
- The AI evaluates pronunciation only, not accent, speaker identity, or audio quality
- Requires `OPENAI_API_KEY` environment variable to be configured

---

#### Task Type: Fill in the Gaps - Visual Example

For a `fill_in_gaps` task with:

- Sentence: `"The cat sat on the mat"`
- Gaps at positions 2 (cat) and 5 (mat)

**How to display to user:**

```
The ____ sat on the ____
```

**Gap 1 (position 2):**

- Audio: [play cat.mp3]
- Options: [ cat ] [ bat ] [ rat ]
- Correct: cat (index 0)

**Gap 2 (position 5):**

- Audio: [play mat.mp3]
- Options: [ mat ] [ hat ] [ bat ]
- Correct: mat (index 0)

When the user selects their answers and submits, compare their selected indices with the `correctAnswerIndex` for each gap.

---

### Scene Routes (Drag & Drop)

Scenes are drag-and-drop activities where users drag objects to their correct drop zones on a background image. Each scene has a background image, draggable objects (each with its own instruction statement and image), and drop zones with normalized coordinates (0.0-1.0).

Scenes are also a game type — create a GameType with `identifier: "drag_and_drop"` and `GET /api/game-types/:id/games` will return scenes.

#### Get All Scenes

```http
GET /api/scenes?limit=20&offset=0
Authorization: Bearer <token>
```

**Query Parameters:**

- `limit` (optional): Number of scenes to return (1-100, default: 20)
- `offset` (optional): Number of scenes to skip (default: 0)

**Response:**

```json
{
  "success": true,
  "count": 2,
  "total": 10,
  "data": [
    {
      "id": "...",
      "image_url": "https://bucket.s3.amazonaws.com/scenes/background.png",
      "objects": [
        {
          "id": "...",
          "name": "cat",
          "statement": "Place the cat on the chair",
          "image_url": "https://bucket.s3.amazonaws.com/scenes/objects/cat.png"
        },
        {
          "id": "...",
          "name": "dog",
          "statement": "Put the dog under the table",
          "image_url": "https://bucket.s3.amazonaws.com/scenes/objects/dog.png"
        }
      ],
      "drop_zones": [...],
      "isActive": true,
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

#### Get Scene by ID

```http
GET /api/scenes/:id
Authorization: Bearer <token>
```

**Note:** This endpoint costs **1 star** unless `skipStarDeduction=true` is provided.

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "image_url": "https://bucket.s3.amazonaws.com/scenes/background.png",
    "objects": [
      {
        "id": "...",
        "name": "cat",
        "statement": "Place the cat on the chair",
        "image_url": "https://bucket.s3.amazonaws.com/scenes/objects/cat.png"
      },
      {
        "id": "...",
        "name": "dog",
        "statement": "Put the dog under the table",
        "image_url": "https://bucket.s3.amazonaws.com/scenes/objects/dog.png"
      }
    ],
    "drop_zones": [
      {
        "object_id": "...",
        "x_min": 0.1,
        "y_min": 0.2,
        "x_max": 0.4,
        "y_max": 0.5
      },
      {
        "object_id": "...",
        "x_min": 0.6,
        "y_min": 0.3,
        "x_max": 0.9,
        "y_max": 0.7
      }
    ],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  },
  "stars": {
    "remaining": 4,
    "resetAt": "2026-01-14T10:30:00.000Z"
  }
}
```

#### Create Scene (Admin Only)

```http
POST /api/scenes
Authorization: Bearer <token>
Content-Type: multipart/form-data

Form Fields:
- scene_image: <image file> (required) - Scene background image
- object_images: <image file 1> (required, multiple) - Object images (order must match objects_data)
- object_images: <image file 2>
- objects_data: '[{"name":"cat","statement":"Place the cat on the chair"},{"name":"dog","statement":"Put the dog under the table"}]' (required) - JSON array of object metadata with statements
- drop_zones: '[{"object_index":0,"x_min":0.1,"y_min":0.2,"x_max":0.4,"y_max":0.5},{"object_index":1,"x_min":0.6,"y_min":0.3,"x_max":0.9,"y_max":0.7}]' (required) - JSON array of drop zones
```

**objects_data Fields:**

- `name` - Object name (required)
- `statement` - Instruction for this object, e.g. "Place the cat on the chair" (required)

**Drop Zone Fields:**

- `object_index` - Index into the objects_data array (0-based)
- `x_min`, `y_min` - Top-left corner of the drop zone (normalized 0.0-1.0)
- `x_max`, `y_max` - Bottom-right corner of the drop zone (normalized 0.0-1.0)

**Validation:**

- Each object in `objects_data` must have `name` and `statement`
- All coordinates must be between 0.0 and 1.0
- `x_min` must be less than `x_max`, `y_min` must be less than `y_max`
- Number of `object_images` files must match length of `objects_data`
- Each `object_index` must be a valid index into `objects_data`

**cURL Example:**

```bash
curl -X POST http://localhost:5000/api/scenes \
  -H "Authorization: Bearer <token>" \
  -F "scene_image=@/path/to/background.png" \
  -F "object_images=@/path/to/cat.png" \
  -F "object_images=@/path/to/dog.png" \
  -F 'objects_data=[{"name":"cat","statement":"Place the cat on the chair"},{"name":"dog","statement":"Put the dog under the table"}]' \
  -F 'drop_zones=[{"object_index":0,"x_min":0.1,"y_min":0.2,"x_max":0.4,"y_max":0.5},{"object_index":1,"x_min":0.6,"y_min":0.3,"x_max":0.9,"y_max":0.7}]'
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "image_url": "https://bucket.s3.amazonaws.com/scenes/abc123.png",
    "objects": [
      {
        "id": "...",
        "name": "cat",
        "statement": "Place the cat on the chair",
        "image_url": "https://bucket.s3.amazonaws.com/scenes/objects/def456.png"
      },
      {
        "id": "...",
        "name": "dog",
        "statement": "Put the dog under the table",
        "image_url": "https://bucket.s3.amazonaws.com/scenes/objects/ghi789.png"
      }
    ],
    "drop_zones": [
      {
        "object_id": "...",
        "x_min": 0.1,
        "y_min": 0.2,
        "x_max": 0.4,
        "y_max": 0.5
      },
      {
        "object_id": "...",
        "x_min": 0.6,
        "y_min": 0.3,
        "x_max": 0.9,
        "y_max": 0.7
      }
    ],
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

#### Delete Scene (Admin Only)

```http
DELETE /api/scenes/:id
Authorization: Bearer <token>
```

**Note:** This performs a soft delete (sets `isActive` to `false`).

**Response:**

```json
{
  "success": true,
  "message": "Scene deleted successfully",
  "data": {}
}
```

---

## Game Types

### 1. Match Card

Match words with corresponding images or words.

### 2. Odd One Out

Identify the different item from a group.

### 3. Write the Letter

User draws letter correctly (drawing data stored, validation on frontend).

### 4. Word Builder

Drag and drop letters to form correct word.

**Simplified Creation:** Admin only needs to provide the word(s) - the system automatically:

- Splits words into individual letters
- Maps letter audio from pre-defined letter sounds (A-Z)
- Generates word pronunciation audio using OpenAI TTS and uploads to S3
- Auto-generates the `correctAnswer` structure

**Create Word Builder Game (Admin Only):**

```http
POST /api/games
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Build the Word: CAT",
  "type": "word_builder",
  "level": 1,
  "difficulty": "easy",
  "content": {
    "words": [
      { "word": "CAT" },
      { "word": "DOG" }
    ]
  },
  "points": 10
}
```

**Auto-Generated Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Build the Word: CAT",
    "type": "word_builder",
    "level": 1,
    "difficulty": "easy",
    "content": {
      "words": [
        {
          "word": "CAT",
          "word_audio": "https://bucket.s3.amazonaws.com/games/word_builder/audio/abc123.mp3",
          "letters": [
            {
              "letter": "C",
              "letter_audio": "https://bucket.s3.amazonaws.com/letters/audio/xxx.mp3"
            },
            {
              "letter": "A",
              "letter_audio": "https://bucket.s3.amazonaws.com/letters/audio/yyy.mp3"
            },
            {
              "letter": "T",
              "letter_audio": "https://bucket.s3.amazonaws.com/letters/audio/zzz.mp3"
            }
          ]
        },
        {
          "word": "DOG",
          "word_audio": "https://bucket.s3.amazonaws.com/games/word_builder/audio/def456.mp3",
          "letters": [
            {
              "letter": "D",
              "letter_audio": "https://bucket.s3.amazonaws.com/letters/audio/..."
            },
            {
              "letter": "O",
              "letter_audio": "https://bucket.s3.amazonaws.com/letters/audio/..."
            },
            {
              "letter": "G",
              "letter_audio": "https://bucket.s3.amazonaws.com/letters/audio/..."
            }
          ]
        }
      ]
    },
    "correctAnswer": {
      "words": [
        { "word": "CAT", "order": ["C", "A", "T"] },
        { "word": "DOG", "order": ["D", "O", "G"] }
      ]
    },
    "points": 10,
    "isActive": true
  }
}
```

**Note:**

- Word audio is generated using OpenAI TTS API (requires `OPENAI_API_KEY` in environment)
- Letter audio URLs are mapped from pre-defined letter sounds (A-Z only)
- Words are automatically converted to uppercase
- When `random: true`, letters within each word are shuffled on fetch

### 5. Shadow Match

Match objects with their shadows.

### 6. Color Match

Match colors correctly.

### 7. Sort It

Categorize cards into correct categories.

### 8. Group & Match

Categorization is a game where players identify and select items that belong to a specific target category.

### 8. Match pairs

User must match pairs. 4x4 grid

### 9. Coloring Book

Creative coloring activity where users color SVG images. No correct answer validation - purely creative.

**How it works:**

- Admin creates colors (Color collection) and coloring books (ColoringBook collection)
- Admin creates a game with type `coloring_book` that references a coloring book and available colors
- Mobile app fetches the SVG, parses regions client-side, displays color palette
- Users color creatively (no validation)
- When complete, plays the `finalResultAudio` from the coloring book

**Create Coloring Book Game (Admin Only):**

```http
POST /api/games
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Color the Lion",
  "type": "coloring_book",
  "level": 1,
  "difficulty": "easy",
  "content": {
    "coloringBookId": "67abc123...",
    "availableColors": [
      "67xyz111...",
      "67xyz222...",
      "67xyz333...",
      "67xyz444..."
    ]
  },
  "correctAnswer": {},
  "points": 10
}
```

**Required Fields:**

- `name` - Game name
- `type` - Must be `"coloring_book"`
- `difficulty` - easy, medium, hard
- `content.coloringBookId` - ID of the ColoringBook document
- `content.availableColors` - Array of Color IDs that users can choose from
- `correctAnswer` - Empty object (no validation for creative coloring)

**Optional Fields:**

- `level` - Learning level (1-10)
- `points` - Points awarded (default: 10)
- `timeLimit` - Time limit in seconds (optional)

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Color the Lion",
    "type": "coloring_book",
    "level": 1,
    "difficulty": "easy",
    "content": {
      "coloringBookId": "67abc123...",
      "availableColors": [
        "67xyz111...",
        "67xyz222...",
        "67xyz333...",
        "67xyz444..."
      ]
    },
    "correctAnswer": {},
    "points": 10,
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

**Mobile Integration Flow:**

1. Fetch game: `GET /api/games/:id` (type: coloring_book)
2. Fetch coloring book details: `GET /api/coloring-books/:coloringBookId`
3. Fetch all colors: `GET /api/colors` (filter by IDs in availableColors)
4. Display SVG image from coloring book
5. Parse SVG regions/paths client-side
6. Display color palette from fetched colors
7. User colors the image (creative, no validation)
8. Award points on completion
9. Play `finalResultAudio` from coloring book

**Note:**

- SVG region handling is done entirely on mobile - API only stores/serves the SVG file
- All colors in `availableColors` should exist in the Color collection
- Creative coloring means no "correct answer" validation

### 10. Image Select (Word to Image)

Listen to or read a word, then select the correct image from multiple choices. A multi-step game where each step presents a word and 4 image options.

**Create Image Select Game (Admin Only):**

```http
POST /api/games
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Word to Image",
  "type": "image_select",
  "level": 1,
  "difficulty": "easy",
  "content": {
    "title": "Word to Image",
    "steps": [
      {
        "step": 1,
        "word": "apple",
        "audio_url": "/audio/apple.mp3",
        "images": [
          { "id": "img_1", "url": "/images/apple.jpg", "is_correct": true },
          { "id": "img_2", "url": "/images/banana.jpg", "is_correct": false },
          { "id": "img_3", "url": "/images/grape.jpg", "is_correct": false },
          { "id": "img_4", "url": "/images/mango.jpg", "is_correct": false }
        ]
      },
      {
        "step": 2,
        "word": "cat",
        "audio_url": "/audio/cat.mp3",
        "images": [
          { "id": "img_1", "url": "/images/dog.jpg", "is_correct": false },
          { "id": "img_2", "url": "/images/cat.jpg", "is_correct": true },
          { "id": "img_3", "url": "/images/bird.jpg", "is_correct": false },
          { "id": "img_4", "url": "/images/fish.jpg", "is_correct": false }
        ]
      }
    ]
  },
  "correctAnswer": {
    "totalSteps": 2
  },
  "points": 10
}
```

**Required Fields:**

- `name` - Game name
- `type` - Must be `"image_select"`
- `difficulty` - easy, medium, hard
- `content.title` - Display title for the game
- `content.steps` - Array of step objects (at least 1)
  - `step` - Step number (integer)
  - `word` - The target word to match
  - `audio_url` - Audio pronunciation URL (optional)
  - `images` - Array of image options (at least 2, exactly 1 must be correct)
    - `id` - Image identifier
    - `url` - Image URL
    - `is_correct` - Boolean indicating the correct answer
- `correctAnswer.totalSteps` - Total number of steps in the game

**Optional Fields:**

- `level` - Learning level (1-10)
- `points` - Points awarded (default: 10)
- `timeLimit` - Time limit in seconds
- `random` - When `true`, step order and image order within each step are shuffled on fetch

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Word to Image",
    "type": "image_select",
    "level": 1,
    "difficulty": "easy",
    "content": {
      "title": "Word to Image",
      "steps": [
        {
          "step": 1,
          "word": "apple",
          "audio_url": "/audio/apple.mp3",
          "images": [
            { "id": "img_1", "url": "/images/apple.jpg", "is_correct": true },
            { "id": "img_2", "url": "/images/banana.jpg", "is_correct": false },
            { "id": "img_3", "url": "/images/grape.jpg", "is_correct": false },
            { "id": "img_4", "url": "/images/mango.jpg", "is_correct": false }
          ]
        }
      ]
    },
    "correctAnswer": {
      "totalSteps": 2
    },
    "points": 10,
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

**Mobile Integration Flow:**

1. Fetch game: `GET /api/games/:id` (type: image_select)
2. Display `content.title` as the game header
3. For each step, show the `word` text and play `audio_url`
4. Display the `images` array as selectable options
5. User taps the image they think matches the word
6. Validate against the image with `is_correct: true`
7. Proceed to next step on correct answer
8. Award points after all steps are completed

### 11. Rolling Select (Pick from Queue)

A scrolling/rolling queue of items where the user must pick the correct item for each step. Items are defined once and referenced by ID in each step.

**Create Rolling Select Game (Admin Only):**

```http
POST /api/games
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Pick from Queue",
  "type": "rolling_select",
  "level": 1,
  "difficulty": "easy",
  "content": {
    "title": "Pick from Queue",
    "items": [
      { "id": "item_1", "word": "apple",  "image_url": "/images/apple.jpg",  "audio_url": "/audio/apple.mp3" },
      { "id": "item_2", "word": "banana", "image_url": "/images/banana.jpg", "audio_url": "/audio/banana.mp3" },
      { "id": "item_3", "word": "grape",  "image_url": "/images/grape.jpg",  "audio_url": "/audio/grape.mp3" },
      { "id": "item_4", "word": "mango",  "image_url": "/images/mango.jpg",  "audio_url": "/audio/mango.mp3" }
    ],
    "steps": [
      { "step": 1, "target_item_id": "item_1" },
      { "step": 2, "target_item_id": "item_3" },
      { "step": 3, "target_item_id": "item_2" }
    ]
  },
  "correctAnswer": {
    "totalSteps": 3
  },
  "points": 10
}
```

**Required Fields:**

- `name` - Game name
- `type` - Must be `"rolling_select"`
- `difficulty` - easy, medium, hard
- `content.title` - Display title for the game
- `content.items` - Array of item objects (at least 2)
  - `id` - Unique item identifier
  - `word` - The item word/label
  - `image_url` - Image URL for the item
  - `audio_url` - Audio pronunciation URL (optional)
- `content.steps` - Array of step objects (at least 1)
  - `step` - Step number (integer)
  - `target_item_id` - ID of the correct item from the `items` array
- `correctAnswer.totalSteps` - Total number of steps in the game

**Validation:**

- Each `target_item_id` in steps must reference a valid `id` from the `items` array
- At least 2 items are required
- At least 1 step is required

**Optional Fields:**

- `level` - Learning level (1-10)
- `points` - Points awarded (default: 10)
- `timeLimit` - Time limit in seconds
- `random` - When `true`, step order and item order are shuffled on fetch

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "...",
    "name": "Pick from Queue",
    "type": "rolling_select",
    "level": 1,
    "difficulty": "easy",
    "content": {
      "title": "Pick from Queue",
      "items": [...],
      "steps": [...]
    },
    "correctAnswer": {
      "totalSteps": 3
    },
    "points": 10,
    "isActive": true,
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

**Mobile Integration Flow:**

1. Fetch game: `GET /api/games/:id` (type: rolling_select)
2. Display `content.title` as the game header
3. Show the `items` as a scrollable/rolling queue
4. For each step, announce the target word (play `audio_url` of the target item)
5. User selects the matching item from the queue
6. Validate by checking if selected item `id` matches `target_item_id`
7. Proceed to next step on correct answer
8. Award points after all steps are completed

## Error Handling

All errors follow a standard format:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error message",
    "details": {}
  }
}
```

**Error Codes:**

- `VALIDATION_ERROR` - Input validation failed
- `NOT_FOUND` - Resource not found
- `DUPLICATE_ENTRY` - Unique constraint violation
- `UNAUTHORIZED` - Authentication failed
- `FORBIDDEN` - Insufficient permissions
- `RATE_LIMITED` - No stars remaining (HTTP 429)
- `SERVER_ERROR` - Internal server error

## Chain Word Game

Word chain game between user and AI. User sends a word, AI responds with a word that starts with the last letter of the user's word. The next user word must start with the last letter of the AI word.

This game is returned in the games list with `type: "chain_word"`.

**List Endpoint:** `GET /api/games?type=chain_word`

### Play Round

**Endpoint:** `POST /game/play`

**Headers:**

```http
Authorization: Bearer <token>
```

**Request Body:**

```json
{
  "sessionId": "user-or-device-id",
  "word": "apple"
}
```

**Response:**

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

**Validation:**

- `sessionId` is recommended to keep each user's game state separate
- `word` is required
- Word must contain only English letters
- Word must not be repeated
- If AI returned `earth`, next user word must start with `h`
- If user sends wrong first letter, backend returns an error

**Error Example:**

```json
{
  "success": false,
  "error": {
    "code": "SERVER_ERROR",
    "message": "Word must start with \"h\""
  }
}
```

### Reset Game

**Endpoint:** `POST /game/reset`

Use this endpoint before starting a new chain game.

**Headers:**

```http
Authorization: Bearer <token>
```

**Request Body:**

```json
{
  "sessionId": "user-or-device-id"
}
```

**Response:**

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

### Socket Events

**Play:**

```json
{
  "event": "play",
  "data": {
    "sessionId": "user-or-device-id",
    "word": "apple"
  }
}
```

**Success Response Event:** `result`

**Error Response Event:** `error`

**Reset Event:** `reset`

**Mobile Integration Flow:**

1. Generate or reuse one `sessionId` for the current user/device
2. Call `POST /game/reset` with `sessionId` when opening the chain game screen
3. Display `data.aiAvatar` as the Chain Word AI avatar for this session
4. Send user word and `sessionId` to `POST /game/play`
5. Display `data.aiWord`
6. Save `data.nextRequiredLetter`
7. Next user word must start with `data.nextRequiredLetter`


.
