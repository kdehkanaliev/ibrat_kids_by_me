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
- Agar selection yuborilmasa va state check qilinsa, timeout = `lost`.
- 5 ta round to'g'ri yechilsa = `won`.
- So'zlar barcha active courselardan olinadi.
- Har yangi o'yinda 5 ta target so'z random va takrorsiz tanlanadi.
- To'g'ri javob ketma-ket ikki roundda bir xil lane'da kelmaydi.
- 3+ so'zli phrase'lar skip qilinadi.

## Word Source

Backend so'zlarni shu joydan yig'adi:
.
```txt
Course.course_videos[].words
```

Agar lesson ichida `words` bo'sh bo'lsa, backend lesson title'dan foydalanadi:

```txt
Course.course_videos[].title
```

Faqat 1 ta so'zdan iborat itemlar o'yinga kiradi.

Qoladi:

```txt
Apple
Banana
Chair
```

Skip bo'ladi:

```txt
Good morning
Teddy bear
My name is
Nice to meet you
How are you
```

## Audio

Har bir Rocket word database'da persistent `audio` fieldga ega:

```json
{
  "text": "Apple",
  "image": "https://bucket.s3.../apple.webp",
  "audio": "https://bucket.s3.../apple.mp3"
}
```

Audio fayllar oldindan generatsiya qilinib S3'ga yuklanadi:

```bash
npm run audio-choice:generate-audios
```

Mavjud audio URL'lar bo'lsa, yuqoridagi command ularni qayta ishlatadi. Hamma
Rocket audiolarini bir xil yangi ovozda qayta chiqarish uchun:

```bash
npm run audio-choice:regenerate-audios
```

Rocket audiolar uchun tanlangan ElevenLabs voice:

```txt
TTS_PROVIDER=elevenlabs
ELEVENLABS_VOICE_ID=XrExE9yKIg1WjnnlVkGX
ELEVENLABS_MODEL_ID=eleven_multilingual_v2
ELEVENLABS_OUTPUT_FORMAT=mp3_44100_128
```

O'yin ishlayotgan paytda TTS API chaqirilmaydi. Audio fieldi yoki rasmi yo'q
word Rocket roundlariga kiritilmaydi.

Flutter response formati o'zgarmagan. Frontend `round.audio` qiymatini audio
playerga source sifatida beradi. Backend DB'dagi S3 URL orqali audioni olib,
memory cache'da saqlaydi va Flutterga avvalgidek base64 data URL qaytaradi:

```txt
data:audio/mpeg;base64,...
```

## Public Test Page

Browserda test qilish uchun:

```txt
http://127.0.0.1:5001/audio-choice-rest/
```

Productionda mobile o'z UI'ini ishlatadi, bu sahifa faqat backend game flow test uchun.

## Game Type Integration

Bu o'yin boshqa game'lar qatorida dynamic game sifatida qaytadi. DB'ga alohida game seed qilish shart emas.

Mobile app o'yinni topish uchun game list yoki game type listdan foydalanadi. `type` va `identifier` qiymati:

```txt
audio_choice
```

Qo'llab-quvvatlanadigan discovery route'lar:

```http
GET /api/game-types
GET /api/game-types/audio_choice
GET /api/game-types/audio_choice/games
GET /api/games?type=audio_choice
GET /api/games/audio_choice
GET /api/games/random?type=audio_choice
```

Bu route'lar auth bilan ishlaydi:

```http
Authorization: Bearer <token>
```

`GET /api/game-types` yoki `GET /api/game-types/audio_choice` response ichida keladigan game type:

```json
{
  "id": "audio_choice",
  "name": "Audio Choice Rocket",
  "identifier": "audio_choice",
  "coverImage": "",
  "description": "Audio-based rocket lane selection game",
  "isActive": true,
  "isDynamic": true
}
```

Audio Choice cover image update qilish uchun admin route:

```http
PUT /api/game-types/audio_choice/cover-image
Authorization: Bearer <admin-token>
Content-Type: multipart/form-data
```

Form-data:

```txt
coverImage=<image file optional>
```

Qabul qilinadigan formatlar: JPEG, JPG, PNG, WebP, GIF, SVG. Agar `coverImage` file yuborilsa, backend rasmni darrov S3 bucketga yuklaydi va qaytgan URL'ni game type `coverImage` fieldiga yozadi. Agar file yuborilmasa, hozirgi `coverImage` o'zgarmaydi va game type qaytariladi. Agar oldin cover image bo'lsa va u backend S3 bucketidagi rasm bo'lsa, backend eski rasmni o'chirib yangi rasmni saqlaydi.

Chain Word uchun ham xuddi shu format:

```http
PUT /api/game-types/chain_word/cover-image
Authorization: Bearer <admin-token>
Content-Type: multipart/form-data
```

Form-data:

```txt
coverImage=<image file optional>
```

`GET /api/games?type=audio_choice`, `GET /api/games/audio_choice`, `GET /api/games/random?type=audio_choice`, yoki `GET /api/game-types/audio_choice/games` ichida keladigan game:

```json
{
  "id": "audio_choice",
  "name": "Audio Choice Rocket",
  "type": "audio_choice",
  "level": 1,
  "difficulty": "easy",
  "content": {
    "title": "Audio Choice Rocket",
    "mode": "rocket_audio_choice",
    "startEndpoint": "/game/audio-choice/start",
    "selectEndpoint": "/game/audio-choice/select",
    "stateEndpoint": "/game/audio-choice/state",
    "stopEndpoint": "/game/audio-choice/stop",
    "publicPreviewPath": "/audio-choice-rest/",
    "requiresSessionId": true,
    "requiresAuth": true,
    "totalRounds": 5,
    "optionsPerRound": 3,
    "secondsPerRound": 7,
    "inputMode": "rocket_lane_collision"
  },
  "correctAnswer": {
    "type": "dynamic"
  },
  "points": 10,
  "timeLimit": 35,
  "isActive": true,
  "isDynamic": true
}
```

Mobile app shu game object ichidagi `content.startEndpoint`, `content.selectEndpoint`, `content.stateEndpoint`, `content.stopEndpoint` orqali real o'yin flow'ni boshlaydi.

Lesson tugagandan keyingi flow:

```txt
1. Lesson tugaydi.
2. App game listdan `type: "audio_choice"` game'ni oladi yoki oldindan bilgan endpoint bilan start qiladi.
3. App `POST /game/audio-choice/start` chaqiradi.
4. Backend barcha active course'lardagi playable wordlardan 5 round tayyorlaydi.
5. User 5 roundni yutsa `won`, xato lane bo'lsa `lost`.
6. Agar selection umuman yuborilmasa va state check qilinsa, timeout bo'ladi.
```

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
      "correctAnswerId": "apple",
      "correctAnswerText": "Apple",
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
- Kerak bo'lsa `correctAnswerId` va `correctAnswerText`ni internal state'da saqlaydi.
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

`select` endpoint javobni timeoutdan oldin tekshiradi. Ya'ni 7 sekund tugaganda rocket wordga urilib, frontend selected word yuborsa, backend shu selected wordni qabul qiladi. Timeout faqat selection kelmasa va client `GET /game/audio-choice/state` orqali holatni tekshirsa qaytadi.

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
      "correctAnswerId": "pear",
      "correctAnswerText": "Pear",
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

Dynamic game and game list integration:

```txt
src/controllers/gameController.js
src/controllers/gameTypeController.js
src/routes/gameRoutes.js
src/routes/gameTypeRoutes.js
src/middleware/validators.js
src/middleware/upload.js
src/models/Game.js
src/store/audioChoice.store.js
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
