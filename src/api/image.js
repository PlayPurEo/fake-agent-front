/**
 * 图片附件处理：校验 + 读取为 data URL。
 *
 * 后端约定：请求体里的 image 为 { data: 纯 base64, mediaType }，
 * 界面缩略图用 data URL（带 data: 前缀）。
 */

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

/** 把 File 转成附件对象；不满足约束时抛出可直接展示的错误。 */
export function readImageFile(file) {
  if (!file) return Promise.reject(new Error('未选择图片'));
  if (!ALLOWED_TYPES.has(file.type)) {
    return Promise.reject(new Error('仅支持 jpg / png / webp / gif 格式'));
  }
  if (file.size > MAX_SIZE) {
    return Promise.reject(new Error('图片不能超过 5MB'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const commaIndex = dataUrl.indexOf(',');
      if (commaIndex === -1) {
        reject(new Error('图片读取失败'));
        return;
      }
      resolve({
        dataUrl,
        base64: dataUrl.slice(commaIndex + 1),
        mediaType: file.type,
      });
    };
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(file);
  });
}

/** 从剪贴板事件里找第一张图片文件。 */
export function imageFromClipboard(event) {
  const items = event.clipboardData?.items;
  if (!items) return null;
  for (const item of items) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      return item.getAsFile();
    }
  }
  return null;
}
