import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { stamp } from '../booking/model';
import { numberLabel, type Locale } from '../planning/model';
import { coordination } from './labels';
import type { GuestList } from './guests';
import type { useSection } from './common';

function Scanner({ onRead, unavailable }: { onRead: (pass: string) => void; unavailable: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const read = useRef(onRead);
  read.current = onRead;
  useEffect(() => {
    let stopped = false, timer = 0;
    let stream: MediaStream | undefined;
    function stop() {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    }
    async function start() {
      const { default: decode } = await import('jsqr');
      if (stopped) return;
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const player = video.current;
      if (stopped || !player) return stop();
      player.srcObject = stream;
      await player.play();
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = Math.round(640 * player.videoHeight / player.videoWidth);
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      function scan() {
        if (stopped) return;
        context.drawImage(player!, 0, 0, canvas.width, canvas.height);
        const frame = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = decode(frame.data, frame.width, frame.height);
        if (code) {
          stop();
          read.current(code.data);
        } else timer = window.setTimeout(scan, 200);
      }
      scan();
    }
    start().catch(() => { if (!stopped) setFailed(true); stop(); });
    return stop;
  }, []);
  return failed ? <p role="alert">{unavailable}</p> : <video ref={video} muted playsInline />;
}

export function Arrivals({ row, locale, busy, send, error, canPrint }: {
  error: string; canPrint: boolean; row: GuestList; locale: Locale; busy: boolean; send: ReturnType<typeof useSection<GuestList>>['send'];
}) {
  const en = locale === 'en';
  const [query, setQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const expected = row.guests.filter((guest) => guest.response === 'ATTENDING');
  const arrived = expected.filter((guest) => guest.arrivedAt)
    .sort((a, b) => b.arrivedAt!.localeCompare(a.arrivedAt!));
  const matches = expected.filter((guest) => guest.name.toLowerCase().includes(query.trim().toLowerCase()));
  const entry = arrived.find((guest) => guest.id === row.entry?.guestId);
  const n = (value: number) => numberLabel(value, locale);
  const table = (id: string | null) => row.tables.find((t) => t.id === id)?.name ?? (en ? 'Needs a seat' : 'ត្រូវការកន្លែងអង្គុយ');
  function scan(pass: string) {
    setScanning(false);
    if (!/^[a-f0-9]{48}$/.test(pass)) return setInvalid(true);
    void send('/arrivals', 'POST', { pass });
  }
  return (
    <details className="sheet arrivals" onToggle={(e) => { if (!e.currentTarget.open) setScanning(false); }}>
      <summary>{en ? 'Check in' : 'កត់ត្រាភ្ញៀវមកដល់'} · {n(arrived.length)} / {n(expected.length)}</summary>
      <button disabled={busy} onClick={() => { setInvalid(false); setScanning(!scanning); }}>
        <Camera size={18} /> {scanning ? (en ? 'Stop camera' : 'បិទកាមេរ៉ា') : (en ? 'Scan pass' : 'ស្កេនប័ណ្ណ')}
      </button>
      {scanning && <Scanner onRead={scan} unavailable={en ? 'Camera unavailable. Search by name below.' : 'កាមេរ៉ាមិនដំណើរការ។ សូមស្វែងរកតាមឈ្មោះ។'} />}
      {invalid && <p role="alert">{en ? 'Unrecognized QR code' : 'កូដ QR មិនត្រឹមត្រូវ'}</p>}
      {error && (
        <p className="arrival-fallback">
          {en ? 'Check the guest list before retrying.' : 'សូមពិនិត្យបញ្ជីភ្ញៀវមុនពេលព្យាយាមម្ដងទៀត។'}
          <button className="plain" disabled={!canPrint} onClick={() => window.print()}>
            {coordination[locale].printList}
          </button>
        </p>
      )}
      {!busy && !invalid && !scanning && !error && entry && (
        <p role="status">
          {row.entry?.duplicate ? (en ? 'Already checked in' : 'បានមកដល់រួចហើយ') : (en ? 'Checked in' : 'បានមកដល់')}
          {' · '}{entry.name} · {table(entry.tableId)} · {stamp(entry.arrivedAt!, locale)}
        </p>
      )}
      <label>{en ? 'Find arriving guest' : 'ស្វែងរកភ្ញៀវមកដល់'}
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {query.trim() && matches.map((guest) => (
        <p key={guest.id}>{guest.name} · {table(guest.tableId)}{' '}
           {guest.arrivedAt ? (
            <>
              {stamp(guest.arrivedAt, locale)}
              <button disabled={busy} className="plain" onClick={() => {
                const reason = prompt((en ? 'Reason for undoing arrival' : 'មូលហេតុកែការមកដល់') + ' · ' + guest.name);
                if (reason?.trim()) void send('/' + guest.id + '/correction', 'POST', { reason: reason.trim() });
              }}>{en ? 'Undo arrival' : 'កែការមកដល់'}</button>
            </>
          ) : (
            <button disabled={busy} onClick={() => {
              if (confirm((en ? 'Check in ' : 'កត់ត្រាការមកដល់របស់ ') + guest.name + '?')) {
                setInvalid(false);
                void send('/arrivals', 'POST', { guestId: guest.id });
              }
            }}>{en ? 'Confirm arrival' : 'បញ្ជាក់ការមកដល់'}</button>
          )}
        </p>
      ))}
      <h3>{en ? 'Recent arrivals' : 'ភ្ញៀវទើបមកដល់'}</h3>
      {arrived.slice(0, 5).map((guest) => <p key={guest.id}>{guest.name} · {stamp(guest.arrivedAt!, locale)}</p>)}
    </details>
  );
}
