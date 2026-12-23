// Một lượt tải cho nhiều tệp nhỏ. Header: u32 LE độ dài JSON, [[tên, số byte], ...], rồi nối các tệp. Tên = '<lớp>/<tệp>'.
export function dongGoi(files) {
  const header = Buffer.from(JSON.stringify(files.map(([name, buf]) => [name, buf.length])));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(header.length);
  return Buffer.concat([size, header, ...files.map(([, buf]) => buf)]);
}
