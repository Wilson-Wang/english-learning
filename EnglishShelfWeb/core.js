(function (root) {
  async function readZip(file) {
    const tailStart = Math.max(0, file.size - 65557);
    const tail = new DataView(await file.slice(tailStart, file.size).arrayBuffer());
    let end = tail.byteLength - 22;
    while (end >= 0 && (tail.getUint32(end, true) !== 0x06054b50 || end + 22 + tail.getUint16(end + 20, true) !== tail.byteLength)) end--;
    if (end < 0) throw Error('无法读取 ZIP 目录');
    const count = tail.getUint16(end + 10, true), length = tail.getUint32(end + 12, true), offset = tail.getUint32(end + 16, true);
    if (tail.getUint16(end + 4, true) || tail.getUint16(end + 6, true) || count === 0xffff || length === 0xffffffff || offset === 0xffffffff) throw Error('不支持分卷或 ZIP64 教材包');
    if (offset + length > tailStart + end) throw Error('ZIP 目录损坏');
    const data = new DataView(await file.slice(offset, offset + length).arrayBuffer()), entries = new Map();
    let p = 0;
    for (let i = 0; i < count; i++) {
      if (p + 46 > data.byteLength || data.getUint32(p, true) !== 0x02014b50) throw Error('ZIP 目录损坏');
      const flags = data.getUint16(p + 8, true), method = data.getUint16(p + 10, true), size = data.getUint32(p + 20, true), unpacked = data.getUint32(p + 24, true);
      const nameLength = data.getUint16(p + 28, true), extra = data.getUint16(p + 30, true), comment = data.getUint16(p + 32, true), localOffset = data.getUint32(p + 42, true);
      if (p + 46 + nameLength + extra + comment > data.byteLength) throw Error('ZIP 目录损坏');
      const name = new TextDecoder().decode(new Uint8Array(data.buffer, data.byteOffset + p + 46, nameLength));
      if (flags & 1) throw Error('不支持加密的 ZIP');
      if (entries.has(name)) throw Error('ZIP 中存在重复文件：' + name);
      if (!name.endsWith('/')) entries.set(name, {method, size, unpacked, offset:localOffset});
      p += 46 + nameLength + extra + comment;
    }
    return entries;
  }
  async function readEntry(file, entry) {
    const header = new DataView(await file.slice(entry.offset, entry.offset + 30).arrayBuffer());
    if (header.byteLength !== 30 || header.getUint32(0, true) !== 0x04034b50) throw Error('ZIP 文件损坏');
    const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
    if (start + entry.size > file.size) throw Error('ZIP 文件不完整');
    const source = file.slice(start, start + entry.size);
    let result;
    if (entry.method === 0) result = source;
    else if (entry.method === 8) result = await new Response(source.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    else throw Error('不支持的 ZIP 压缩方式');
    if (result.size !== entry.unpacked) throw Error('ZIP 文件解压长度不正确');
    return result;
  }
  function validateManifest(m, files) {
    const valid = s => typeof s === 'string' && s.trim();
    const resource = path => {
      if (!valid(path) || path.startsWith('/') || path.includes('\\') || path.split('/').some(x => !x || x === '.' || x === '..') || !files.has(path)) throw Error('教材包缺少文件或路径无效：' + path);
    };
    if (m.formatVersion !== 1 || !valid(m.seriesId) || !valid(m.title) || !Array.isArray(m.episodes) || !m.episodes.length) throw Error('manifest.json 的剧集信息无效');
    if (m.cover) resource(m.cover);
    const ids = new Set();
    for (const e of m.episodes) {
      if (!valid(e.id) || !valid(e.title) || ids.has(e.id) || !e.pageAudio || typeof e.pageAudio !== 'object' || Array.isArray(e.pageAudio)) throw Error('分集信息无效或 ID 重复');
      ids.add(e.id); resource(e.pdf);
      for (const [page, path] of Object.entries(e.pageAudio)) { if (!/^[1-9]\d*$/.test(page)) throw Error('无效页码：' + page); resource(path); }
    }
    return m;
  }
  function swipeDirection(x1,y1,x2,y2){const dx=x2-x1,dy=y2-y1;return Math.abs(dx)>=50 && Math.abs(dx)>Math.abs(dy)*1.2?(dx<0?1:-1):0;}
  const api = {readZip, readEntry, validateManifest, swipeDirection};
  if (typeof module !== 'undefined') module.exports = api; else root.ShelfCore = api;
})(globalThis);
