# Firebase Auth - Flutter Integration Guide

This app uses Firebase Authentication only to prove the user's identity. After
Firebase signs the user in, Flutter must send the Firebase `idToken` to the
Express backend. The backend verifies it with Firebase Admin SDK, creates or
finds the user, and returns the app's normal JWT tokens.

Do not send Google OAuth tokens or Apple identity tokens directly to the backend
for the new flow. Send only the Firebase ID token to `/auth/firebase`.

## Backend Endpoint

Production base URL:

```text
https://enthusiastic-vibrancy-production-5bac.up.railway.app
```

Firebase auth endpoint:

```http
POST /auth/firebase
Content-Type: application/json
```

Request body:

```json
{
  "idToken": "FIREBASE_ID_TOKEN"
}
```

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
      "avatar": {
        "imageUrl": "https://..."
      },
      "completedCourses": []
    },
    "token": "BACKEND_JWT_ACCESS_TOKEN",
    "accessToken": "BACKEND_JWT_ACCESS_TOKEN",
    "refreshToken": "BACKEND_JWT_REFRESH_TOKEN"
  }
}
```

The app should use `data.accessToken` as the API bearer token. `data.token` is
kept for compatibility and has the same value as `data.accessToken`.

## Required Flutter Packages

Use the package versions already approved by the Flutter project. Typical
packages are:

```bash
flutter pub add firebase_core firebase_auth google_sign_in sign_in_with_apple crypto dio flutter_secure_storage
```

`dio` can be replaced with the project's existing HTTP client.

## Firebase Project Setup

Flutter must use the same Firebase project as the backend:

```text
koko-f79cd
```

Required Firebase Console setup:

- Enable Authentication in Firebase Console.
- Enable the Google sign-in provider.
- Enable the Apple sign-in provider if Apple login is supported.
- Add the Android app package name in Firebase project settings.
- Add the iOS app bundle ID in Firebase project settings.
- Add Android SHA-1 and SHA-256 fingerprints for Google sign-in.
- Download and add `google-services.json` to Android.
- Download and add `GoogleService-Info.plist` to iOS.
- For Apple, enable the Sign in with Apple capability in the Apple Developer
  account and in Xcode.

## Flutter Initialization

Initialize Firebase before the app starts:

```dart
import 'package:firebase_core/firebase_core.dart';
import 'firebase_options.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await Firebase.initializeApp(
    options: DefaultFirebaseOptions.currentPlatform,
  );

  runApp(const App());
}
```

Generate `firebase_options.dart` with FlutterFire CLI if the project uses that
workflow:

```bash
flutterfire configure
```

## Google Sign-In Flow

1. Sign in with Google through Firebase Auth.
2. Read the Firebase user from `FirebaseAuth`.
3. Get the Firebase ID token from the Firebase user.
4. Send that token to the backend `/auth/firebase` endpoint.
5. Store the backend JWT tokens.

Example:

```dart
import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_sign_in/google_sign_in.dart';

Future<String> signInWithGoogleAndGetFirebaseIdToken() async {
  final googleUser = await GoogleSignIn(scopes: ['email']).signIn();

  if (googleUser == null) {
    throw Exception('Google sign-in was cancelled');
  }

  final googleAuth = await googleUser.authentication;
  final credential = GoogleAuthProvider.credential(
    accessToken: googleAuth.accessToken,
    idToken: googleAuth.idToken,
  );

  final userCredential =
      await FirebaseAuth.instance.signInWithCredential(credential);

  final user = userCredential.user;
  if (user == null) {
    throw Exception('Firebase user is missing after Google sign-in');
  }

  final idToken = await user.getIdToken();
  if (idToken == null || idToken.isEmpty) {
    throw Exception('Firebase ID token is missing');
  }

  return idToken;
}
```

## Apple Sign-In Flow

Before implementing Apple sign-in in Flutter, complete the Apple Developer and
Firebase setup in `APPLE_SIGN_IN_FIREBASE_SETUP.md`.

1. Sign in with Apple through Firebase Auth.
2. Request the email scope.
3. Get the Firebase ID token from the Firebase user.
4. Send that token to the backend `/auth/firebase` endpoint.
5. Store the backend JWT tokens.

If the app uses `sign_in_with_apple`, use the Firebase-compatible Apple
credential flow recommended by the Flutter/Firebase packages. Apple may only
return the user's full name on the first sign-in, so the app should not depend on
receiving the full name every time.

Example shape:

```dart
import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';

String generateNonce([int length = 32]) {
  const charset =
      '0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._';
  final random = Random.secure();

  return List.generate(
    length,
    (_) => charset[random.nextInt(charset.length)],
  ).join();
}

String sha256ofString(String input) {
  final bytes = utf8.encode(input);
  final digest = sha256.convert(bytes);
  return digest.toString();
}

Future<String> signInWithAppleAndGetFirebaseIdToken() async {
  final rawNonce = generateNonce();
  final nonce = sha256ofString(rawNonce);

  final appleCredential = await SignInWithApple.getAppleIDCredential(
    scopes: [
      AppleIDAuthorizationScopes.email,
      AppleIDAuthorizationScopes.fullName,
    ],
    nonce: nonce,
  );

  if (appleCredential.identityToken == null) {
    throw Exception('Apple identity token is missing');
  }

  final oauthCredential = OAuthProvider('apple.com').credential(
    idToken: appleCredential.identityToken,
    rawNonce: rawNonce,
  );

  final userCredential =
      await FirebaseAuth.instance.signInWithCredential(oauthCredential);

  final user = userCredential.user;
  if (user == null) {
    throw Exception('Firebase user is missing after Apple sign-in');
  }

  final idToken = await user.getIdToken();
  if (idToken == null || idToken.isEmpty) {
    throw Exception('Firebase ID token is missing');
  }

  return idToken;
}
```

## Send Firebase ID Token To Backend

Example with `dio`:

```dart
import 'package:dio/dio.dart';

const backendBaseUrl =
    'https://enthusiastic-vibrancy-production-5bac.up.railway.app';

class BackendAuthResult {
  BackendAuthResult({
    required this.user,
    required this.accessToken,
    required this.refreshToken,
  });

  final Map<String, dynamic> user;
  final String accessToken;
  final String refreshToken;
}

Future<BackendAuthResult> loginWithFirebaseIdToken(String idToken) async {
  final dio = Dio(
    BaseOptions(
      baseUrl: backendBaseUrl,
      headers: {'Content-Type': 'application/json'},
    ),
  );

  final response = await dio.post(
    '/auth/firebase',
    data: {'idToken': idToken},
  );

  final body = response.data as Map<String, dynamic>;
  if (body['success'] != true) {
    throw Exception('Backend Firebase auth failed');
  }

  final data = body['data'] as Map<String, dynamic>;

  return BackendAuthResult(
    user: data['user'] as Map<String, dynamic>,
    accessToken: data['accessToken'] as String,
    refreshToken: data['refreshToken'] as String,
  );
}
```

Complete Google example:

```dart
Future<BackendAuthResult> continueWithGoogle() async {
  final firebaseIdToken = await signInWithGoogleAndGetFirebaseIdToken();
  return loginWithFirebaseIdToken(firebaseIdToken);
}
```

Complete Apple example:

```dart
Future<BackendAuthResult> continueWithApple() async {
  final firebaseIdToken = await signInWithAppleAndGetFirebaseIdToken();
  return loginWithFirebaseIdToken(firebaseIdToken);
}
```

## Token Storage

After `/auth/firebase` succeeds, store these backend tokens securely:

- `data.accessToken`
- `data.refreshToken`

Recommended storage:

```text
flutter_secure_storage
```

For all protected backend API calls:

```http
Authorization: Bearer BACKEND_JWT_ACCESS_TOKEN
```

Do not use the Firebase ID token as the bearer token for normal backend APIs.
The Firebase ID token is only used once to exchange Firebase auth for backend
auth.

## Error Handling

Backend errors use this shape:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Firebase idToken is required"
  }
}
```

Important cases:

- `400 VALIDATION_ERROR`: missing `idToken`, or Firebase token has no email.
- `401 UNAUTHORIZED`: Firebase token is invalid or expired.
- `409 FIREBASE_ACCOUNT_CONFLICT`: the email is already linked to another
  Firebase UID.
- `500 SERVER_ERROR`: backend Firebase Admin configuration problem or server
  issue.

If a token is expired, sign in again or call `FirebaseAuth.instance.currentUser`
and request a fresh ID token before retrying:

```dart
final freshIdToken =
    await FirebaseAuth.instance.currentUser?.getIdToken(true);
```

## Provider Values

The backend stores Firebase's provider value from the verified token:

- `google.com`
- `apple.com`
- `password`

Flutter does not need to send the provider manually. The backend reads it from
the Firebase ID token.

## Implementation Checklist

- Configure Firebase for Android and iOS in the Flutter project.
- Enable Google provider in Firebase Authentication.
- Enable Apple provider in Firebase Authentication if Apple login is needed.
- Add Android SHA-1 and SHA-256 fingerprints for Google sign-in.
- Enable Sign in with Apple capability for iOS.
- Sign in through Firebase Auth in Flutter.
- Call `FirebaseAuth.instance.currentUser.getIdToken()` after sign-in.
- POST `{ "idToken": firebaseIdToken }` to `/auth/firebase`.
- Store backend `accessToken` and `refreshToken`.
- Use backend `accessToken` for normal API requests.
- Keep existing email/password login flow unchanged.

## What Not To Do

- Do not call `/auth/google` or `/auth/apple` for the new Firebase flow.
- Do not send Google `idToken` directly to `/auth/firebase`.
- Do not send Apple `identityToken` directly to `/auth/firebase`.
- Do not store Firebase service account credentials in Flutter.
- Do not hardcode backend JWTs, Firebase private keys, or service account data
  in the mobile app.
