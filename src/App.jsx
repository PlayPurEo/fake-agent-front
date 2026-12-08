import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { streamChat } from './api/chat';

const SCENARIOS = {
  chat: {
    label: '对话',
    icon: 'chat',
    title: 'Fake Agent',
    endpoint: '/api/chat/stream',
    fields: [
      {
        key: 'prompt',
        placeholder: '和模型说点什么…',
        rows: 1,
        required: true,
      },
    ],
  },
  review: {
    label: '用例评审',
    icon: 'review',
    title: '测试用例评审',
    endpoint: '/api/case-review/stream',
    fields: [
      {
        key: 'caseContent',
        label: '用例',
        placeholder: '粘贴测试用例…',
        rows: 5,
        required: true,
      },
      {
        key: 'requirementContent',
        label: '需求',
        placeholder: '可选…',
        rows: 5,
        required: false,
      },
    ],
  },
  supplement: {
    label: '补充用例',
    icon: 'supplement',
    title: '补充用例生成',
    endpoint: '/api/case-supplement/stream',
    fields: [
      {
        key: 'reviewResult',
        placeholder: '粘贴评审结论…',
        rows: 5,
        required: true,
      },
    ],
  },
};

const SCENARIO_KEYS = Object.keys(SCENARIOS);

const SUGGESTIONS = [
  '解释一下 SSE 流式输出',
  '写一段读 SSE 的 Java 代码',
  '把这段需求拆成测试点',
];

function ScenarioIcon({ name }) {
  if (name === 'review') {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M3 4.5h14M3 10h14M3 15.5h8" />
        <path d="M14.5 14.2l1.4 1.4 2.1-2.6" />
      </svg>
    );
  }
  if (name === 'supplement') {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M3.5 3.5h13v13h-13z" />
        <path d="M10 7v6M7 10h6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3.5 4.5h13v9h-8l-4.5 3v-3h-.5z" />
      <path d="M7 9h6" />
    </svg>
  );
}

function BrandMark({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        className="mark-bubble"
        d="M20 6.7c0-1.5-1.2-2.7-2.7-2.7H6.7C5.2 4 4 5.2 4 6.7v7.1c0 1.5 1.2 2.7 2.7 2.7h1.8v3.2l4-3.2h4.8c1.5 0 2.7-1.2 2.7-2.7z"
      />
      <path
        className="mark-spark"
        d="M12 6.9l1.15 2.45 2.45 1.15-2.45 1.15L12 14.1l-1.15-2.45L8.4 10.5l2.45-1.15z"
      />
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

function createEmptyForm(scenarioKey) {
  const form = {};
  SCENARIOS[scenarioKey].fields.forEach((field) => {
    form[field.key] = '';
  });
  return form;
}

function createEmptyMessages() {
  return { chat: [], review: [], supplement: [] };
}

function currentTime() {
  return new Date().toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export default function App() {
  const [scenario, setScenario] = useState('chat');
  const [forms, setForms] = useState(() => ({
    chat: createEmptyForm('chat'),
    review: createEmptyForm('review'),
    supplement: createEmptyForm('supplement'),
  }));
  const [messages, setMessages] = useState(createEmptyMessages);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const abortRef = useRef(null);
  const scrollRef = useRef(null);

  const config = SCENARIOS[scenario];
  const currentForm = forms[scenario];
  const currentMessages = messages[scenario];

  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages, scenario]);

  const updateField = (key, value) => {
    setForms((previous) => ({
      ...previous,
      [scenario]: { ...previous[scenario], [key]: value },
    }));
  };

  const switchScenario = (key) => {
    if (busy) return;
    setScenario(key);
    setError('');
  };

  const clearConversation = () => {
    if (busy) return;
    setMessages((previous) => ({ ...previous, [scenario]: [] }));
    setError('');
  };

  const applySuggestion = (text) => {
    setForms((previous) => ({
      ...previous,
      chat: { ...previous.chat, prompt: text },
    }));
  };

  const copyMessage = async (message) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  const stop = () => abortRef.current?.abort();

  const submit = async () => {
    if (busy) return;

    const missing = config.fields.find(
      (field) => field.required && !(currentForm[field.key] || '').trim(),
    );
    if (missing) {
      setError(`缺少${missing.label || '输入内容'}`);
      return;
    }

    const payload = {};
    config.fields.forEach((field) => {
      payload[field.key] = currentForm[field.key] || '';
    });

    const userText =
      scenario === 'chat'
        ? payload.prompt
        : config.fields
            .map((field) => `${field.label}：${payload[field.key] || '（空）'}`)
            .join('\n\n');

    const assistantId = Date.now();
    setMessages((previous) => ({
      ...previous,
      [scenario]: [
        ...previous[scenario],
        { id: assistantId - 1, role: 'user', content: userText, time: currentTime() },
        { id: assistantId, role: 'assistant', content: '', streaming: true, time: currentTime() },
      ],
    }));
    setForms((previous) => ({
      ...previous,
      [scenario]: createEmptyForm(scenario),
    }));
    setBusy(true);
    setError('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChat(
        config.endpoint,
        payload,
        (token) => {
          setMessages((previous) => ({
            ...previous,
            [scenario]: previous[scenario].map((message) =>
              message.id === assistantId
                ? { ...message, content: message.content + token }
                : message,
            ),
          }));
        },
        controller.signal,
      );
    } catch (caught) {
      if (caught.name !== 'AbortError') {
        setError(caught.message || '请求失败');
      }
    } finally {
      setMessages((previous) => ({
        ...previous,
        [scenario]: previous[scenario].map((message) =>
          message.id === assistantId ? { ...message, streaming: false } : message,
        ),
      }));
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

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark">
            <BrandMark />
          </span>
          <span className="brand-text">
            <span className="brand-name">Fake Agent</span>
            <span className="brand-tag">Real Talk</span>
          </span>
        </div>

        <nav className="sidebar-nav" aria-label="场景切换">
          {SCENARIO_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className={scenario === key ? 'sidebar-item active' : 'sidebar-item'}
              onClick={() => switchScenario(key)}
              disabled={busy}
              title={SCENARIOS[key].label}
            >
              <ScenarioIcon name={SCENARIOS[key].icon} />
              <span>{SCENARIOS[key].label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <section className="main-shell">
        <header className="main-header">
          <div className="main-heading">
            <ScenarioIcon name={config.icon} />
            <span className="main-title">{config.label}</span>
          </div>
          <button
            className="new-session"
            type="button"
            onClick={clearConversation}
            disabled={busy || currentMessages.length === 0}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M10 5v10M5 10h10" />
            </svg>
            新会话
          </button>
        </header>

        <main className="stage" ref={scrollRef} aria-label="对话内容">
          <div className={currentMessages.length === 0 ? 'stage-inner is-empty' : 'stage-inner'}>
            {currentMessages.length === 0 ? (
              <div className="empty-state">
                <h2 className="empty-title">
                  {scenario === 'chat' ? (
                    <>
                      Fake Agent<span>，Real Talk</span>
                    </>
                  ) : (
                    config.title
                  )}
                </h2>
                {scenario === 'chat' && (
                  <div className="suggestions">
                    {SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => applySuggestion(suggestion)}
                        disabled={busy}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              currentMessages.map((message) => (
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
                    <div className="user-text">{message.content}</div>
                  )}
                </article>
              ))
            )}
          </div>
        </main>

        <div className="composer-dock">
          <div className={busy ? 'composer busy' : 'composer'}>
            <div className="composer-body">
              <div className={`composer-fields fields-${config.fields.length}`}>
                {config.fields.map((field) => (
                  <label className="field" key={field.key}>
                    {config.fields.length > 1 && <span className="field-label">{field.label}</span>}
                    <textarea
                      value={currentForm[field.key] || ''}
                      onChange={(event) => updateField(field.key, event.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={field.placeholder}
                      rows={field.rows}
                      readOnly={busy}
                    />
                  </label>
                ))}
              </div>

              {busy ? (
                <button className="send-button stop" type="button" onClick={stop} aria-label="停止生成">
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <rect x="6" y="6" width="8" height="8" rx="1.6" />
                  </svg>
                </button>
              ) : (
                <button
                  className="send-button"
                  type="button"
                  onClick={() => void submit()}
                  aria-label="发送"
                >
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
      </section>
    </div>
  );
}
