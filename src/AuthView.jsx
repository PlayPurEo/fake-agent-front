import { useState } from 'react';
import { login, me, register } from './api/auth';

const ERROR_MESSAGES = {
  400: '账号或密码不符合要求',
  401: '账号或密码错误',
  409: '该账号已存在',
};

function messageFor(caught) {
  return ERROR_MESSAGES[caught.status] || caught.message || '操作失败，请稍后重试';
}

export default function AuthView({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const switchMode = (next) => {
    setMode(next);
    setConfirm('');
    setError('');
  };

  const authenticate = async (name) => {
    await login(name, password);
    onAuthenticated(await me());
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const name = username.trim();
    if (!name || !password) {
      setError('请输入账号和密码');
      return;
    }
    if (mode === 'register' && password !== confirm) {
      setError('两次输入的密码不一致');
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (mode === 'register') await register(name, password);
      await authenticate(name);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          <h1>Fake Agent</h1>
          <p className="auth-subtitle">{mode === 'login' ? '登录后继续使用工作台' : '创建一个新账号'}</p>

          <label htmlFor="auth-username">账号</label>
          <input
            id="auth-username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={busy}
          />

          <label htmlFor="auth-password">密码</label>
          <input
            id="auth-password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
          />

          {mode === 'register' && (
            <>
              <label htmlFor="auth-confirm">确认密码</label>
              <input
                id="auth-confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                disabled={busy}
              />
            </>
          )}

          {error && <div className="auth-error" role="alert">{error}</div>}

          <button className="auth-submit" type="submit" disabled={busy}>
            {busy ? '请稍候…' : mode === 'login' ? '登录' : '注册'}
          </button>
          <button
            className="auth-switch"
            type="button"
            disabled={busy}
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login' ? '没有账号？去注册' : '已有账号？去登录'}
          </button>
        </form>
      </div>
    </div>
  );
}
