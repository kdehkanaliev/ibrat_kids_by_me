# Audio Test Game - Mobile Developer Guide

## What is Audio Test?
After a user completes a course, an audio game automatically starts where the user must pronounce words from that course correctly. The app listens to the user's voice and checks if they said it right.

---

## Step 1: Mark Course as Complete

**When user finishes course, send this:**

```
POST /api/courses/{courseId}/complete
Header: Authorization: Bearer {token}
```

**Backend will respond:**
```json
{
  "success": true,
  "message": "Course completed successfully",
  "data": {
    "completedCourses": ["course-id-1", "course-id-2"]
  }
}
```

After this, the **audio game will automatically start**.

---

## Step 2: Connect Socket for Real-time Communication

**Connect to socket server with user ID:**

```
io('http://backend-url', {
  query: { userId: user.id }  // IMPORTANT: Pass user ID
})
```

---

## Step 3: Listen for Game Start Event

```
socket.on('course-completed', (data) => {
  // Game is starting for this course
  console.log(data.courseTitle) // "Greetings"
  console.log(data.courseId)    // Course ID
})
```

---

## Step 4: Game Events You'll Receive

### Game Started - Show the Word
```
socket.on('audio-test-game-state', (data) => {
  console.log(data.currentWord)  // What to say: "hello"
  console.log(data.currentIndex) // Word 1 of 5
  console.log(data.totalWords)   // 5 total words
  console.log(data.secondsLimit) // 7 seconds to speak
})
```

### User Said it Correctly - Next Word
```
socket.on('audio-test-next-word', (data) => {
  // Show celebration animation ✅
  // Prepare next word
})
```

### Game Ended
```
socket.on('audio-test-game-over', (data) => {
  console.log(data.reason) // "completed" = won, "timeout" = lost
})
```

### Show Feedback After Each Attempt
```
socket.on('audio-test-result', (data) => {
  console.log(data.targetWord)  // "hello"
  console.log(data.transcript)  // What user said: "hallo"
  console.log(data.isCorrect)   // true or false
  console.log(data.score)       // 0.85 (85% accuracy)
})
```

---

## Step 5: Send Voice Data

When user speaks and your Speech API captures it:

```
socket.emit('audio-test-transcript', {
  transcript: "hello",  // What Speech API recognized
  isFinal: true         // true when user finishes speaking
})
```

**The backend will respond with `audio-test-result` (see Step 4)**

---

## Step 6: Stop Game (Optional)

If user wants to quit:
```
socket.emit('audio-test-stop-game')
```

---

## How Accuracy Works

| Target | User Says | Accuracy | Result |
|--------|-----------|----------|--------|
| hello | hello | 100% | ✅ Correct |
| hello | hallo | 80% | ✅ Correct |
| hello | helo | 75% | ✅ Correct |
| hello | hi | 40% | ❌ Try again (need 45%+) |

**Minimum requirement: 45% accuracy**

---

## Game Rules

- **7 seconds** per word (if no response = lose)
- User must pronounce **all words correctly** to win
- No limit on attempts

---

## Complete Example Code Flow

```javascript
// 1. User completes course
const completeResponse = await fetch(
  'http://backend/api/courses/123/complete',
  {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  }
)

// 2. Connect socket
const socket = io('http://backend', {
  query: { userId: user.id }
})

// 3. Wait for game to start
socket.on('course-completed', (data) => {
  console.log(`Audio game starting for: ${data.courseTitle}`)
})

// 4. Game begins - show the word
socket.on('audio-test-game-state', (state) => {
  showWord(state.currentWord)
  startTimer(state.secondsLimit)
  startListeningToMicrophone()
})

// 5. User speaks - send it
function onSpeechResult(transcript, isFinal) {
  socket.emit('audio-test-transcript', {
    transcript,
    isFinal
  })
}

// 6. Get feedback
socket.on('audio-test-result', (result) => {
  if (result.isCorrect) {
    showSuccess()
  } else {
    showError(`Need ${Math.round(result.threshold * 100)}% accuracy`)
  }
})

// 7. Go to next word
socket.on('audio-test-next-word', () => {
  showCelebration()
})

// 8. Game over
socket.on('audio-test-game-over', (result) => {
  if (result.reason === 'completed') {
    showVictoryScreen()
  } else {
    showGameOver()
  }
})
```

---

## Checklist for Mobile Developer

- [ ] Connect Socket.IO with `userId` in query parameters
- [ ] Listen for `'course-completed'` event
- [ ] Listen for `'audio-test-game-state'` event (show current word)
- [ ] Listen for `'audio-test-result'` event (show feedback)
- [ ] Listen for `'audio-test-next-word'` event (show success)
- [ ] Listen for `'audio-test-game-over'` event (end game)
- [ ] Emit `'audio-test-transcript'` when user finishes speaking
- [ ] Emit `'audio-test-stop-game'` if user quits
- [ ] Add microphone permission handling
- [ ] Add timer countdown (7 seconds)

---

## FAQ

**Q: Where do I get the course ID?**
A: From the courses list you already fetch when displaying courses.

**Q: How do I know when to send transcript?**
A: When your device's Speech API completes (usually the `onResult` callback).

**Q: What if there are no words for a course?**
A: Backend will send error: `"Selected course has no words for audio test"` - make sure course has words in database.

**Q: User is out of time, what happens?**
A: Backend automatically loses the game after 7 seconds with reason: `"timeout"`

**Q: Can user try again?**
A: Yes, they can quit and replay - just do Step 1 again.
