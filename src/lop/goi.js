/** Giải chỉ mục một lần, mỗi tệp là một view trên gói chung (không nhân bản toàn gói). */
export function moGoi(buf) {
  const len = new DataView(buf).getUint32(0, true);
  const entries = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  let off = len + 4;
  const tep = new Map();
  for (const [name, n] of entries) {
    if (!Number.isSafeInteger(n) || n <= 0 || tep.has(name)) throw new Error('Chỉ mục gói không hợp lệ');
    tep.set(name, new Uint8Array(buf, off, n));
    off += n;
  }
  if (off !== buf.byteLength) throw new Error('Sai cỡ gói');
  return tep;
}

/**
 * Các gói của một phiên bản. `theoLop`: { [lớp]: URL gói } — nhiều lớp có thể chung một gói (tuyến ngầm nhìn xa). Mỗi gói tải một lần.
 * Huỷ một ô khi lia máy không huỷ các ô khác cùng gói. Thiếu gói, gói hỏng, tệp không có trong gói → null: tải tệp rời như bình thường.
 */
export function khoGoi(theoLop, tai = (...a) => fetch(...a)) {
  const cache = new Map();
  function nap(lop) {
    if (!theoLop || !Object.hasOwn(theoLop, lop)) return null;
    const url = theoLop[lop];
    if (!cache.has(url)) {
      cache.set(url, tai(url, { credentials: 'omit', priority: lop === 'cong-trinh' ? 'high' : 'auto' })
        .then(async res => (res.ok ? moGoi(await res.arrayBuffer()) : null))
        .catch(() => null));
    }
    return cache.get(url);
  }
  return {
    nap,
    /** `ten`: tên tệp trong gói. `lop`: lớp có gói đó; bỏ trống thì là đoạn đầu của `ten` ('<lớp>/<tệp>' của bản dựng). → Uint8Array | null */
    async lay(ten, signal, lop = ten.split('/')[0]) {
      const tep = await nap(lop);
      signal?.throwIfAborted();
      return tep?.get(ten) ?? null;
    },
  };
}
