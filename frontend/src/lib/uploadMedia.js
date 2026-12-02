import api from './axios';

function emitPercent(event, file, onProgress) {
  if (!onProgress) return;
  const total = event.total || file?.size || 0;
  if (!total) return;
  onProgress(Math.min(100, Math.round((event.loaded / total) * 100)));
}

export async function uploadMedia(file, { fieldName = 'image', path = '/uploads/single', onProgress } = {}) {
  const body = new FormData();
  body.append(fieldName, file);
  const res = await api.post(path, body, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (event) => emitPercent(event, file, onProgress),
  });
  return res.data?.data?.url || res.data?.url || '';
}

export async function uploadMediaList(files, options = {}) {
  const list = Array.from(files || []);
  const urls = [];
  const total = list.reduce((sum, file) => sum + (file.size || 1), 0) || 1;
  let done = 0;
  for (const file of list) {
    const size = file.size || 1;
    const url = await uploadMedia(file, {
      ...options,
      onProgress: (percent) => {
        const loaded = done + (size * percent) / 100;
        options.onProgress?.(Math.min(99, Math.round((loaded / total) * 100)));
      },
    });
    done += size;
    if (url) urls.push(url);
  }
  if (list.length) options.onProgress?.(100);
  return urls;
}
