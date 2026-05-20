# Audio Choice Rocket Game

Bu document mobile va frontend developerlar uchun audio-choice rocket game integration guide.

O'yin logikasi: backend audio orqali bitta target word beradi, frontend esa 3 ta tushayotgan word option ko'rsatadi. User rocketni chapga/o'ngga surib, audio orqali eshitgan to'g'ri word qatoriga olib kelishi kerak.

## Game Rules

- Har roundda 3 ta word tushadi.
- 1 tasi to'g'ri answer.
- 2 tasi distractor.
- To'g'ri answer audio orqali beriladi.
- User 7 sekund ichida rocketni to'g'ri word qatoriga olib kelishi kerak.
- Wrong answer = `lost`.
- Timeout = `lost`.
- 5 ta round to'g'ri yechilsa = `won`.
- So'zlar barcha active courselardan olinadi.
- 3+ so'zli phrase'lar skip qilinadi.

## Word Source

Backend so'zlarni shu joydan yig'adi:

```txt
Course.course_videos[].words
```

Agar lesson ichida `words` bo'sh bo'lsa, backend lesson title'dan foydalanadi:

```txt
Course.course_videos[].title
```

Faqat 1 yoki 2 so'zli itemlar o'yinga kiradi.

Qoladi:

```txt
Apple
Good morning
Teddy bear
```

Skip bo'ladi:

```txt
My name is
Nice to meet you
How are you
```

## Audio

Hozircha target word audio OpenAI TTS orqali generate qilinadi:

```txt
src/utils/tts.js
```

Backend audio'ni base64 data URL qilib qaytaradi:

```txt
data:audio/mpeg;base64,...
```

Frontend shu value'ni audio playerga source qilib beradi.

## Public Test Page

Browserda test qilish uchun:

```txt
http://127.0.0.1:5001/audio-choice-rest/
```

Productionda mobile o'z UI'ini ishlatadi, bu sahifa faqat backend game flow test uchun.

## REST API

REST API session-based ishlaydi. Frontend har requestda bitta session id yuborishi kerak.

Header:

```txt
Authorization: Bearer <token>
x-session-id: user-or-device-session-id
```

Agar mobile auth user bilan ishlayotgan bo'lsa, session id sifatida user id yoki device/session id ishlatish mumkin.
REST API route'lar `protect` middleware bilan himoyalangan, shuning uchun `Authorization` token majburiy.

### 1. Start Game

Request:

```http
POST /game/audio-choice/start
Content-Type: application/json
Authorization: Bearer <token>
x-session-id: user-or-device-session-id
```

Body:

```json
{}
```

Backend response:

```json
{
  "success": true,
  "data": {
    "sessionId": "user-or-device-session-id",
    "round": {
      "status": "playing",
      "roundIndex": 0,
      "roundNumber": 1,
      "totalRounds": 5,
      "secondsLimit": 7,
      "expiresAt": "2026-05-20T12:00:07.000Z",
      "audio": "data:audio/mpeg;base64,...",
      "options": [
        { "id": "apple", "text": "Apple" },
        { "id": "banana", "text": "Banana" },
        { "id": "grapes", "text": "Grapes" }
      ]
    }
  }
}
```

Frontend nima qiladi:

- `audio`ni play qiladi.
- `options`dagi 3 ta wordni tushiradi.
- Rocketni 3 qatordan birida ko'rsatadi.
- User left/right bilan rocketni suradi.
- `secondsLimit` oxirida rocket turgan qatordagi option uchun `select` endpoint chaqiradi.

### 2. Select Word

Bu endpoint user wordni qo'lda bosganda emas, rocket wordga urilganda chaqiriladi. Frontend rocket qaysi qator/lane'da turgan bo'lsa, o'sha lane'dagi `option.id`ni yuboradi.

Request:

```http
POST /game/audio-choice/select
Content-Type: application/json
Authorization: Bearer <token>
x-session-id: user-or-device-session-id
```

Body:

```json
{
  "wordId": "apple",
  "roundIndex": 0
}
```

Muhim: `roundIndex` yuborish kerak. Bu duplicate click yoki eski rounddan kelgan request keyingi roundni avtomatik o'tkazib yubormasligi uchun ishlatiladi.

Correct answer response, keyingi round bor bo'lsa:

```json
{
  "success": true,
  "data": {
    "sessionId": "user-or-device-session-id",
    "result": {
      "isCorrect": true,
      "roundIndex": 0,
      "selectedId": "apple",
      "correctAnswerId": "apple"
    },
    "round": {
      "status": "playing",
      "roundIndex": 1,
      "roundNumber": 2,
      "totalRounds": 5,
      "secondsLimit": 7,
      "expiresAt": "2026-05-20T12:00:14.000Z",
      "audio": "data:audio/mpeg;base64,...",
      "options": [
        { "id": "pear", "text": "Pear" },
        { "id": "apple", "text": "Apple" },
        { "id": "chair", "text": "Chair" }
      ]
    }
  }
}
```

Correct answer response, 5-round tugagan bo'lsa:

```json
{
  "success": true,
  "data": {
    "sessionId": "user-or-device-session-id",
    "result": {
      "isCorrect": true,
      "roundIndex": 4,
      "selectedId": "banana",
      "correctAnswerId": "banana"
    },
    "gameOver": {
      "status": "won",
      "reason": "completed",
      "roundIndex": 5,
      "totalRounds": 5,
      "correctAnswerId": "banana",
      "correctAnswerText": "Banana"
    }
  }
}
```

Wrong answer response:

```json
{
  "success": true,
  "data": {
    "sessionId": "user-or-device-session-id",
    "isCorrect": false,
    "gameOver": {
      "status": "lost",
      "reason": "wrong_answer",
      "roundIndex": 2,
      "totalRounds": 5,
      "correctAnswerId": "banana",
      "correctAnswerText": "Banana"
    }
  }
}
```

Stale selection response, ya'ni eski round requesti kelgan bo'lsa:

```json
{
  "success": true,
  "data": {
    "sessionId": "user-or-device-session-id",
    "stale": true,
    "message": "Selection ignored because it belongs to an old round",
    "roundIndex": 1,
    "totalRounds": 5,
    "expiresAt": "2026-05-20T12:00:14.000Z",
    "currentRound": {
      "options": [
        { "id": "pear", "text": "Pear" },
        { "id": "apple", "text": "Apple" },
        { "id": "chair", "text": "Chair" }
      ]
    }
  }
}
```

Frontend stale response kelsa hech narsa yutqazmasin, faqat requestni ignore qilsin.

### 3. Get State

Bu endpoint client timer tugaganda yoki game holatini tekshirish kerak bo'lganda chaqiriladi.

Request:

```http
GET /game/audio-choice/state
Authorization: Bearer <token>
x-session-id: user-or-device-session-id
```

Active round response:

```json
{
  "success": true,
  "data": {
    "sessionId": "user-or-device-session-id",
    "status": "playing",
    "roundIndex": 2,
    "totalRounds": 5,
    "expiresAt": "2026-05-20T12:00:21.000Z",
    "currentRound": {
      "options": [
        { "id": "banana", "text": "Banana" },
        { "id": "apple", "text": "Apple" },
        { "id": "grapes", "text": "Grapes" }
      ]
    }
  }
}
```

Timeout response:

```json
{
  "success": true,
  "data": {
    "sessionId": "user-or-device-session-id",
    "gameOver": {
      "status": "lost",
      "reason": "timeout",
      "roundIndex": 2,
      "totalRounds": 5,
      "correctAnswerId": "banana",
      "correctAnswerText": "Banana"
    }
  }
}
```

Session topilmasa:

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Audio choice game session not found"
  }
}
```

### 4. Stop Game

Request:

```http
POST /game/audio-choice/stop
Content-Type: application/json
Authorization: Bearer <token>
x-session-id: user-or-device-session-id
```

Body:

```json
{}
```

Response:

```json
{
  "success": true,
  "data": {
    "sessionId": "user-or-device-session-id",
    "gameOver": {
      "status": "stopped",
      "reason": "stopped",
      "roundIndex": 2,
      "totalRounds": 5,
      "correctAnswerId": "banana",
      "correctAnswerText": "Banana"
    }
  }
}
```

## Mobile Flow

Pseudo code:

```js
const sessionId = userId || deviceSessionId;

async function startGame() {
  const response = await api.post(
    "/game/audio-choice/start",
    {},
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-session-id": sessionId
      }
    }
  );

  showRound(response.data.round);
}

function showRound(round) {
  playAudio(round.audio);
  renderFallingWords(round.options);
  resetRocketToMiddleLane();
  startTimer(round.secondsLimit);
}

function onLeftButtonPress() {
  moveRocketLeft();
}

function onRightButtonPress() {
  moveRocketRight();
}

async function onWordHitsRocket(round) {
  disableOptions();
  const option = round.options[currentRocketLane];

  const response = await api.post(
    "/game/audio-choice/select",
    {
      wordId: option.id,
      roundIndex: round.roundIndex
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-session-id": sessionId
      }
    }
  );

  if (response.data.stale) {
    return;
  }

  if (response.data.round) {
    showRound(response.data.round);
    return;
  }

  if (response.data.gameOver) {
    showGameOver(response.data.gameOver);
  }
}

async function onTimerEnd() {
  const response = await api.get("/game/audio-choice/state", {
    headers: {
      Authorization: `Bearer ${token}`,
      "x-session-id": sessionId
    }
  });

  if (response.data.gameOver) {
    showGameOver(response.data.gameOver);
  }
}
```

## Backend Files

REST controller:

```txt
src/controllers/game.controller.js
```

REST/public route registration:

```txt
server.js
```

Public browser test page:

```txt
public/audio-choice-rest/index.html
public/audio-choice-rest/app.js
public/audio-choice-rest/styles.css
```

Socket version:

```txt
src/sockets/audioChoice.socket.js
```

TTS helper:

```txt
src/utils/tts.js
```
