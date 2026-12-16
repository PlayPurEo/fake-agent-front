import { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { streamChat } from './api/chat';
import { me, logout, changePassword, setUnauthorizedHandler } from './api/auth';
import { imageFromClipboard, readImageFile } from './api/image';
import AuthView from './AuthView';
import SupplementBoard from './SupplementBoard';

const VIEWS = {
  chat: { label: '聊天', icon: 'chat' },
  review: { label: '用例评审', icon: 'review' },
};

const VIEW_KEYS = Object.keys(VIEWS);

const SUGGESTIONS = [
  '什么证据会让我改变主意？',
  '效率提高了，为什么还是更忙？',
];

// 等首 token 时的点缀文案：先是状态短语，再轮换到古诗，避免长时间等待只有一根光标
const WAITING_LINES = [
  '正在思考，稍等片刻',
  '行到水穷处，坐看云起时',
  '正在组织语言',
  '山重水复疑无路，柳暗花明又一村',
  '问渠那得清如许，为有源头活水来',
  '让思绪再飞一会儿',
  '千淘万漉虽辛苦，吹尽狂沙始到金',
];

const PHASE_LABEL = {
  idle: '',
  reviewing: '评审中',
  supplementing: '生成补充用例中',
  done: '已完成',
  error: '失败',
};

function ScenarioIcon({ name }) {
  if (name === 'review') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 5.5v13A2.5 2.5 0 0 0 7.5 21H17" opacity=".52" />
        <path d="M9 3h6.5L20 7.5V16a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V5a2 2 0 0 1 1-2Z" />
        <path d="M15 3.5V8h4.5m-8.3 4.5 1.7 1.7 3.6-3.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 4h8a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4h-5l-4.5 3v-3.4A4 4 0 0 1 3 11V8a4 4 0 0 1 4-4Z" />
      <path d="M21.5 9v5a4 4 0 0 1-2.4 3.6V21l-4.4-2.7h-3" opacity=".52" />
      <path d="M7 9.5h1.5l1.5-2 2.2 4 1.6-2H15" />
    </svg>
  );
}

function SparkMark({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.4l1.85 5.05L18.9 10.3l-5.05 1.85L12 17.2l-1.85-5.05L5.1 10.3l5.05-1.85z" />
    </svg>
  );
}

function BrandMark({ className }) {
  return (
    <svg className={className} viewBox="0 0 36 36" aria-hidden="true">
      <path fill="currentColor" d="m5 25 10-17h16l-3.4 5.7H18l-2.1 3.6h8.4l-3.2 5.4h-8.4l-3.3 5.7z" />
      <path fill="var(--accent)" d="m5 25 4.4 3.4 3.3-5.7 3.2-5.4z" />
    </svg>
  );
}

function ConfirmDialog({ title, description, confirmLabel = '删除', busy = false, onCancel, onConfirm }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) onCancel();
    }}>
      <div className="confirm-dialog" role="alertdialog" aria-modal="true"
        aria-labelledby="confirm-title" aria-describedby="confirm-desc">
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-desc">{description}</p>
        <div className="dialog-actions">
          <button type="button" className="dialog-cancel" onClick={onCancel} disabled={busy}>取消</button>
          <button type="button" className="dialog-confirm" onClick={onConfirm} disabled={busy}>
            {busy ? '删除中…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function PasswordDialog({ busy, onCancel, onConfirm }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    if (!oldPassword || !newPassword) {
      setError('请填写旧密码和新密码');
      return;
    }
    if (newPassword !== confirm) {
      setError('两次输入的新密码不一致');
      return;
    }
    setError('');
    onConfirm({ oldPassword, newPassword });
  };

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) onCancel();
    }}>
      <div className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="password-title">
        <h2 id="password-title">修改密码</h2>
        <form className="password-form" onSubmit={submit}>
          <label htmlFor="password-old">旧密码</label>
          <input id="password-old" type="password" autoComplete="current-password"
            value={oldPassword} onChange={(event) => setOldPassword(event.target.value)} disabled={busy} />
          <label htmlFor="password-new">新密码</label>
          <input id="password-new" type="password" autoComplete="new-password"
            value={newPassword} onChange={(event) => setNewPassword(event.target.value)} disabled={busy} />
          <label htmlFor="password-confirm">确认新密码</label>
          <input id="password-confirm" type="password" autoComplete="new-password"
            value={confirm} onChange={(event) => setConfirm(event.target.value)} disabled={busy} />
          {error && <div className="auth-error" role="alert">{error}</div>}
          <div className="dialog-actions">
            <button type="button" className="dialog-cancel" onClick={onCancel} disabled={busy}>取消</button>
            <button type="submit" className="dialog-submit" disabled={busy}>
              {busy ? '修改中…' : '确认修改'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** 取账号名的首个字符作为默认头像：英文取首字母大写，中文取首个字。 */
function accountInitial(name) {
  const first = Array.from((name || '').trim())[0];
  return first ? first.toLocaleUpperCase() : '?';
}

/** 由账号名派生稳定的头像配色，保证同一账号每次登录颜色一致。 */
function avatarTone(name) {
  let hash = 0;
  for (const char of name || '') hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return `tone-${hash % 5}`;
}

function AccountMenu({ user, onChangePassword, onSignOut }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const run = (action) => {
    setOpen(false);
    action();
  };

  return (
    <div className="sidebar-account" ref={rootRef}>
      {open && (
        <div className="account-menu" role="menu" aria-label="账号操作">
          <button type="button" role="menuitem" onClick={() => run(onChangePassword)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
              <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
            </svg>
            修改密码
          </button>
          <button type="button" role="menuitem" className="danger" onClick={() => run(onSignOut)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 5h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-4M10 12h9M15.5 8.5 19 12l-3.5 3.5" />
            </svg>
            退出登录
          </button>
        </div>
      )}
      <div className="account-trigger">
        <span className={`account-avatar ${avatarTone(user.username)}`} aria-hidden="true">
          {accountInitial(user.username)}
        </span>
        <span className="account-name" title={user.username}>{user.username}</span>
        <button type="button" className="account-more-button" aria-label="账号操作"
          aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(value => !value)}>
          <svg className="account-more" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.7" />
            <circle cx="12" cy="12" r="1.7" />
            <circle cx="19" cy="12" r="1.7" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function currentTime(timestamp = Date.now()) {
  return new Date(timestamp).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function WaitingHint() {
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // 稍等再显示，避免回答很快时闪一下
    const show = window.setTimeout(() => setReady(true), 400);
    const rotate = window.setInterval(
      () => setIndex((previous) => (previous + 1) % WAITING_LINES.length),
      4500,
    );
    return () => {
      window.clearTimeout(show);
      window.clearInterval(rotate);
    };
  }, []);

  if (!ready) return <span className="stream-caret" aria-hidden="true" />;
  return (
    <div className="waiting-hint" role="status" aria-label="正在生成回答">
      <span className="waiting-dots" aria-hidden="true"><i /><i /><i /></span>
      <span className="waiting-line" key={index} aria-hidden="true">{WAITING_LINES[index]}</span>
    </div>
  );
}

function ActionIcon({ name }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };
  if (name === 'copy') {
    return (
      <svg {...common}>
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </svg>
    );
  }
  if (name === 'like' || name === 'dislike') {
    const down = name === 'dislike';
    return (
      <svg {...common} className={down ? 'icon-flip' : undefined}>
        <path d="M7 10v10H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h3Z" />
        <path d="m7 10 4.2-7a2 2 0 0 1 3.7 1.4L14 9h4.5a2.5 2.5 0 0 1 2.4 3.1l-1.6 6A2.5 2.5 0 0 1 16.9 20H7" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M4 9v6h4l5 4V5L8 9H4Z" />
      {name === 'speaking'
        ? <path d="m17 9 4 6m0-6-4 6" />
        : <path d="M16.5 8.5a5 5 0 0 1 0 7" />}
    </svg>
  );
}

function MessageActions({ message, copied, speaking, onCopy, onFeedback, onSpeak }) {
  return (
    <div className="message-actions">
      <button
        type="button"
        className="action-button"
        onClick={() => onCopy(message)}
        aria-label={copied ? '已复制' : '复制回答'}
        title={copied ? '已复制' : '复制'}
      >
        <ActionIcon name="copy" />
      </button>
      <button
        type="button"
        className={`action-button${message.feedback === 'up' ? ' active' : ''}`}
        onClick={() => onFeedback(message.id, 'up')}
        aria-label="赞同"
        aria-pressed={message.feedback === 'up'}
        title="赞同"
      >
        <ActionIcon name="like" />
      </button>
      <button
        type="button"
        className={`action-button${message.feedback === 'down' ? ' active' : ''}`}
        onClick={() => onFeedback(message.id, 'down')}
        aria-label="不赞同"
        aria-pressed={message.feedback === 'down'}
        title="不赞同"
      >
        <ActionIcon name="dislike" />
      </button>
      <button
        type="button"
        className={`action-button${speaking ? ' active' : ''}`}
        onClick={() => onSpeak(message)}
        aria-label={speaking ? '停止朗读' : '朗读回答'}
        title={speaking ? '停止朗读' : '朗读'}
      >
        <ActionIcon name={speaking ? 'speaking' : 'speak'} />
      </button>
    </div>
  );
}

function ChatView({ initialSessionId, onCommitted }) {
  const [openedId] = useState(initialSessionId);
  const sessionRef = useRef(openedId);
  const [loading, setLoading] = useState(Boolean(openedId));
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [speakingId, setSpeakingId] = useState(null);
  const [attachment, setAttachment] = useState(null);
  const [dragging, setDragging] = useState(false);
  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    if (openedId) {
      setLoading(true);
      setLoadError('');
      fetch(`/api/chat/sessions/${openedId}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(`读取历史聊天失败（HTTP ${response.status}）`);
          const { turns } = await response.json();
          if (controller.signal.aborted) return;
          setMessages(turns.flatMap((turn, index) => {
            const time = currentTime(turn.timestamp);
            const attachment = turn.image && { dataUrl: `data:${turn.image.mediaType};base64,${turn.image.data}` };
            return [
              { id: `user-${index}`, role: 'user', content: turn.prompt, attachment, time },
              {
                id: `assistant-${index}`, role: 'assistant', content: turn.answer, time,
                seconds: turn.durationSeconds, outcome: 'done',
              },
            ];
          }));
        })
        .catch((caught) => { if (!controller.signal.aborted) setLoadError(caught.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }
    return () => {
      controller.abort();
      abortRef.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, [openedId, reload]);

  const addImage = async (file) => {
    if (!file || busy) return;
    try {
      setAttachment(await readImageFile(file));
      setError('');
    } catch (caught) {
      setError(caught.message || '图片添加失败');
    }
  };

  const handlePaste = (event) => {
    const file = imageFromClipboard(event);
    if (file) {
      event.preventDefault();
      void addImage(file);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    void addImage(event.dataTransfer?.files?.[0]);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    if (!busy) setDragging(true);
  };

  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages]);

  const copyMessage = async (message) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  const giveFeedback = (id, value) => {
    setMessages((previous) => previous.map((message) =>
      message.id === id
        ? { ...message, feedback: message.feedback === value ? null : value }
        : message));
  };

  const speakAnswer = (message) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (speakingId === message.id) {
      setSpeakingId(null);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(message.content.replace(/[#*`>]/g, ''));
    utterance.lang = 'zh-CN';
    utterance.onend = () => setSpeakingId(null);
    window.speechSynthesis.speak(utterance);
    setSpeakingId(message.id);
  };

  const submit = async () => {
    if (busy || loading || loadError || abortRef.current) return;
    if (!prompt.trim() && !attachment) {
      setError('请输入内容或添加图片');
      return;
    }

    const assistantId = Date.now();
    let failed = false;
    const userMessage = {
      id: assistantId - 1,
      role: 'user',
      content: prompt,
      attachment,
      time: currentTime(),
    };
    setMessages((previous) => [
      ...previous,
      userMessage,
      { id: assistantId, role: 'assistant', content: '', streaming: true, time: currentTime() },
    ]);
    sessionRef.current ??= crypto.randomUUID();
    const payload = { sessionId: sessionRef.current, prompt: prompt.trim() };
    if (attachment) {
      payload.image = { data: attachment.base64, mediaType: attachment.mediaType };
    }
    setPrompt('');
    setAttachment(null);
    setBusy(true);
    setError('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChat(
        '/api/chat/stream',
        payload,
        (token) => {
          setMessages((previous) =>
            previous.map((message) =>
              message.id === assistantId
                ? { ...message, content: message.content + token }
                : message,
            ),
          );
        },
        controller.signal,
      );
      if (!controller.signal.aborted) onCommitted(sessionRef.current);
    } catch (caught) {
      if (caught.name !== 'AbortError') {
        failed = true;
        setError(caught.message || '请求失败');
      }
    } finally {
      const seconds = Math.max(1, Math.round((Date.now() - assistantId) / 1000));
      const outcome = failed ? 'error' : controller.signal.aborted ? 'stopped' : 'done';
      setMessages((previous) =>
        previous.map((message) =>
          message.id === assistantId
            ? { ...message, streaming: false, seconds, outcome }
            : message,
        ),
      );
      setBusy(false);
      abortRef.current = null;
    }
  };

  const handleKeyDown = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  };

  if (loading || loadError) {
    return <main className="stage" aria-live="polite">
      {loading ? '正在读取聊天…' : <>{loadError} <button onClick={() => setReload(value => value + 1)}>重试</button></>}
    </main>;
  }

  const composer = (
    <div className="composer-dock">
      <div className={busy ? 'composer busy' : 'composer'}>
        <textarea
          className="composer-input"
          aria-label="聊天内容输入框"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder="和模型说点什么…"
          rows={2}
          readOnly={busy}
        />

        <div className="composer-actions">
          <input
            ref={fileInputRef}
            hidden
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
            onChange={(event) => {
              void addImage(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <button
            className="attach-button"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            aria-label="添加图片"
            title="添加图片"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M10 4v12M4 10h12" />
            </svg>
          </button>

          {attachment && (
            <div className="attachment-preview">
              <img src={attachment.dataUrl} alt="待发送图片预览" />
              <button
                type="button"
                onClick={() => setAttachment(null)}
                disabled={busy}
                aria-label="移除图片"
              >
                ×
              </button>
            </div>
          )}

          {busy ? (
            <button
              className="send-button stop"
              type="button"
              onClick={() => abortRef.current?.abort()}
              aria-label="停止生成"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <rect x="6" y="6" width="8" height="8" rx="1.6" />
              </svg>
            </button>
          ) : (
            <button className="send-button" type="button" onClick={() => void submit()} aria-label="发送">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M10 15.5V5M10 5l-4.6 4.6M10 5l4.6 4.6" />
              </svg>
            </button>
          )}
        </div>

        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <main
        className={`stage${messages.length === 0 ? ' is-empty' : ''}${dragging ? ' is-dragging' : ''}`}
        ref={scrollRef}
        aria-label="聊天内容"
        onDragOver={handleDragOver}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <div className="stage-inner">
          {messages.length === 0 ? (
            <div className="empty-state">
              <h1 className="empty-title">
                Fake Agent, <span>Real Mind</span>
              </h1>
              {composer}
              <div className="suggestions">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setPrompt(suggestion)}
                    disabled={busy}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => (
              <article key={message.id} className={`message ${message.role}`}>
                {message.role === 'assistant' ? (
                  <>
                    <div className="message-head">
                      <span className="message-avatar" aria-hidden="true">
                        <BrandMark />
                      </span>
                      <div className="message-title">
                        <span className="message-author">Fake Agent</span>
                        <time>{message.time}</time>
                      </div>
                    </div>
                    <span className="message-status">
                      {message.streaming
                        ? '生成中'
                        : message.outcome === 'stopped'
                          ? '已停止'
                          : message.outcome === 'error'
                            ? '失败'
                            : message.seconds ? `已完成 ${message.seconds}s` : '已完成'}
                    </span>
                    <div className="markdown-body">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {message.content}
                      </ReactMarkdown>
                      {message.streaming && (message.content
                        ? <span className="stream-caret" aria-hidden="true" />
                        : <WaitingHint />)}
                    </div>
                    {!message.streaming && message.content && (
                      <MessageActions
                        message={message}
                        copied={copiedId === message.id}
                        speaking={speakingId === message.id}
                        onCopy={copyMessage}
                        onFeedback={giveFeedback}
                        onSpeak={speakAnswer}
                      />
                    )}
                  </>
                ) : (
                  <>
                    {message.attachment && (
                      <img
                        className="user-image"
                        src={message.attachment.dataUrl}
                        alt="用户上传的图片"
                      />
                    )}
                    {message.content && <div className="user-text">{message.content}</div>}
                  </>
                )}
              </article>
            ))
          )}
        </div>
      </main>

      {messages.length > 0 && composer}
    </>
  );
}

function ReviewView() {
  const [requirement, setRequirement] = useState('');
  const [caseContent, setCaseContent] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [supplementText, setSupplementText] = useState('');
  const [phase, setPhase] = useState('idle');
  const [tab, setTab] = useState('review');
  const [error, setError] = useState('');
  const abortRef = useRef(null);
  const bodyRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const running = phase === 'reviewing' || phase === 'supplementing';
  const hasSupplement = phase === 'supplementing' || phase === 'done' || Boolean(supplementText);

  useEffect(() => {
    if (tab !== 'review') return;
    const element = bodyRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [reviewText, tab]);

  const stop = () => abortRef.current?.abort();

  const start = async () => {
    if (running) return;
    if (!caseContent.trim()) {
      setError('缺少用例数据');
      return;
    }

    setError('');
    setReviewText('');
    setSupplementText('');
    setTab('review');
    setPhase('reviewing');

    const controller = new AbortController();
    abortRef.current = controller;

    let review = '';
    try {
      await streamChat(
        '/api/case-review/stream',
        { caseContent, requirementContent: requirement },
        (token) => {
          review += token;
          setReviewText(review);
        },
        controller.signal,
      );

      if (controller.signal.aborted) return;
      if (!review.trim()) {
        setError('评审未返回内容');
        setPhase('idle');
        return;
      }

      setTab('supplement');
      setPhase('supplementing');

      let supplement = '';
      await streamChat(
        '/api/case-supplement/stream',
        { reviewResult: review },
        (token) => {
          supplement += token;
          setSupplementText(supplement);
        },
        controller.signal,
      );

      if (controller.signal.aborted) return;
      setPhase('done');
    } catch (caught) {
      if (caught.name === 'AbortError') {
        setPhase('idle');
      } else {
        setError(caught.message || '请求失败');
        setPhase('error');
      }
    } finally {
      abortRef.current = null;
    }
  };

  return (
    <div className="review-view">
      <section className="panel input-panel" aria-label="输入">
        <div className="input-block">
          <label className="block-label" htmlFor="requirement">
            需求描述
          </label>
          <textarea
            id="requirement"
            value={requirement}
            onChange={(event) => setRequirement(event.target.value)}
            placeholder="粘贴需求描述…"
            readOnly={running}
          />
        </div>
        <div className="input-block">
          <label className="block-label" htmlFor="caseContent">
            用例数据
          </label>
          <textarea
            id="caseContent"
            value={caseContent}
            onChange={(event) => setCaseContent(event.target.value)}
            placeholder="粘贴测试用例…"
            readOnly={running}
          />
        </div>
      </section>

      <div className="review-actions">
        <button className="start-review" type="button" onClick={() => void start()} disabled={running}>
          开始评审
        </button>
        <button className="stop-review" type="button" onClick={stop} disabled={!running}>
          停止评审
        </button>
        {phase === 'reviewing' && (
          <span className="review-status running">
            <span className="status-dot" aria-hidden="true" />
            {PHASE_LABEL[phase]}
          </span>
        )}
        {error && <span className="review-error">{error}</span>}
      </div>

      <section className="panel result-panel" aria-label="评审结果">
        <div className="result-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'review'}
            onClick={() => setTab('review')}
          >
            评审结论
            {phase === 'reviewing' && <span className="status-dot" aria-hidden="true" />}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'supplement'}
            onClick={() => setTab('supplement')}
          >
            补充用例
            {phase === 'supplementing' && <span className="status-dot" aria-hidden="true" />}
          </button>
        </div>

        <div className={tab === 'supplement' && hasSupplement ? 'result-body flush' : 'result-body'} ref={bodyRef}>
          {tab === 'review' ? (
            reviewText ? (
              <div className="markdown-body">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{reviewText}</ReactMarkdown>
                {phase === 'reviewing' && <span className="stream-caret" aria-hidden="true" />}
              </div>
            ) : (
              <div className="result-empty" aria-hidden="true">
                <SparkMark />
              </div>
            )
          ) : hasSupplement ? (
            <SupplementBoard text={supplementText} phase={phase} />
          ) : (
            <div className="result-empty" aria-hidden="true">
              <SparkMark />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState('chat');
  const [resetToken, setResetToken] = useState(0);
  const [historyCollapsed, setHistoryCollapsed] = useState(false);

  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);

  const [sessionId, setSessionId] = useState(() => sessionStorage.getItem('fake-agent.chat'));
  const [sessions, setSessions] = useState([]);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const refreshCatalog = useCallback(() => setCatalogVersion(value => value + 1), []);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    let active = true;
    me()
      .then((current) => { if (active) setUser(current); })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setAuthReady(true); });
    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    fetch('/api/chat/sessions', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('读取列表失败');
        const items = await response.json();
        if (!controller.signal.aborted) setSessions(items);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [user, catalogVersion]);

  useEffect(() => {
    window.addEventListener('focus', refreshCatalog);
    return () => window.removeEventListener('focus', refreshCatalog);
  }, [refreshCatalog]);

  const remember = (id) => {
    setSessionId(id);
    if (id) sessionStorage.setItem('fake-agent.chat', id);
    else sessionStorage.removeItem('fake-agent.chat');
  };
  const openChat = (id) => {
    remember(id);
    setView('chat');
    setResetToken(token => token + 1);
  };
  const committed = (id) => {
    remember(id);
    refreshCatalog();
  };

  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const deleteChat = async () => {
    if (!pendingDelete) return;
    const id = pendingDelete.sessionId;
    setDeleting(true);
    try {
      const response = await fetch(`/api/chat/sessions/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(`删除失败（HTTP ${response.status}）`);
      if (sessionId === id) {
        remember(null);
        setResetToken(token => token + 1);
      }
      setPendingDelete(null);
      refreshCatalog();
    } catch (error) {
      window.alert(error.message || '删除会话失败');
    } finally {
      setDeleting(false);
    }
  };

  const signOut = async () => {
    try {
      await logout();
    } catch (error) {
      window.alert(error.message || '退出登录失败');
    }
    remember(null);
    setSessions([]);
    setUser(null);
  };

  const submitPassword = async ({ oldPassword, newPassword }) => {
    setPasswordBusy(true);
    try {
      await changePassword(oldPassword, newPassword);
      setPasswordOpen(false);
      window.alert('密码已修改');
    } catch (error) {
      window.alert(error.status === 400 ? '旧密码错误' : error.message || '修改密码失败');
    } finally {
      setPasswordBusy(false);
    }
  };

  if (!authReady) return <div className="auth-page" aria-live="polite">正在加载…</div>;
  if (!user) return <AuthView onAuthenticated={setUser} />;

  const config = VIEWS[view];
  const resetLabel = view === 'chat' ? '新会话' : '清空';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <BrandMark className="brand-mark" />
          <span className="brand-name">Fake Agent</span>
        </div>

        <nav className="sidebar-nav" aria-label="场景切换">
          {VIEW_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className={view === key ? 'sidebar-item active' : 'sidebar-item'}
              onClick={() => setView(key)}
              title={VIEWS[key].label}
              aria-label={VIEWS[key].label}
              aria-current={view === key ? 'page' : undefined}
            >
              <ScenarioIcon name={VIEWS[key].icon} />
              <span>{VIEWS[key].label}</span>
            </button>
          ))}
        </nav>
        {sessions.length > 0 && (
          <section className="chat-history" aria-label="最近对话">
            <button type="button" className="history-toggle"
              aria-expanded={!historyCollapsed}
              aria-controls="history-list"
              onClick={() => setHistoryCollapsed(value => !value)}>
              <span>最近对话</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {!historyCollapsed && (
            <div className="history-list" id="history-list">
              {sessions.map(item => (
                <div key={item.sessionId}
                  className={`history-item${view === 'chat' && sessionId === item.sessionId ? ' selected' : ''}`}>
                  <button type="button" className="history-open" title={item.title}
                    aria-current={view === 'chat' && sessionId === item.sessionId ? 'page' : undefined}
                    onClick={() => openChat(item.sessionId)}>{item.title}</button>
                  <button type="button" className="history-delete" title="删除会话"
                    aria-label={`删除会话：${item.title}`}
                    onClick={() => setPendingDelete(item)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
                      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
            )}
            <label className="compact-history">最近对话
              <select aria-label="选择最近对话" value="" onChange={event => openChat(event.target.value)}>
                <option disabled value="">选择最近对话</option>
                {sessions.map(item => <option key={item.sessionId} value={item.sessionId}>{item.title}</option>)}
              </select>
            </label>
          </section>
        )}
        <AccountMenu user={user}
          onChangePassword={() => setPasswordOpen(true)}
          onSignOut={() => void signOut()} />
      </aside>

      <section className="main-shell" aria-label={config.label}>
        <header className="main-header">
          <span className="main-title">{config.label}</span>
          <button
            className="new-session"
            aria-label={resetLabel}
            title={resetLabel}
            type="button"
            onClick={() => view === 'chat' ? openChat(null) : setResetToken(token => token + 1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {view === 'chat' ? (
                <path d="M12 5H7a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-5M16.5 4.5l3 3M10 14l3.2-.7 7-7a1.4 1.4 0 0 0 0-2l-1-1a1.4 1.4 0 0 0-2 0l-7 7z" />
              ) : (
                <path d="M4 10a8 8 0 1 1 .8 7M4 4v6h6" />
              )}
            </svg>
          </button>
        </header>

        {view === 'chat' ? (
          <ChatView key={`chat-${resetToken}`} initialSessionId={sessionId} onCommitted={committed} />
        ) : (
          <ReviewView key={`review-${resetToken}`} />
        )}
      </section>

      {passwordOpen && (
        <PasswordDialog
          busy={passwordBusy}
          onCancel={() => setPasswordOpen(false)}
          onConfirm={(passwords) => void submitPassword(passwords)}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          title="永久删除该会话？"
          description={`「${pendingDelete.title}」将从列表中移除，且无法恢复。`}
          busy={deleting}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void deleteChat()}
        />
      )}
    </div>
  );
}
