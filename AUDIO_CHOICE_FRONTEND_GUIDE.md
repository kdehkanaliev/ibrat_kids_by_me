# Audio Choice Game - Frontend Integration Guide

## Overview
Audio Choice game sessions are now persisted in Redis, which means they survive server restarts and maintain state across requests.

## Session Management

### Session ID Flow
1. **Start Game**: Frontend generates unique `sessionId` and sends to `/game/audio-choice/start`
2. **Store**: Backend stores session in Redis with 30-minute TTL
3. **Subsequent Requests**: Frontend sends same `sessionId` in `x-session-id` header

### How to Send Session ID

Add the `x-session-id` header to all requests:

```javascript
async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-session-id": sessionId,  // ← Send this in header
      ...(options.headers || {}),
    },
  });
  // ... rest of code
}
```

## Key API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/game/audio-choice/start` | POST | Initialize new game session |
| `/game/audio-choice/select` | POST | Select answer word |
| `/game/audio-choice/state` | GET | Get current game state |
| `/game/audio-choice/stop` | POST | Stop/cleanup game session |

## Response Format

All responses include `sessionId`:

```json
{
  "success": true,
  "data": {
    "sessionId": "audio-choice-1780576273927-4cfdf2d33f35b8",
    "round": { /* round data */ },
    "gameOver": { /* if game ended */ }
  }
}
```

## Error Handling

### Session Not Found (404)
**Cause**: Session expired (30 min) or never created
**Solution**: Call `/game/audio-choice/start` again to create new session

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Audio choice game session not found",
    "sessionId": "audio-choice-..."
  }
}
```

### Not Enough Words (400)
**Cause**: Database has fewer than 3 playable words
**Solution**: Add more single-word items to course videos

## Session Persistence

- **TTL**: 30 minutes (auto-cleanup after timeout)
- **Storage**: Redis
- **Survives**: Server restarts, browser tab refresh
- **Lost**: After 30 minutes of inactivity

## Best Practices

1. ✅ Generate `sessionId` on page load and reuse it
2. ✅ Always send `x-session-id` header
3. ✅ Handle 404 errors by restarting game
4. ✅ Call `/stop` endpoint when game ends to cleanup

## Example: Complete Game Flow

```javascript
// 1. Generate session ID
const sessionId = `audio-choice-${Date.now()}-${Math.random().toString(16).slice(2)}`;

// 2. Start game
const startResp = await fetch('/game/audio-choice/start', {
  method: 'POST',
  headers: {
    'x-session-id': sessionId,
    'Content-Type': 'application/json'
  }
});
const startData = await startResp.json();

// 3. Select answer
const selectResp = await fetch('/game/audio-choice/select', {
  method: 'POST',
  headers: {
    'x-session-id': sessionId,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    wordId: selectedOption.id,
    roundIndex: currentRound.roundIndex
  })
});
const selectData = await selectResp.json();

// 4. Stop game
await fetch('/game/audio-choice/stop', {
  method: 'POST',
  headers: {
    'x-session-id': sessionId,
    'Content-Type': 'application/json'
  }
});
```

## Debugging

Check server logs for session messages:
```
[Audio Choice] Session not found - sessionId: audio-choice-...
[Redis] Failed to get session audio-choice-...: <error>
```

If sessions persist longer than expected or aren't cleaning up, check Redis connection.
