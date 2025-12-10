## API Documentation

### Authentication

All routes (except registration and login) require JWT authentication.

**Headers:**
```
Authorization: Bearer <token>
```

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
      "isAdmin": false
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
GET /api/games/:id
Authorization: Bearer <token>
```

#### Get Random Game
```http
GET /api/games/random?type=match_card&level=1
Authorization: Bearer <token>
```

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
GET /api/letters
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "count": 26,
  "data": [
    {
      "id": "...",
      "letter": "A",
      "letter_sound": "",
      "words": [
        {
          "word": "Apple",
          "image": "",
          "audio": ""
        }
      ],
      "createdAt": "...",
      "updatedAt": "..."
    },
    {
      "id": "...",
      "letter": "B",
      "letter_sound": "",
      "words": [
        {
          "word": "Bus",
          "image": "",
          "audio": ""
        }
      ],
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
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

### 5. Shadow Match
Match objects with their shadows.

### 6. Color Match
Match colors correctly.

### 7. Sort It
Categorize cards into correct categories.

### 8. Group & Match
Categorization is a game where players identify and select items that belong to a specific target category.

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
- `SERVER_ERROR` - Internal server error