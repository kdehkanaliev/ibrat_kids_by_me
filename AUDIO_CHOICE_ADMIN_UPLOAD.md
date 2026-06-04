# Audio Choice Rocket - Admin Upload Changes

Hozir qo'shilgan narsa: har bir word uchun image va audio upload qilish.

## Upload Image

```http
PUT /game/audio-choice/word-image
Authorization: Bearer <admin-token>
Content-Type: multipart/form-data
```

Form-data:

```txt
courseId=<course-id>
videoId=<course-video-id> yoki videoIndex=0
word=apple
image=<image file>
```

Qabul qilinadigan formatlar:

```txt
JPEG, JPG, PNG, WebP, GIF, SVG
```

## Upload Audio

```http
PUT /game/audio-choice/word-audio
Authorization: Bearer <admin-token>
Content-Type: multipart/form-data
```

Form-data:

```txt
courseId=<course-id>
videoId=<course-video-id> yoki videoIndex=0
word=apple
audio=<audio file>
```

Qabul qilinadigan formatlar:

```txt
MP3, WAV, OGG, WebM, AAC, M4A, FLAC
```

## Response

```json
{
  "success": true,
  "data": {
    "courseId": "665...",
    "videoId": "666...",
    "word": {
      "text": "apple",
      "image": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/images/apple.png",
      "audio": "https://bucket.s3.eu-north-1.amazonaws.com/audio-choice/words/audio/apple.mp3"
    }
  }
}
```

## Eslatma

- Bu route'lar `/api` ostida emas.
- Admin token kerak.
- Agar word oldin string bo'lsa, backend uni `{ text, image, audio }` objectga aylantiradi.
- Upload qilingandan keyin game response ichida shu image/audio qaytadi.
