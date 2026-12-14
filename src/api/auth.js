// 认证接口的统一入口：同源 cookie 会话，401 时通知全局登出。
let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export function notifyUnauthorized() {
  unauthorizedHandler?.();
}

async function apiFetch(path, init = {}) {
  const response = await fetch(path, { credentials: 'same-origin', ...init });
  if (response.status === 401) {
    notifyUnauthorized();
    throw Object.assign(new Error('未登录或登录已失效'), { status: 401 });
  }
  if (!response.ok) {
    throw Object.assign(new Error(`请求失败：HTTP ${response.status}`), { status: response.status });
  }
  return response;
}

function jsonInit(method, payload) {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  };
}

export async function me() {
  const response = await apiFetch('/api/auth/me');
  return response.json();
}

export async function login(username, password) {
  await apiFetch('/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username, password }),
    credentials: 'same-origin',
  });
}

export async function register(username, password) {
  const response = await apiFetch('/api/auth/register', jsonInit('POST', { username, password }));
  return response.json();
}

export async function changePassword(oldPassword, newPassword) {
  await apiFetch('/api/auth/password', jsonInit('PUT', { oldPassword, newPassword }));
}

export async function logout() {
  await apiFetch('/api/auth/logout', { method: 'POST' });
}
