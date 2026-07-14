# Apple Auth - Frontend Integration Guide

This guide is for the direct Apple social auth endpoint:

```http
POST /auth/apple
```

If the app is using the newer Firebase Auth flow, use
`FIREBASE_AUTH_FLUTTER_INTEGRATION.md` instead and send the Firebase `idToken`
to `/auth/firebase`.

## Backend Base URL

Production:

```text
https://enthusiastic-vibrancy-production-5bac.up.railway.app
```

Local development:

```text
http://localhost:3000
```

## Public Social Auth Config

Frontend can read the Apple client config from the backend:

```http
GET /auth/social-config
```

Example response:

```json
{
  "success": true,
  "data": {
    "googleClientId": "GOOGLE_CLIENT_ID",
    "appleClientId": "APPLE_SERVICE_OR_BUNDLE_ID",
    "appleRedirectUri": "https://example.com/social-auth-callback"
  }
}
```

Use `data.appleClientId` for Apple Sign in. For web, use
`data.appleRedirectUri` when it is present.

## Apple Auth Endpoint

```http
POST /auth/apple
Content-Type: application/json
```

Request body:

```json
{
  "identityToken": "APPLE_IDENTITY_TOKEN",
  "name": "User Name",
  "fullName": {
    "givenName": "User",
    "familyName": "Name"
  }
}
```

Required field:

- `identityToken`: Apple identity token returned by Sign in with Apple.

Optional fields:

- `name`: full display name. Send it when Apple returns it.
- `fullName.givenName`: first name from Apple.
- `fullName.familyName`: last name from Apple.

Apple usually returns the user's name only on the first successful sign-in, so
the frontend should send it when available and should not depend on receiving it
every time.

Successful response:

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "USER_ID",
      "name": "User Name",
      "email": "user@example.com",
      "age": null,
      "totalScore": 0,
      "level": 1,
      "isAdmin": false,
      "guest": false,
      "avatar": null,
      "completedCourses": []
    },
    "token": "BACKEND_JWT_ACCESS_TOKEN",
    "accessToken": "BACKEND_JWT_ACCESS_TOKEN",
    "refreshToken": "BACKEND_JWT_REFRESH_TOKEN"
  }
}
```

Use `data.accessToken` as the bearer token for normal backend API calls.
`data.token` is kept for compatibility and has the same value as
`data.accessToken`.

## Flutter Example

Required package:

```bash
flutter pub add sign_in_with_apple dio flutter_secure_storage
```

Sign in with Apple and send the identity token to the backend:

```dart
import 'package:dio/dio.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';

const backendBaseUrl =
    'https://enthusiastic-vibrancy-production-5bac.up.railway.app';

class AppleAuthResult {
  AppleAuthResult({
    required this.user,
    required this.accessToken,
    required this.refreshToken,
  });

  final Map<String, dynamic> user;
  final String accessToken;
  final String refreshToken;
}

Future<AppleAuthResult> continueWithApple() async {
  final appleCredential = await SignInWithApple.getAppleIDCredential(
    scopes: [
      AppleIDAuthorizationScopes.email,
      AppleIDAuthorizationScopes.fullName,
    ],
  );

  final identityToken = appleCredential.identityToken;
  if (identityToken == null || identityToken.isEmpty) {
    throw Exception('Apple identity token is missing');
  }

  final givenName = appleCredential.givenName;
  final familyName = appleCredential.familyName;
  final name = [givenName, familyName]
      .where((part) => part != null && part.trim().isNotEmpty)
      .join(' ');

  final dio = Dio(
    BaseOptions(
      baseUrl: backendBaseUrl,
      headers: {'Content-Type': 'application/json'},
    ),
  );

  final response = await dio.post(
    '/auth/apple',
    data: {
      'identityToken': identityToken,
      if (name.isNotEmpty) 'name': name,
      'fullName': {
        if (givenName != null) 'givenName': givenName,
        if (familyName != null) 'familyName': familyName,
      },
    },
  );

  final body = response.data as Map<String, dynamic>;
  if (body['success'] != true) {
    throw Exception('Backend Apple auth failed');
  }

  final data = body['data'] as Map<String, dynamic>;

  return AppleAuthResult(
    user: data['user'] as Map<String, dynamic>,
    accessToken: data['accessToken'] as String,
    refreshToken: data['refreshToken'] as String,
  );
}
```

## Web Example

Load Apple config:

```js
async function loadSocialConfig(baseUrl) {
  const response = await fetch(`${baseUrl}/auth/social-config`);
  const body = await response.json();

  if (!response.ok || body.success !== true) {
    throw new Error(body.error?.message || 'Could not load social config');
  }

  return body.data;
}
```

Load the Apple JS SDK:

```js
function loadAppleScript() {
  return new Promise((resolve, reject) => {
    const existing = document.getElementById('apple-signin');
    if (existing) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.id = 'apple-signin';
    script.src =
      'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';
    script.async = true;
    script.defer = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}
```

Sign in and call the backend:

```js
async function continueWithApple(baseUrl) {
  const config = await loadSocialConfig(baseUrl);

  if (!config.appleClientId) {
    throw new Error('Apple client ID is missing');
  }

  await loadAppleScript();

  window.AppleID.auth.init({
    clientId: config.appleClientId,
    scope: 'name email',
    redirectURI: config.appleRedirectUri || `${baseUrl}/social-auth-test/`,
    usePopup: true,
  });

  const appleResponse = await window.AppleID.auth.signIn();
  const identityToken = appleResponse?.authorization?.id_token;

  if (!identityToken) {
    throw new Error('Apple identity token is missing');
  }

  const appleName = appleResponse?.user?.name || {};
  const name = [appleName.firstName, appleName.lastName]
    .filter(Boolean)
    .join(' ');

  const response = await fetch(`${baseUrl}/auth/apple`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      identityToken,
      ...(name ? { name } : {}),
      fullName: {
        givenName: appleName.firstName,
        familyName: appleName.lastName,
      },
    }),
  });

  const body = await response.json();
  if (!response.ok || body.success !== true) {
    throw new Error(body.error?.message || 'Backend Apple auth failed');
  }

  return body.data;
}
```

## Token Storage

After `/auth/apple` succeeds, store these backend tokens securely:

- `data.accessToken`
- `data.refreshToken`

Recommended mobile storage:

```text
flutter_secure_storage
```

For protected backend API calls:

```http
Authorization: Bearer BACKEND_JWT_ACCESS_TOKEN
```

Do not use the Apple identity token as the bearer token for normal backend APIs.
The Apple identity token is only used once for login/register.

## Error Handling

Backend errors use this shape:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Apple identityToken is required"
  }
}
```

Important cases:

- `400 VALIDATION_ERROR`: missing `identityToken`.
- `401 UNAUTHORIZED`: invalid Apple token or token payload.
- `409 SOCIAL_ACCOUNT_CONFLICT`: email is already linked to another Apple
  account.
- `500 SERVER_ERROR`: `APPLE_CLIENT_ID` or `APPLE_CLIENT_IDS` is not configured
  on the backend.

## Implementation Checklist

- Enable Sign in with Apple in the Apple Developer account.
- Enable Sign in with Apple capability in Xcode for iOS.
- Configure the Apple Service ID and redirect URI for web or Android flows.
- Make sure backend `APPLE_CLIENT_ID` or `APPLE_CLIENT_IDS` matches the Apple
  token audience.
- Request both `email` and `fullName` scopes on the frontend.
- Send Apple `identityToken` to `POST /auth/apple`.
- Send `name` or `fullName` when Apple returns it.
- Store backend `accessToken` and `refreshToken`.
- Use backend `accessToken` for normal API requests.

## Quick Test

The backend includes a temporary browser tester:

```text
/social-auth-test/
```

Open it on the same host as the API, load config, choose Apple, sign in, and
confirm that `/auth/apple` returns `success: true`.
