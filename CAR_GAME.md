# Car Game API

This document explains how the backend endpoint for the Car Game works.

## Endpoint

```http
GET /api/carGame
```

This endpoint is protected. The frontend must send the logged-in user's token in the request headers:

```http
Authorization: Bearer <token>
```

If the token is missing or invalid, the backend returns `401 Unauthorized`.

## Game Type Identifier

Car Game is registered as a dynamic game with this identifier:

```txt
car_game
```

It is returned together with the other games and game types:

```http
GET /api/game-types
GET /api/game-types/car_game
GET /api/game-types/car_game/games
GET /api/games?type=car_game
GET /api/games/car_game
GET /api/games/random?type=car_game
PUT /api/game-types/car_game/audio
```

To attach this game to a course, add the dynamic game id to the course `games` array:

```json
{
  "games": ["car_game"]
}
```

## What This Endpoint Does

The endpoint collects the words needed for the Car Game from courses in the database.

For now, it only collects words from courses whose title contains one of these values:

- `greeting`
- `greetings`
- `greetting`
- `greettings`
- `food`
- `foods`

For example, if a course title is `Greetings`, `Kids Foods`, or `Food Words`, the backend will collect words from that course's `course_videos.words`.

## Where The Words Come From

The backend first finds active courses:

```js
Course.find({ isActive: true })
```

Then, for each matching course, it reads words from:

```js
course.course_videos[].words
```

Each word can be stored as a string:

```json
"apple"
```

Or as an object:

```json
{
  "text": "apple",
  "image": "https://..."
}
```

If the word is an object, the backend uses the `text` field first. If `text` does not exist, it checks `word` and then `name`.

## Response

Successful response:

```json
{
  "words": ["hello", "bye", "apple", "banana"]
}
```

The `words` array does not contain duplicate values. The backend uses a `Set` to remove repeated words.

## Car Sound Audio

Admins can upload the car sound from the Car Game game type edit screen.

The backend stores the uploaded audio URL on the `car_game` game type:

```json
{
  "identifier": "car_game",
  "audio": "https://..."
}
```

The upload endpoint expects multipart form data with an `audio` file field:

```http
PUT /api/game-types/car_game/audio
```

## Frontend Example

```js
const response = await fetch("/api/carGame", {
  method: "GET",
  headers: {
    Authorization: `Bearer ${token}`,
  },
});

const data = await response.json();
console.log(data.words);
```

## If The Words Array Is Empty

Check these things:

1. The course must have `isActive: true`.
2. The course title must contain a matching name such as `greetings` or `foods`.
3. The course must have `course_videos`.
4. The video must have a `words` array.
5. The frontend must send the auth token.

## Backend Files

Route:

```txt
src/routes/cargame.route.js
```

Controller:

```txt
src/controllers/cargame.controller.js
```

Dynamic game metadata:

```txt
src/controllers/gameController.js
src/controllers/gameTypeController.js
```
