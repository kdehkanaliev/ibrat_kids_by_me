# Course Path Unlock Logic - Flutter Integration

This document explains how Flutter should handle course visibility and locking
after the backend path unlock update.

## Main Rule

Courses are grouped by `path` and ordered by `order`.

The next path is hidden until all active courses in the current path are
completed by the user.

Example:

- `path: 1` has 18 courses.
- `path: 2, order: 1` exists in the database.
- The user has completed only 17 courses from `path: 1`.
- Flutter will not receive any `path: 2` courses from `GET /api/courses`.
- After the user completes all 18 courses from `path: 1`, `path: 2` becomes visible.
- `path: 2, order: 1` should be shown as the next lesson, for example `Lesson 19`.

If `path: 1` has 19 courses, `path: 2, order: 1` becomes visible only after all
19 courses are completed. In that case it should be shown as `Lesson 20`.

## API Behavior

### Get All Courses

```http
GET /api/courses
Authorization: Bearer <token>
```

For regular users, the backend returns only visible paths.

Before the previous path is fully completed:

```json
{
  "success": true,
  "count": 18,
  "data": [
    {
      "id": "course-id-1",
      "title": "Course 1",
      "path": 1,
      "order": 1,
      "isLocked": false
    }
  ]
}
```

After the previous path is fully completed:

```json
{
  "success": true,
  "count": 19,
  "data": [
    {
      "id": "path-1-course-18",
      "title": "Path 1 Course 18",
      "path": 1,
      "order": 18,
      "isLocked": false
    },
    {
      "id": "path-2-course-1",
      "title": "Path 2 Course 1",
      "path": 2,
      "order": 1,
      "isLocked": false
    }
  ]
}
```

### Get Courses By Path

```http
GET /api/courses?path=2
Authorization: Bearer <token>
```

If `path 2` is not unlocked yet, the backend returns an empty list for regular
users:

```json
{
  "success": true,
  "count": 0,
  "data": []
}
```

Flutter should not show an error state for this. Treat it as "this path is not
available yet".

### Get Course By ID

```http
GET /api/courses/:id
Authorization: Bearer <token>
```

If Flutter tries to open a course from a hidden or locked path directly, the
backend returns:

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "This course is locked. Complete the previous courses first."
  }
}
```

Flutter should keep the user on the course list and refresh courses after this
response.

### Complete Course

```http
POST /api/courses/:id/complete
Authorization: Bearer <token>
```

After a course is completed, Flutter should call `GET /api/courses` again.

If the completed course was the last active course in the current path, the next
path will appear in the refreshed response.

## `isLocked` Behavior

The backend still returns `isLocked` for visible courses.

Flutter should:

- Hide paths that are not returned by the backend.
- Render returned courses with `isLocked: true` as locked.
- Allow opening returned courses with `isLocked: false`.
- Not create placeholder UI for hidden paths.

## Lesson Numbering

Flutter should calculate the displayed lesson number from the visible course
list order returned by the backend.

Recommended approach:

```dart
final visibleCourses = courses; // already sorted by backend: path ASC, order ASC

for (var index = 0; index < visibleCourses.length; index++) {
  final lessonNumber = index + 1;
  final course = visibleCourses[index];
  // Show: Lesson $lessonNumber
}
```

This keeps numbering correct:

- If `path 1` has 18 courses, `path 2 / order 1` becomes `Lesson 19`.
- If `path 1` has 19 courses, `path 2 / order 1` becomes `Lesson 20`.

## Important Notes

- Admin users can still see all paths.
- Regular users only receive paths they are allowed to see.
- Hidden paths are not sent with `isLocked: true`; they are removed from the
  course list response.
- Direct access to hidden courses is blocked by the backend.
- The old two-by-two lock behavior still applies inside visible courses.
