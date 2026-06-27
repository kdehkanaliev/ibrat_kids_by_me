const state = {
  provider: 'google',
  config: null,
};

const googleTab = document.getElementById('googleTab');
const appleTab = document.getElementById('appleTab');
const tokenLabel = document.getElementById('tokenLabel');
const tokenInput = document.getElementById('tokenInput');
const baseUrlInput = document.getElementById('baseUrlInput');
const configButton = document.getElementById('configButton');
const configText = document.getElementById('configText');
const googleButton = document.getElementById('googleButton');
const appleButton = document.getElementById('appleButton');
const nameInput = document.getElementById('nameInput');
const appleNameRow = document.getElementById('appleNameRow');
const endpointText = document.getElementById('endpointText');
const form = document.getElementById('authForm');
const result = document.getElementById('result');
const statusBadge = document.getElementById('status');
const submitButton = document.getElementById('submitButton');
const clearButton = document.getElementById('clearButton');

const endpointByProvider = {
  google: '/auth/google',
  apple: '/auth/apple',
};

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

const loadScript = (src, id) => {
  const existing = document.getElementById(id);

  if (existing) {
    return existing.dataset.loaded === 'true'
      ? Promise.resolve()
      : new Promise((resolve, reject) => {
          existing.addEventListener('load', resolve, { once: true });
          existing.addEventListener('error', reject, { once: true });
        });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
};

const setProvider = (provider) => {
  state.provider = provider;
  const isGoogle = provider === 'google';

  googleTab.classList.toggle('active', isGoogle);
  appleTab.classList.toggle('active', !isGoogle);
  tokenLabel.textContent = isGoogle ? 'Google idToken' : 'Apple identityToken';
  tokenInput.placeholder = isGoogle
    ? 'Paste Google idToken here'
    : 'Paste Apple identityToken here';
  appleNameRow.classList.toggle('hidden', isGoogle);
  endpointText.textContent = endpointByProvider[provider];
  setStatus('Ready');
};

const sendSocialToken = async (provider, token, extras = {}) => {
  const endpoint = endpointByProvider[provider];
  const url = `${getBaseUrl()}${endpoint}`;
  const body =
    provider === 'google'
      ? { idToken: token }
      : {
          identityToken: token,
          ...extras,
        };

  submitButton.disabled = true;
  appleButton.disabled = true;
  setStatus('Sending');

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();

    setStatus(
      response.ok ? 'OK' : String(response.status),
      response.ok ? 'ok' : 'error'
    );
    result.textContent = pretty(data);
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
    updateAppleButtonState();
  }
};

const updateAppleButtonState = () => {
  const appleClientId = state.config?.appleClientId;
  const hasApple = isRealConfigValue(appleClientId);

  appleButton.disabled = !hasApple;
  appleButton.textContent = hasApple
    ? 'Sign in with Apple'
    : 'Apple client ID missing';
};

const renderGoogleButton = async () => {
  googleButton.innerHTML = '';

  const googleClientId = state.config?.googleClientId;

  if (!isRealConfigValue(googleClientId)) {
    googleButton.innerHTML =
      '<button class="disabled-provider" type="button" disabled>Google client ID missing</button>';
    return;
  }

  await loadScript('https://accounts.google.com/gsi/client', 'google-gsi');

  if (!window.google?.accounts?.id) {
    throw new Error('Google Identity Services did not load');
  }

  window.google.accounts.id.initialize({
    client_id: googleClientId,
    ux_mode: 'popup',
    use_fedcm_for_button: false,
    callback: async (response) => {
      if (!response.credential) {
        setStatus('No token', 'error');
        return;
      }

      setProvider('google');
      tokenInput.value = response.credential;
      await sendSocialToken('google', response.credential);
    },
  });

  window.google.accounts.id.renderButton(googleButton, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'signin_with',
    shape: 'rectangular',
    width: Math.min(360, googleButton.clientWidth || 320),
  });
};

const initializeProviderButtons = async () => {
  updateAppleButtonState();

  try {
    await renderGoogleButton();
  } catch (error) {
    googleButton.innerHTML =
      '<button class="disabled-provider" type="button" disabled>Google SDK failed</button>';
    result.textContent = pretty({
      success: false,
      error: {
        message: error.message,
      },
    });
  }
};

const loadConfig = async () => {
  configButton.disabled = true;
  setStatus('Config');

  try {
    const response = await fetch(`${getBaseUrl()}/auth/social-config`);
    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error?.message || 'Could not load social config');
    }

    state.config = data.data;

    const googleReady = isRealConfigValue(state.config.googleClientId);
    const appleReady = isRealConfigValue(state.config.appleClientId);
    configText.textContent = `Google: ${googleReady ? 'ready' : 'missing'} · Apple: ${
      appleReady ? 'ready' : 'missing'
    }`;

    await initializeProviderButtons();
    setStatus('Ready', googleReady || appleReady ? 'ok' : 'error');
  } catch (error) {
    state.config = null;
    configText.textContent = 'Config load failed';
    googleButton.innerHTML =
      '<button class="disabled-provider" type="button" disabled>Config missing</button>';
    updateAppleButtonState();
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

const signInWithApple = async () => {
  const appleClientId = state.config?.appleClientId;

  if (!isRealConfigValue(appleClientId)) {
    setStatus('Missing', 'error');
    result.textContent = pretty({
      success: false,
      error: {
        message: 'APPLE_CLIENT_ID is not configured',
      },
    });
    return;
  }

  setProvider('apple');
  appleButton.disabled = true;
  setStatus('Apple');

  try {
    await loadScript(
      'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js',
      'apple-signin'
    );

    if (!window.AppleID?.auth) {
      throw new Error('Apple Sign In SDK did not load');
    }

    window.AppleID.auth.init({
      clientId: appleClientId,
      scope: 'name email',
      redirectURI:
        state.config.appleRedirectUri || `${getBaseUrl()}/social-auth-test/`,
      usePopup: true,
    });

    const appleResponse = await window.AppleID.auth.signIn();
    const identityToken = appleResponse?.authorization?.id_token;

    if (!identityToken) {
      throw new Error('Apple did not return identityToken');
    }

    const appleName = appleResponse?.user?.name || {};
    const name = [appleName.firstName, appleName.lastName]
      .filter(Boolean)
      .join(' ');
    const fullName = {
      givenName: appleName.firstName,
      familyName: appleName.lastName,
    };

    tokenInput.value = identityToken;

    if (name) {
      nameInput.value = name;
    }

    await sendSocialToken('apple', identityToken, {
      name: name || undefined,
      fullName,
    });
  } catch (error) {
    setStatus('Apple error', 'error');
    result.textContent = pretty({
      success: false,
      error: {
        message: error.message,
      },
    });
  } finally {
    updateAppleButtonState();
  }
};

googleTab.addEventListener('click', () => setProvider('google'));
appleTab.addEventListener('click', () => setProvider('apple'));
configButton.addEventListener('click', loadConfig);
appleButton.addEventListener('click', signInWithApple);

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
        message: 'Token is required',
      },
    });
    return;
  }

  const extras =
    state.provider === 'apple'
      ? {
          name: nameInput.value.trim() || undefined,
        }
      : {};

  await sendSocialToken(state.provider, token, extras);
});

loadConfig();
