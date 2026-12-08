import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { streamChat } from './api/chat';
import type { ChatChunk } from './types';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  reasoning: string;
  answer: string;
  streaming: boolean;
}

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const send = async () => {
    const text = prompt.trim();
    if (!text || loading) return;

    const userId = Date.now();
    const assistantId = userId + 1;
    setMessages((prev) => [
      ...prev,
      { id: userId, role: 'user', text, reasoning: '', answer: '', streaming: false },
      { id: assistantId, role: 'assistant', text: '', reasoning: '', answer: '', streaming: true },
    ]);
    setPrompt('');
    setLoading(true);
    setError('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChat(
        text,
        (chunk: ChatChunk) => {
          if (chunk.type === 'done') return;
          setMessages((prev) =>
            prev.map((message) => {
              if (message.id !== assistantId) return message;
              return chunk.type === 'reasoning'
                ? { ...message, reasoning: message.reasoning + chunk.text }
                : { ...message, answer: message.answer + chunk.text };
            }),
          );
        },
        controller.signal,
      );
    } catch (err) {
      const e = err as Error;
      if (e.name !== 'AbortError') setError(e.message || '请求失败');
    } finally {
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId ? { ...message, streaming: false } : message,
        ),
      );
      setLoading(false);
      abortRef.current = null;
    }
  };

  const stop = () => abortRef.current?.abort();

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <div className="app">
      <header className="header">
        <h1>Fake Agent</h1>
        <p>本地 Strata 模型 · 流式对话</p>
      </header>

      <main className="chat">
        {messages.length === 0 && (
          <div className="empty">
            <p>输入一句话开始对话。</p>
            <p className="hint">开发环境通过 Vite 将 /api 代理到后端 8080 端口。</p>
          </div>
        )}

        {messages.map((message) => (
          <div key={message.id} className={`row ${message.role}`}>
            <div className="bubble">
              {message.role === 'user' ? (
                <p className="text">{message.text}</p>
              ) : (
                <>
                  {message.reasoning && (
                    <details className="reasoning">
                      <summary>思考过程</summary>
                      <pre>{message.reasoning}</pre>
                    </details>
                  )}
                  <p className="text">{message.answer || (message.streaming ? '生成中…' : '')}</p>
                  {message.streaming && <span className="cursor" />}
                </>
              )}
            </div>
          </div>
        ))}
      </main>

      {error && <div className="error">{error}</div>}

      <footer className="composer">
        <textarea
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="输入提示词，Enter 发送，Shift+Enter 换行"
          rows={3}
          disabled={loading}
        />
        <div className="actions">
          <span className="tip">Enter 发送 · Shift+Enter 换行</span>
          {loading ? (
            <button type="button" onClick={stop}>
              停止生成
            </button>
          ) : (
            <button type="button" onClick={() => void send()} disabled={!prompt.trim()}>
              发送
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
