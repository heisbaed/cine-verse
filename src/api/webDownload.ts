import { isShortClip } from './featureDuration';
import type { PlaybackSource } from '@/types/playback';

export type FileChoice = {
  id: string;
  url: string;
  quality: string;
  source: PlaybackSource;
  size?: number;
  audioUrl?: string;
  duration?: number;
  estimated?: boolean;
};

const attributes = (line: string) => Object.fromEntries(
  [...line.matchAll(/([A-Z-]+)=(?:"([^"]*)"|([^,]+))/g)].map(match => [match[1], match[2] ?? match[3]]),
);

type Segment = { url: string; seconds: number; length?: number };
type Playlist = { segments: Segment[]; duration: number; init?: string };

function mediaPlaylist(lines: string[], base: string): Playlist | null {
  if (!lines.includes('#EXT-X-ENDLIST')) return null;
  const segments: Segment[] = [];
  let seconds = 0, length: number | undefined, init: string | undefined;
  for (const line of lines) {
    if (line.startsWith('#EXTINF:')) seconds = parseFloat(line.slice(8));
    else if (line.startsWith('#EXT-X-BYTERANGE:')) length = parseInt(line.slice(17), 10);
    else if (line.startsWith('#EXT-X-MAP:')) {
      const uri = attributes(line).URI;
      if (uri) init = new URL(uri, base).href;
    } else if (line && !line.startsWith('#') && seconds > 0) {
      segments.push({ url: new URL(line, base).href, seconds, length });
      seconds = 0; length = undefined;
    }
  }
  return segments.length ? { segments, duration: segments.reduce((sum, s) => sum + s.seconds, 0), init } : null;
}

async function readPlaylist(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const lines = (await res.text()).trim().split(/\r?\n/).map(line => line.trim());
  return lines[0] === '#EXTM3U' ? lines : [];
}

async function probe(url: string, limit: number, signal: AbortSignal) {
  const res = await fetch(url, { signal, headers: { Range: 'bytes=0-' + (limit - 1) } });
  if (!res.ok || !res.body) throw new Error('Media probe failed');
  const total = res.status === 206 ? Number(res.headers.get('Content-Range')?.split('/')[1]) : Number(res.headers.get('Content-Length'));
  const reader = res.body.getReader();
  const bytes = new Uint8Array(limit);
  let pos = 0;
  try {
    while (pos < limit) {
      const { done, value } = await reader.read();
      if (done) break;
      const piece = value.subarray(0, limit - pos);
      bytes.set(piece, pos); pos += piece.length;
    }
  } finally { void reader.cancel().catch(() => {}); }
  return { bytes: bytes.subarray(0, pos), total: total > 0 ? total : undefined };
}

async function resolution(bytes: Uint8Array) {
  const { Input, BufferSource, MPEG_TS, MP4 } = await import('mediabunny');
  let start = 0;
  // Some transport streams have a small image header before the TS sync bytes.
  for (let i = 0; i + 376 < bytes.length; i++) {
    if (bytes[i] === 0x47 && bytes[i+188] === 0x47 && bytes[i+376] === 0x47) { start = i; break; }
  }
  const input = new Input({ source: new BufferSource(bytes.subarray(start)), formats: [MPEG_TS, MP4] });
  try {
    const track = await input.getPrimaryVideoTrack();
    const height = await track?.getDisplayHeight();
    return height ? height + 'p' : undefined;
  } finally { input.dispose(); }
}

async function byteEstimate(list: Playlist, signal: AbortSignal) {
  if (list.segments.every(s => s.length && s.length > 0)) return list.segments.reduce((sum, s) => sum + s.length!, 0);
  // Measure actual segment lengths across the timeline, weighted by their playback durations.
  const count = Math.min(7, list.segments.length);
  const samples = await Promise.all(Array.from({ length: count }, async (_, i) => {
    const s = list.segments[Math.floor((i + 0.5) * list.segments.length / count)];
    const size = s.length ?? (await probe(s.url, 1, signal)).total;
    return size ? { size, seconds: s.seconds } : null;
  }).map(p => p.catch(() => null)));
  const valid = samples.filter(s => s !== null);
  if (valid.length < Math.min(count, 4)) return undefined;
  return list.duration * valid.reduce((n,s) => n+s.size, 0) / valid.reduce((n,s) => n+s.seconds, 0);
}

export async function fileChoices(source: PlaybackSource, runtime: number | undefined, signal: AbortSignal,
  publish: (choice: FileChoice) => void) {
  if (source.contentType === 'dash') return;
  const base = { id: source.id, url: source.url, quality: source.quality, source };
  if (source.contentType !== 'hls') {
    publish(base);
    const { total, bytes } = await probe(source.url, 128 * 1024, signal);
    if (total) publish({ ...base, size: total });
    const quality = await resolution(bytes).catch(() => undefined);
    if (quality) publish({ ...base, quality, size: total });
    return;
  }

  const lines = await readPlaylist(source.url, signal);
  const audio = lines.filter(l => l.startsWith('#EXT-X-MEDIA:')).map(attributes).filter(a => a.TYPE === 'AUDIO');
  const variants: FileChoice[] = [];
  for (const [i, line] of lines.entries()) {
    if (!line.startsWith('#EXT-X-STREAM-INF:') || !lines[i+1] || lines[i+1].startsWith('#')) continue;
    const attrs = attributes(line);
    const group = audio.filter(a => a['GROUP-ID'] === attrs.AUDIO);
    const rendition = group.find(a => a.DEFAULT === 'YES') ?? group[0];
    const height = Number(attrs.RESOLUTION?.split('x')[1]);
    variants.push({ ...base, id: source.id + '-' + i, url: new URL(lines[i+1], source.url).href,
      quality: height > 0 ? height + 'p' : source.quality,
      audioUrl: rendition?.URI ? new URL(rendition.URI, source.url).href : undefined });
  }
  await Promise.allSettled((variants.length ? variants : [base as FileChoice]).map(async choice => {
    const list = mediaPlaylist(choice.url === source.url ? lines : await readPlaylist(choice.url, signal), choice.url);
    if (!list || isShortClip(list.duration, runtime)) return;
    const item = { ...choice, duration: list.duration };
    publish(item);
    await Promise.allSettled([
      (async () => {
        if (/^\d+p$/i.test(item.quality)) return;
        const { bytes } = await probe(list.init ?? list.segments[0].url, 192 * 1024, signal);
        const quality = await resolution(bytes);
        if (quality) { item.quality = quality; publish({ ...item }); }
      })(),
      (async () => {
        const audioList = choice.audioUrl ? mediaPlaylist(await readPlaylist(choice.audioUrl, signal), choice.audioUrl) : null;
        if (choice.audioUrl && !audioList) return;
        const [videoBytes, audioBytes] = await Promise.all([byteEstimate(list, signal), audioList ? byteEstimate(audioList, signal) : 0]);
        if (videoBytes && audioBytes !== undefined) { item.size = videoBytes + audioBytes; item.estimated = true; publish({ ...item }); }
      })(),
    ]);
  }));
}
