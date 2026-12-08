import type { ChatChunk } from '../types';

/**
 * 调用后端 SSE 接口，逐块回调。
 *
 * 注意：data 行在冒号后可能有一个 SSE 分隔符空格，只去掉这一个，
 * 其余前导空格属于模型输出的 token，必须保留。
 */
export async function streamChat(
  prompt: string,
  onChunk: (chunk: ChatChunk) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`请求失败：HTTP ${response.status}`);
  }
  if (!response.body) {
    throw new Error('响应体为空');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let event = 'message';
  let dataLines: string[] = [];

  const dispatch = () => {
    if (dataLines.length === 0) {
      event = 'message';
      return;
    }
    const data = dataLines.join('\n');
    dataLines = [];
    const currentEvent = event;
    event = 'message';

    if (data === '[DONE]') {
      onChunk({ type: 'done', text: '' });
      return;
    }
    onChunk({
      type: currentEvent === 'reasoning' ? 'reasoning' : 'message',
      text: data,
    });
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    let newlineIndex: number;
    while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newlineIndex).replace(/\r$/, '');
      buffer = buffer.slice(newlineIndex + 1);

      if (line === '') {
        dispatch();
      } else if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).replace(/^ /, ''));
      }
      // 注释行（例如 : keep-alive）和其他字段忽略
    }
  }

  if (dataLines.length > 0) {
    dispatch();
  }
}
