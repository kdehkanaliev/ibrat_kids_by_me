import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js';

const state = {
  app: null,
  auth: null,
  config: null,
};

const baseUrlInput = document.getElementById('baseUrlInput');
const configButton = document.getElementById('configButton');
const configText = document.getElementById('configText');
const googleButton = document.getElementById('googleButton');
const appleButton = document.getElementById('appleButton');
const form = document.getElementById('authForm');
const tokenInput = document.getElementById('tokenInput');
const result = document.getElementById('result');
const statusBadge = document.getElementById('status');
const submitButton = document.getElementById('submitButton');
const clearButton = document.getElementById('clearButton');

const defaultBaseUrl =
  window.location.protocol === 'file:'
    ? 'http://localhost:3000'
    : window.location.origin;

baseUrlInput.value = defaultBaseUrl;

const setStatus = (text, tone = '') => {
  statusBadge.textContent = text;
  statusBadge.className = `status ${tone}`.trim();
};

const pretty = (value) => JSON.stringify(value, null, 2);

const getBaseUrl = () => baseUrlInput.value.trim().replace(/\/$/, '');

const isRealConfigValue = (value) => {
  return Boolean(value) && !String(value).startsWith('your_');
};

const compactConfig = (config) => {
  return Object.fromEntries(
    Object.entries(config || {}).filter(([, value]) => isRealConfigValue(value))
  );
};

const serializeFirebaseError = (error) => {
  const serialized = {
    code: error.code,
    message: error.message,
    name: error.name,
  };

  if (error.customData) {
    serialized.customData = error.customData;
  }

  const tokenResponse = error.customData?._tokenResponse;

  if (tokenResponse?.error) {
    serialized.firebaseServerError = tokenResponse.error;
  }

  if (tokenResponse?.error?.message) {
    serialized.firebaseServerMessage = tokenResponse.error.message;
  }

  return serialized;
};

const setProviderButtonsEnabled = (enabled) => {
  googleButton.disabled = !enabled;
  appleButton.disabled = !enabled;
};

const createProvider = (providerName) => {
  const provider =
    providerName === 'apple'
      ? new OAuthProvider('apple.com')
      : new GoogleAuthProvider();

  if (providerName === 'apple') {
    provider.addScope('email');
    provider.addScope('name');
  } else {
    provider.setCustomParameters({
      prompt: 'select_account',
    });
  }

  return provider;
};

const handleFirebaseCredential = async (credential) => {
  if (!credential?.user) {
    return;
  }

  const idToken = await credential.user.getIdToken(true);

  tokenInput.value = idToken;
  await sendFirebaseToken(idToken, {
    uid: credential.user.uid,
    email: credential.user.email,
    displayName: credential.user.displayName,
    providerId: credential.providerId,
  });
};

const initializeFirebase = () => {
  const firebaseWebConfig = compactConfig(state.config?.firebaseWebConfig);

  if (
    !firebaseWebConfig.apiKey ||
    !firebaseWebConfig.authDomain ||
    !firebaseWebConfig.projectId ||
    !firebaseWebConfig.appId
  ) {
    return false;
  }

  if (!state.app) {
    state.app = initializeApp(firebaseWebConfig);
    state.auth = getAuth(state.app);
  }

  return true;
};

const loadConfig = async () => {
  configButton.disabled = true;
  setStatus('Config');

  try {
    const response = await fetch(`${getBaseUrl()}/auth/firebase-config`);
    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error?.message || 'Could not load Firebase config');
    }

    state.config = data.data;
    const ready = initializeFirebase();

    setProviderButtonsEnabled(ready);
    configText.textContent = ready
      ? 'Firebase Web config ready'
      : `Firebase Web config missing: ${
          data.data.missingFirebaseWebConfig?.join(', ') || 'unknown'
        }`;
    setStatus('Ready', ready ? 'ok' : 'error');
  } catch (error) {
    state.config = null;
    setProviderButtonsEnabled(false);
    configText.textContent = 'Config load failed';
    setStatus('Config error', 'error');
    result.textContent = pretty({
      success: false,
      error: {
        message: error.message,
      },
    });
  } finally {
    configButton.disabled = false;
  }
};

const sendFirebaseToken = async (token, firebaseUser = null) => {
  submitButton.disabled = true;
  setProviderButtonsEnabled(false);
  setStatus('Sending');

  try {
    const response = await fetch(`${getBaseUrl()}/auth/firebase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ idToken: token }),
    });
    const data = await response.json();

    setStatus(
      response.ok ? 'OK' : String(response.status),
      response.ok ? 'ok' : 'error'
    );
    result.textContent = pretty({
      firebaseUser,
      backend: data,
    });
  } catch (error) {
    setStatus('Error', 'error');
    result.textContent = pretty({
      success: false,
      error: {
        message: error.message,
      },
    });
  } finally {
    submitButton.disabled = false;
    setProviderButtonsEnabled(Boolean(state.auth));
  }
};

const signInWithProvider = async (providerName) => {
  if (!state.auth && !initializeFirebase()) {
    setStatus('Missing', 'error');
    result.textContent = pretty({
      success: false,
      error: {
        message: 'Firebase Web config is missing',
      },
    });
    return;
  }

  const provider = createProvider(providerName);

  setProviderButtonsEnabled(false);
  setStatus(providerName === 'apple' ? 'Apple' : 'Google');

  try {
    const credential = await signInWithPopup(state.auth, provider);
    await handleFirebaseCredential(credential);
  } catch (error) {
    setStatus('Auth error', 'error');
    result.textContent = pretty({
      success: false,
      error: serializeFirebaseError(error),
      firebaseWebConfig: {
        authDomain: state.config?.firebaseWebConfig?.authDomain,
        projectId: state.config?.firebaseWebConfig?.projectId,
        hasApiKey: Boolean(state.config?.firebaseWebConfig?.apiKey),
        hasAppId: Boolean(state.config?.firebaseWebConfig?.appId),
      },
    });
  } finally {
    setProviderButtonsEnabled(Boolean(state.auth));
  }
};

configButton.addEventListener('click', loadConfig);
googleButton.addEventListener('click', () => signInWithProvider('google'));
appleButton.addEventListener('click', () => signInWithProvider('apple'));

clearButton.addEventListener('click', () => {
  result.textContent = '{}';
  setStatus('Ready');
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const token = tokenInput.value.trim();

  if (!token) {
    setStatus('Missing', 'error');
    result.textContent = pretty({
      success: false,
      error: {
        message: 'Firebase idToken is required',
      },
    });
    return;
  }

  await sendFirebaseToken(token);
});

setProviderButtonsEnabled(false);
loadConfig();
