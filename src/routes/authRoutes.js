const express = require('express');
const {
  appleAuth,
  firebaseAuth,
  firebaseAuthConfig,
  googleAuth,
  socialAuthConfig,
} = require('../controllers/authController');

const router = express.Router();

router.get('/social-config', socialAuthConfig);
router.get('/firebase-config', firebaseAuthConfig);

/**
 * @swagger
 * /auth/firebase:
 *   post:
 *     summary: Login or register with Firebase Authentication
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [idToken]
 *             properties:
 *               idToken: { type: string }
 *     responses:
 *       200:
 *         description: Firebase auth successful
 *       400:
 *         description: Missing token or email
 *       401:
 *         description: Invalid Firebase token
 */
router.post('/firebase', firebaseAuth);

/**
 * @swagger
 * /auth/google:
 *   post:
 *     summary: Login or register with Google
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [idToken]
 *             properties:
 *               idToken: { type: string }
 *     responses:
 *       200:
 *         description: Social auth successful
 *       400:
 *         description: Missing token
 *       401:
 *         description: Invalid token
 */
router.post('/google', googleAuth);

/**
 * @swagger
 * /auth/apple:
 *   post:
 *     summary: Login or register with Apple
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [identityToken]
 *             properties:
 *               identityToken: { type: string }
 *               name: { type: string }
 *               fullName:
 *                 type: object
 *                 properties:
 *                   givenName: { type: string }
 *                   familyName: { type: string }
 *     responses:
 *       200:
 *         description: Social auth successful
 *       400:
 *         description: Missing token
 *       401:
 *         description: Invalid token
 */
router.post('/apple', appleAuth);

module.exports = router;
