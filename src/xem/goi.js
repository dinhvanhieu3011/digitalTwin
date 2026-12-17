/** Giải chỉ mục một lần, mỗi ô là một view trên gói chung (không nhân bản toàn gói). */
export function moGoi(buf) {
  const len = new DataView(buf).getUint32(0, true);
  const entries = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  let off = len + 4;
  const tiles = new Map();
  for (const [name, n] of entries) {
    if (!Number.isSafeInteger(n) || n <= 0 || tiles.has(name)) throw new Error('Chỉ mục tile không hợp lệ');
    tiles.set(name, new Uint8Array(buf, off, n));
    off += n;
  }
  if (off !== buf.byteLength) throw new Error('Sai cỡ gói tile');
  return tiles;
}

/** Mỗi lớp có một Promise. Huỷ một ô khi lia máy không huỷ các ô khác cùng gói.
 * Thiếu gói, gói hỏng, ô ngoài gói → để bộ nạp dùng URL GLB bình thường. */
export function khoGoi(packs, load = fetch) {
  const cache = new Map();
  function nap(layer) {
    if (!packs || !Object.hasOwn(packs, layer)) return null;
    if (!cache.has(layer)) {
      const p = load(packs[layer], { credentials: 'omit', priority: layer === 'cong-trinh' ? 'high' : 'auto' })
        .then(async res => res.ok ? moGoi(await res.arrayBuffer()) : null)
        .catch(() => null);
      cache.set(layer, p);
    }
    return cache.get(layer);
  }
  return {
    nap,
    async lay(path, signal) {
      const parts = path.split('/');
      const layer = parts[1] === 'assets' ? 'cong-trinh' : parts.at(-2);
      const tiles = await nap(layer);
      signal?.throwIfAborted();
      return tiles?.get(parts.at(-1)) ?? null;
    },
  };
}
