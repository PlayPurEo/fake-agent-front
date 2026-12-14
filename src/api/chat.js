import { notifyUnauthorized } from './auth';

/**
 * 调用后端 SSE 接口，只把正式回答（message 事件）逐块回调。
 *
 * 注意：Spring 5.3 的 ServerSentEvent 写入器在 data: 后不额外加分隔符空格，
 * token 自身的前导空格就是内容的一部分，不能再去掉。
 */
export async function streamChat(endpoint, payload, onToken, signal) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    if (response.status === 401) notifyUnauthorized();
    throw new Error(`请求失败：HTTP ${response.status}`);
  }
  if (!response.body) {
    throw new Error('响应体为空');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let completed = false;
  let buffer = '';
  let event = 'message';
  let dataLines = [];

  const dispatch = () => {
    if (dataLines.length === 0) {
      event = 'message';
      return;
    }
    const data = dataLines.join('\n');
    dataLines = [];
    const currentEvent = event;
    event = 'message';

    if (currentEvent === 'done' && data.trim() === '[DONE]') completed = true;
    if (data === '[DONE]' || currentEvent !== 'message') {
      return;
    }
    onToken(data);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    let newlineIndex;
    while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newlineIndex).replace(/\r$/, '');
      buffer = buffer.slice(newlineIndex + 1);

      if (line === '') {
        dispatch();
      } else if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5));
      }
    }
  }

  if (dataLines.length > 0) {
    dispatch();
  }
  if (payload.sessionId && !completed) throw new Error('连接中断，本轮回答未确认保存');
}
