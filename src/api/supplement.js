function readArray(text, startIndex) {
  const items = [];
  let depth = 0;
  let objectStart = -1;
  let inString = false;
  let escaped = false;
  let sealed = false;

  for (let i = startIndex; i < text.length; i += 1) {
    const char = text[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === '[' || char === '{') {
      depth += 1;
      if (char === '{' && depth === 2) {
        objectStart = i;
      }
      continue;
    }

    if (char === ']' || char === '}') {
      if (char === '}' && depth === 2 && objectStart !== -1) {
        try {
          items.push(JSON.parse(text.slice(objectStart, i + 1)));
        } catch {
          // 单个用例 JSON 尚未完整或格式异常，跳过，等待后续 token
        }
        objectStart = -1;
      }
      depth -= 1;
      if (depth === 0) {
        sealed = true;
        break;
      }
      continue;
    }
  }

  return { items, sealed };
}

/**
 * 从补充用例的流式文本里提取总条数与已完成的用例。
 * 文本形如：「共补充测试用例 4 条」+ ```json {"total":4,"json":[...]} ```
 */
export function parseSupplement(text) {
  const result = { total: null, items: [], sealed: false };
  if (!text) return result;

  const totalMatch =
    text.match(/"total"\s*:\s*(\d+)/) || text.match(/共[^0-9\n]{0,16}(\d+)\s*条/);
  if (totalMatch) {
    result.total = Number(totalMatch[1]);
  }

  const keyIndex = text.indexOf('"json"');
  if (keyIndex !== -1) {
    const arrayStart = text.indexOf('[', keyIndex);
    if (arrayStart !== -1) {
      const { items, sealed } = readArray(text, arrayStart);
      result.items = items;
      result.sealed = sealed;
    }
  }

  if (result.total === null && result.items.length > 0) {
    result.total = result.items.length;
  }

  return result;
}
