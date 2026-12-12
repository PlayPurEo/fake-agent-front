import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { streamChat } from './api/chat';
import { imageFromClipboard, readImageFile } from './api/image';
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

function currentTime() {
  return new Date().toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function ChatView() {
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [attachment, setAttachment] = useState(null);
  const [dragging, setDragging] = useState(false);
  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const fileInputRef = useRef(null);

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

  const submit = async () => {
    if (busy) return;
    if (!prompt.trim() && !attachment) {
      setError('请输入内容或添加图片');
      return;
    }

    const assistantId = Date.now();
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
    const payload = { prompt: prompt.trim() };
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
    } catch (caught) {
      if (caught.name !== 'AbortError') {
        setError(caught.message || '请求失败');
      }
    } finally {
      setMessages((previous) =>
        previous.map((message) =>
          message.id === assistantId ? { ...message, streaming: false } : message,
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
                        <SparkMark />
                      </span>
                      <time>{message.time}</time>
                      {message.content && !message.streaming && (
                        <button
                          className="copy-button"
                          type="button"
                          onClick={() => void copyMessage(message)}
                        >
                          {copiedId === message.id ? '已复制' : '复制'}
                        </button>
                      )}
                    </div>
                    <div className="markdown-body">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {message.content}
                      </ReactMarkdown>
                      {message.streaming && <span className="stream-caret" aria-hidden="true" />}
                    </div>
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

  const config = VIEWS[view];
  const resetLabel = view === 'chat' ? '新会话' : '清空';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <svg className="brand-mark" viewBox="0 0 36 36" aria-hidden="true">
            <path fill="currentColor" d="m5 25 10-17h16l-3.4 5.7H18l-2.1 3.6h8.4l-3.2 5.4h-8.4l-3.3 5.7z" />
            <path fill="var(--accent)" d="m5 25 4.4 3.4 3.3-5.7 3.2-5.4z" />
          </svg>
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
      </aside>

      <section className="main-shell" aria-label={config.label}>
        <header className="main-header">
          <span className="main-title">{config.label}</span>
          <button
            className="new-session"
            aria-label={resetLabel}
            title={resetLabel}
            type="button"
            onClick={() => setResetToken((token) => token + 1)}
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
          <ChatView key={`chat-${resetToken}`} />
        ) : (
          <ReviewView key={`review-${resetToken}`} />
        )}
      </section>
    </div>
  );
}
