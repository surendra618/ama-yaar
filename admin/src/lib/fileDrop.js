function fileMatchesAccept(file, accept) {
  if (!accept) return true;
  const rules = accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (!rules.length) return true;

  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return rules.some((rule) => {
    if (rule.endsWith('/*')) {
      const prefix = rule.slice(0, -1);
      if (type.startsWith(prefix)) return true;
      // Some desktop drops arrive without a MIME type. Fall back to the file extension.
      if (prefix === 'image/') return /\.(png|jpe?g|webp|gif|avif|bmp|svg|heic|heif)$/.test(name);
      if (prefix === 'video/') return /\.(mp4|webm|mov|m4v|ogg)$/.test(name);
      return false;
    }
    if (rule.startsWith('.')) return name.endsWith(rule);
    return type === rule;
  });
}

function blockDrag(event) {
  event.preventDefault();
  event.stopPropagation();
}

/**
 * Drop handlers for an upload zone. Hidden file inputs do not receive drops,
 * so the zone itself must accept the files and forward them to onChange.
 */
export function isImageFile(file) {
  return fileMatchesAccept(file, 'image/*');
}

export function fileDropProps(onChange, { disabled = false, accept = '', onReject } = {}) {
  const setDragging = (event, dragging) => {
    if (dragging) event.currentTarget.dataset.dragging = 'true';
    else delete event.currentTarget.dataset.dragging;
  };

  return {
    onDragEnter: (event) => {
      blockDrag(event);
      if (!disabled) setDragging(event, true);
    },
    onDragOver: (event) => {
      blockDrag(event);
      if (event.dataTransfer) event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
    },
    onDragLeave: (event) => {
      blockDrag(event);
      if (!event.currentTarget.contains(event.relatedTarget)) setDragging(event, false);
    },
    onDrop: (event) => {
      blockDrag(event);
      setDragging(event, false);
      if (disabled) return;

      const incoming = Array.from(event.dataTransfer?.files || []);
      if (!incoming.length) return;

      const accepted = incoming.filter((file) => fileMatchesAccept(file, accept));
      if (!accepted.length) {
        onReject?.();
        return;
      }

      onChange({ target: { files: accepted, value: '' } });
    },
  };
}
