import { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { fileChoices, type FileChoice } from '@/api/webDownload';
import type { PlaybackRequest, PlaybackSource } from '@/types/playback';

import { downloadSourceAsFile } from '@/api/browserDownload';

import TorrentModal from './TorrentModal';

interface Props {
  imdbId?: string | null;
  year?: string;
  isOpen: boolean;
  onClose: () => void;
  request: PlaybackRequest | null;
  title: string;
  runtime?: number;
  sources: PlaybackSource[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function sortChoices(choices: FileChoice[]) {
  return [...choices].sort((a, b) => (parseInt(b.quality) || 0) - (parseInt(a.quality) || 0));
}

export default function DownloadModal({ isOpen, onClose, request, title, runtime, imdbId, year, sources, loading, error, onRetry }: Props) {
  const [torrents, setTorrents] = useState(false);
  const [choices, setChoices] = useState<FileChoice[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const scanned = useRef(new Set<string>());
  const probes = useRef<AbortController | null>(null);
  const requestKey = request ? `${request.kind}:${request.tmdbId}:${request.season}:${request.episode}` : '';

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    probes.current = controller;
    scanned.current.clear();
    setChoices([]);
    setTorrents(false);
    setSelected(null);
    setPending(0);
    setMessage('');
    setBusy(false);
    return () => {
      controller.abort();
    };
  }, [isOpen, requestKey]);

  useEffect(() => {
    const signal = probes.current?.signal;
    if (!isOpen || !signal || signal.aborted) return;
    for (const source of sources) {
      if (scanned.current.has(source.url)) continue;
      scanned.current.add(source.url);
      setPending((count) => count + 1);
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(18_000)]);
      void fileChoices(source, runtime, timeout, item => {
        if (signal.aborted) return;
        const updated = { ...item };
        setChoices(current => sortChoices([...current.filter(row => row.url !== updated.url), updated]));
      }).catch(() => {}).finally(() => {
        if (!signal.aborted) setPending((count) => count - 1);
      });
    }
  }, [isOpen, requestKey, sources, runtime]);

  if (!isOpen) return null;
  if (torrents) return <TorrentModal isOpen onClose={onClose} movieTitle={title} imdbId={imdbId} year={year}
    episode={request?.kind === 'tv' ? { season: request.season!, episode: request.episode! } : undefined} />;
  const choice = choices.find((item) => item.url === selected) ?? choices[0];
  const finding = Boolean(loading) || pending > 0;

  const save = async () => {
    const signal = probes.current?.signal;
    if (!choice || busy || !signal) return;
    setSelected(choice.url);
    setBusy(true);
    setMessage('');
    try {
      await downloadSourceAsFile(choice, title);
      if (!signal.aborted) onClose();
    } catch (error) {
      if (!signal.aborted) setMessage(error instanceof Error ? error.message : 'Could not start the download.');
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  };

  return (
    <div className="media-dialog media-on-dark fixed inset-0 z-[100] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog" aria-modal="true" aria-label={`Download ${title}`}
      onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
      <section className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-3xl border border-white/15 bg-[#141217] p-5 text-white shadow-2xl sm:p-6">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold">Download</h2>
            <p className="mt-1 line-clamp-2 text-sm text-white/60">{title}</p>
          </div>
          <button type="button" aria-label="Close download" onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10">
            <X size={18} />
          </button>
        </div>

        <div className="quality-list my-4 flex min-h-0 flex-col gap-1 overflow-auto">
          {choices.map((item, index) => (
            <label key={item.url} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-transparent px-3 py-2 has-checked:border-gold/70 has-checked:bg-gold/10 focus-within:outline-2 focus-within:outline-gold">
              <input type="radio" name="download-quality" disabled={busy} checked={choice?.url === item.url}
                onChange={() => setSelected(item.url)} className="accent-gold" />
              <span className="flex-1 text-sm font-semibold">{/^auto$|^unknown$/i.test(item.quality) ? (choices.length === 1 ? 'Original video' : 'Video option ' + (index + 1)) : item.quality}
                {item.duration && <small className="ml-2 font-normal text-white/70">{Math.round(item.duration / 60)} min</small>}</span>
              <span className="text-xs text-white/75">{item.size ? (item.estimated ? '≈ ' : '') + (item.size >= 1e9 ? (item.size / 1e9).toFixed(2) + ' GB' : Math.round(item.size / 1e6) + ' MB') : pending ? 'Checking size…' : 'Size unknown'}</span>
            </label>
          ))}
          {!choices.length && <p className="py-3 text-sm text-white/65">{finding ? 'Finding download qualities…' : error || 'No compatible download is available.'}</p>}
        </div>

        {message && <p role="status" className="mb-3 text-sm text-white/70">{message}</p>}
        <button type="button" className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gold p-3.5 font-bold text-black disabled:opacity-40"
          disabled={!choice || busy} onClick={() => void save()}>
          <Download size={18} />{busy ? 'Saving…' : 'Download'}
        </button>
        <button type="button" onClick={() => setTorrents(true)} className="mt-3 self-center rounded-xl px-3 py-2 text-sm font-semibold text-gold">Torrent downloads</button>
        {!choices.length && !finding && onRetry && <button type="button" className="mt-3 self-center text-sm font-semibold text-gold"
          onClick={() => { scanned.current.clear(); onRetry(); }}>Try again</button>}
      </section>
    </div>
  );
}
