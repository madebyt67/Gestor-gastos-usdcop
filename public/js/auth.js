import * as api from './api.js';

export function setupAuth({ onAuthenticated, onLogout }) {
  const authTabs = document.querySelector('#auth-tabs');
  const tabLoginBtn = document.querySelector('#tab-login-btn');
  const tabRegisterBtn = document.querySelector('#tab-register-btn');
  const loginForm = document.querySelector('#login-form');
  const registerForm = document.querySelector('#register-form');
  const authAlert = document.querySelector('#auth-alert');
  const demoLoginBtn = document.querySelector('#demo-login-btn');
  const logoutBtn = document.querySelector('#logout-btn');

  const showAlert = (message) => {
    authAlert.textContent = message;
    authAlert.classList.remove('d-none');
  };

  const clearAlert = () => {
    authAlert.textContent = '';
    authAlert.classList.add('d-none');
  };

  const switchTab = (mode) => {
    clearAlert();
    const isLogin = mode === 'login';
    tabLoginBtn.classList.toggle('active', isLogin);
    tabRegisterBtn.classList.toggle('active', !isLogin);
    loginForm.classList.toggle('d-none', !isLogin);
    registerForm.classList.toggle('d-none', isLogin);
  };

  authTabs.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-auth-tab]');
    if (!btn) return;
    switchTab(btn.dataset.authTab);
  });

  const performLogin = async (email, password) => {
    clearAlert();
    const submitBtn = document.querySelector('#login-submit-btn');
    submitBtn.disabled = true;
    demoLoginBtn.disabled = true;

    try {
      const { token, user } = await api.login({ email, password });
      api.setToken(token);
      loginForm.reset();
      await onAuthenticated(user);
    } catch (err) {
      showAlert(err.message || 'No fue posible iniciar sesión.');
    } finally {
      submitBtn.disabled = false;
      demoLoginBtn.disabled = false;
    }
  };

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = document.querySelector('#login-email').value.trim();
    const password = document.querySelector('#login-password').value;
    await performLogin(email, password);
  });

  demoLoginBtn.addEventListener('click', async () => {
    document.querySelector('#login-email').value = 'demo@finanzas.com';
    document.querySelector('#login-password').value = 'Demo1234*';
    await performLogin('demo@finanzas.com', 'Demo1234*');
  });

  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert();

    const submitBtn = document.querySelector('#register-submit-btn');
    submitBtn.disabled = true;

    const payload = {
      name: document.querySelector('#register-name').value.trim(),
      email: document.querySelector('#register-email').value.trim(),
      password: document.querySelector('#register-password').value,
      monthlyBudgetCop: Number(document.querySelector('#register-budget').value || 0),
      preferredCurrency: document.querySelector('#register-currency').value,
    };

    try {
      const { token, user } = await api.register(payload);
      api.setToken(token);
      registerForm.reset();
      await onAuthenticated(user);
    } catch (err) {
      showAlert(err.message || 'No fue posible crear la cuenta.');
    } finally {
      submitBtn.disabled = false;
    }
  });

  logoutBtn.addEventListener('click', () => {
    api.clearToken();
    switchTab('login');
    onLogout();
  });

  return {
    async restoreSession() {
      const token = api.getToken();
      if (!token) return null;

      try {
        const { user } = await api.getProfile();
        return user;
      } catch {
        api.clearToken();
        return null;
      }
    },
    showAuthMessage(message) {
      switchTab('login');
      showAlert(message);
    },
  };
}
