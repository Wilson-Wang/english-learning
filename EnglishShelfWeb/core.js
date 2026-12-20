(function (root) {
const tableCRC=Array.from({length:256},(_,v)=>{for(let i=0;i<8;i++)v=v&1?0xedb88320^(v>>>1):v>>>1;return v})
async function crc(blob){
 let value=-1
 for(const byte of new Uint8Array(await blob.arrayBuffer()))value=tableCRC[(value^byte)&255]^(value>>>8)
 return (value^-1)>>>0
}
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
      if (!name.endsWith('/')) entries.set(name, {name, method, size, unpacked, checksum:data.getUint32(p+16,true), offset:localOffset});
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
    if (await crc(result) !== entry.checksum) throw Error('文件校验失败 · ' + entry.name);
    return result;
  }
  function validateManifest(m, files) {
    const valid = s => typeof s === 'string' && s.trim();
    const resource = path => {
      if (!valid(path) || path.startsWith('/') || path.includes('\\') || path.split('/').some(x => !x || x === '.' || x === '..') || !files.has(path)) throw Error('教材包缺少文件或路径无效：' + path);
    };
    const v4 = m.formatVersion === 4;
    if (![2,3,4].includes(m.formatVersion)) throw Error('请导入带逐句时间轴的新版完整教材（formatVersion 2、3 或 4）');
    if (!valid(m.seriesId) || !valid(m.title) || !Array.isArray(m.episodes) || !m.episodes.length) throw Error('manifest.json 的剧集信息无效');
    function cover(path) {
      resource(path);
      if (!/\.(png|jpe?g)$/i.test(path)) throw Error('封面请使用 PNG 或 JPEG：' + path);
    }
    if (v4 && (!Number.isSafeInteger(m.packageVersion) || m.packageVersion < 1))
      throw Error('v4 教材需要正整数 packageVersion');
    if (v4 || m.cover) cover(m.cover);
    function rect(r){return Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[0]>=0&&r[1]>=0&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1.00001&&r[1]+r[3]<=1.00001}
    if(m.dictionary)for(const v of Object.values(m.dictionary)){
      if(!v||['meaning','ipa','lemma','sense'].some(k=>v[k]!=null&&typeof v[k]!=='string'))throw Error('词典字段错误')
    }
    const ids = new Set();
    for (const e of m.episodes) {
      if (!valid(e.id) || !valid(e.title) || ids.has(e.id) || !e.pageAudio || typeof e.pageAudio !== 'object' || Array.isArray(e.pageAudio)) throw Error('分集信息无效或 ID 重复');
      ids.add(e.id); resource(e.pdf);
      if (v4 || e.cover) cover(e.cover);
      if (v4 && (!e.orientation || !e.pageSentences || Array.isArray(e.pageSentences) || typeof e.pageSentences !== 'object'))
        throw Error(e.title + ' 缺少页面方向或句子表');
      if (e.orientation !== undefined || e.pageOrientation !== undefined) {
        const pages = e.pageOrientation;
        const values = Object.values(pages || {});
        if (!values.length || Array.isArray(pages) ||
            values.some((v,i) => !['portrait','landscape'].includes(v) || !Object.hasOwn(pages,i+1)) ||
            Object.keys(e.pageAudio).some(page => !Object.hasOwn(pages,page)))
          throw Error(e.title + ' 的 pageOrientation 需从第 1 页连续标记横竖方向');
        const direction = new Set(values).size > 1 ? 'mixed' : values[0];
        if (direction !== e.orientation) throw Error(e.title + ' 的 orientation 应为 ' + direction);
      }
      for (const [page, path] of Object.entries(e.pageAudio)) {
        if (!/^[1-9]\d*$/.test(page)) throw Error('无效页码：' + page);
        resource(path);
        const rows = e.pageSentences?.[page];
        const label = e.title + ' 第 ' + page + ' 页';
        if (!Array.isArray(rows) || !rows.length) throw Error(label + '缺少句子时间轴');
        let end = 0;
        for (const [i, row] of rows.entries()) {
          if (!valid(row?.text) || !Number.isFinite(row.start) || !Number.isFinite(row.end) ||
              row.start < end || row.end <= row.start) throw Error(label + '第 ' + (i+1) + ' 句文字或时间范围无效');
          if(row.translation!=null && !valid(row.translation))throw Error(label+'译文无效')
          if(row.regions&&(!Array.isArray(row.regions)||!row.regions.every(rect)))throw Error(label+'句子坐标无效')
          if(row.words&&(!Array.isArray(row.words)||!row.words.every(w=>valid(w?.text)&&(w.meaning==null||valid(w.meaning))&&rect(w.rect)&&((w.start==null&&w.end==null)||(Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start>=row.start&&w.end>w.start&&w.end<=row.end)))))throw Error(label+'单词坐标无效')
          if(row.phrases!=null && (!Array.isArray(row.phrases)||!Array.isArray(row.words)||
            !row.phrases.every((p,j)=>Number.isInteger(p?.first)&&Number.isInteger(p.last)&&
              p.first>=0&&p.last>p.first&&p.last<row.words.length&&valid(p.meaning)&&
              (!j||p.first>row.phrases[j-1].last))))throw Error(label+'短语范围或释义无效')
          if (v4) {
            const where = label+'第 '+(i+1)+' 句';
            if (!valid(row.translation) || !row.words?.length || !row.regions?.length)
              throw Error(where+' 缺少译文、词框或句框');
            const tokens = row.text.match(/[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g) || [];
            if (tokens.length !== row.words.length || tokens.some((token,j)=>token!==row.words[j].text))
              throw Error(where+' 单词与原文顺序不符');
            for (const [j,word] of row.words.entries()) {
              const unit = row.phrases?.find(p=>j>=p.first && j<=p.last) || word;
              if (!valid(unit.meaning) || !valid(unit.senseId))
                throw Error(where+' 第 '+(j+1)+' 词缺少本句释义或 senseId');
            }
          }
          end = row.end;
        }
      }
      for (const page of Object.keys(e.pageSentences || {})) {
        if (!Object.hasOwn(e.pageAudio, page)) throw Error(e.title + ' 第 ' + page + ' 页时间轴没有对应音频');
      }
    }
    return m;
  }
  function swipeDirection(x1,y1,x2,y2){const dx=x2-x1,dy=y2-y1;return Math.abs(dx)>=50 && Math.abs(dx)>Math.abs(dy)*1.2?(dx<0?1:-1):0;}
function clipBounds(rows,idx){
 const s=rows[idx],prev=rows[idx-1],next=rows[idx+1]
 return {
  start:Math.max(0,s.start-.12,prev?(prev.end+s.start)/2:0),
  end:Math.min(next?(s.end+next.start)/2:Infinity,s.end+.22)
 }
}
  const api = {crc, clipBounds, readZip, readEntry, validateManifest, swipeDirection};
  if (typeof module !== 'undefined') module.exports = api; else root.ShelfCore = api;
})(globalThis);
