// Clips ship as one pack per scenario; slice each clip out on demand.
export function makeClipResolver(fetchFn, toUrl) {
  const packs = new Map();   // pack path -> Promise<ArrayBuffer>
  const urls = new Map();    // pack:offset -> url
  return async function resolve(item) {
    if (!item.pack) return item.audio;
    const key = item.pack + ':' + item.offset;
    if (urls.has(key)) return urls.get(key);
    if (!packs.has(item.pack)) {
      const p = fetchFn(item.pack).then(r => { if (!r.ok) throw new Error('pack ' + r.status); return r.arrayBuffer(); });
      p.catch(() => packs.delete(item.pack));
      packs.set(item.pack, p);
    }
    const buf = await packs.get(item.pack);
    const url = toUrl(new Blob([buf.slice(item.offset, item.offset + item.length)], { type: 'audio/mpeg' }));
    urls.set(key, url);
    return url;
  };
}
