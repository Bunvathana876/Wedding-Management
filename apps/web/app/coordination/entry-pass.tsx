import { QRCodeCanvas } from 'qrcode.react';
import { useRef, useState } from 'react';
import { api, type Locale } from '../planning/model';
import { stamp } from '../booking/model';

export function EntryPass({ token, locale }: { token: string; locale: Locale }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  function download() {
    if (!canvas.current) return;
    const link = document.createElement('a');
    link.download = 'wedding-pass.png';
    link.href = canvas.current.toDataURL();
    link.click();
  }
  const en = locale === 'en';
  const [issued, setIssued] = useState<{ pass: string; expiresAt: string; table: string | null }>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function issue() {
    setBusy(true);
    setFailed(false);
    try {
      setIssued(await api('rsvp/pass', 'POST', { token }));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="entry-pass">
      {issued ? (
        <>
          {issued.table && <p><strong>{en ? 'Table' : 'តុ'} · {issued.table}</strong></p>}
          <QRCodeCanvas ref={canvas} size={320} level="M" value={issued.pass} marginSize={4}
            role="img" aria-label={en ? 'Entry pass' : 'ប័ណ្ណចូល'}
            style={{ width: 'min(100%, 16rem)', height: 'auto', display: 'block', margin: 'auto' }} />
          <button onClick={download}>{en ? 'Download pass' : 'ទាញយកប័ណ្ណ'}</button>
          <p>{en ? 'Valid until' : 'មានសុពលភាពដល់'} {stamp(issued.expiresAt, locale)}</p>
        </>
      ) : (
        <>
          <button disabled={busy} onClick={issue}>{en ? 'Get entry pass' : 'ទទួលប័ណ្ណចូល'}</button>
          <p>{en ? 'A new pass replaces your previous pass.' : 'ប័ណ្ណថ្មីនឹងជំនួសប័ណ្ណចាស់។'}</p>
        </>
      )}
      {failed && <p role="alert">{en ? 'Pass unavailable. Your RSVP is saved.' : 'មិនអាចចេញប័ណ្ណបានទេ។ ចម្លើយរបស់អ្នកបានរក្សាទុក។'}</p>}
    </div>
  );
}
