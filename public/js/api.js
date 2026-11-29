const TOKEN_STORAGE_KEY = 'finanzas_jwt_token';

let onUnauthorizedCallback = null;

export function getToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function clearToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function setUnauthorizedHandler(handler) {
  onUnauthorizedCallback = handler;
}

async function apiRequest(
  endpoint,
  { method = 'GET', body, auth = true, handleUnauthorized = true } = {}
) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetch(endpoint, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && handleUnauthorized && onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }
    const err = new Error(data?.error || `Error HTTP ${response.status}`);
    err.status = response.status;
    throw err;
  }

  return data;
}

export function getExchangeRate(refresh = false) {
  const query = refresh ? '?refresh=true' : '';
  return apiRequest(`/api/exchange-rate${query}`, {
    auth: false,
    handleUnauthorized: false,
  });
}

export function login(credentials) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: credentials,
    auth: false,
    handleUnauthorized: false,
  });
}

export function register(payload) {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: payload,
    auth: false,
    handleUnauthorized: false,
  });
}

export function getProfile() {
  return apiRequest('/api/auth/me');
}

export function updateBudget(payload) {
  return apiRequest('/api/auth/budget', {
    method: 'PATCH',
    body: payload,
  });
}

export function getCategories(type = '') {
  const query = type ? `?type=${encodeURIComponent(type)}` : '';
  return apiRequest(`/api/categories${query}`);
}

export function createCategory(payload) {
  return apiRequest('/api/categories', {
    method: 'POST',
    body: payload,
  });
}

export function updateCategory(id, payload) {
  return apiRequest(`/api/categories/${id}`, {
    method: 'PUT',
    body: payload,
  });
}

export function deleteCategory(id) {
  return apiRequest(`/api/categories/${id}`, {
    method: 'DELETE',
  });
}

export function getTransactions({ month = '', type = '', categoryId = '' } = {}) {
  const params = new URLSearchParams();
  if (month) params.set('month', month);
  if (type) params.set('type', type);
  if (categoryId) params.set('categoryId', String(categoryId));

  const query = params.toString();
  return apiRequest(`/api/transactions${query ? `?${query}` : ''}`);
}

export function getMonthlySummary(month) {
  const query = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiRequest(`/api/transactions/summary${query}`);
}

export function createTransaction(payload) {
  return apiRequest('/api/transactions', {
    method: 'POST',
    body: payload,
  });
}

export function updateTransaction(id, payload) {
  return apiRequest(`/api/transactions/${id}`, {
    method: 'PUT',
    body: payload,
  });
}

export function deleteTransaction(id) {
  return apiRequest(`/api/transactions/${id}`, {
    method: 'DELETE',
  });
}
