# Audio Choice Rocket - Flutter Changes

Oldingi game flow o'zgarmadi. Faqat responsega image/audio assetlar qo'shildi.

## Nima Qo'shildi

`options` ichidagi har bir word endi `image` bilan keladi:

```json
{
  "id": "apple",
  "text": "apple",
  "image": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/images/apple.png"
}
```

To'g'ri javob uchun ham image alohida keladi:

```json
{
  "correctAnswerId": "apple",
  "correctAnswerText": "apple",
  "correctAnswerImage": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/images/apple.png"
}
```

`round.audio` endi upload qilingan S3 audio URL bo'lishi mumkin:

```json
{
  "audio": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/audio/apple.mp3"
}
```

## Start Response Fragment

```json
{
  "round": {
    "secondsLimit": 5,
    "audio": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/audio/apple.mp3",
    "correctAnswerId": "apple",
    "correctAnswerText": "apple",
    "correctAnswerImage": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/images/apple.png",
    "options": [
      {
        "id": "apple",
        "text": "apple",
        "image": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/images/apple.png"
      },
      {
        "id": "book",
        "text": "book",
        "image": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/images/book.png"
      },
      {
        "id": "cat",
        "text": "cat",
        "image": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/images/cat.png"
      }
    ]
  }
}
```

## Eslatma

- Oldingi `id`, `text`, `roundIndex`, `roundNumber`, `totalRounds`, `select`, `state`, `stop` logikasi o'zgarmadi.
- Agar image upload qilinmagan bo'lsa `image: ""` keladi.
- Agar audio upload qilinmagan bo'lsa backend hozircha eski audio fallbackni ishlatadi.
.i
.