'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, errorText, type Locale } from '../planning/model';
import { copy } from '../copy';
import { office } from './labels';

export type User = {
  id: string;
  email: string;
  displayName: string | null;
  preferredLocale: Locale | null;
  role: 'CUSTOMER' | 'MANAGER' | 'ADMIN';
};
export function Profile({
  locale,
  user,
  update,
}: {
  locale: Locale;
  user: User;
  update: (user: User) => void;
}) {
  const t = office[locale];
  const [msg, setMsg] = useState(''),
    [busy, setBusy] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setMsg('');
    try {
      const result = await api<User>('auth/me', 'PATCH', {
        displayName: String(f.get('displayName')).trim() || null,
        preferredLocale: f.get('preferredLocale'),
      });
      update(result);
      setMsg(t.saved);
      if (result.preferredLocale !== locale)
        window.location.assign('/' + result.preferredLocale + '/account');
    } catch (err) {
      setMsg(errorText(err, locale));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="planning gov">
      <a href={'/' + locale}>← {t.back}</a>
      <div className="gov-split">
        <section>
          <h1>{t.account}</h1>
          <p>{user.email}</p>
          <p>{t.pref}</p>
        </section>
        <form className="sheet plan-form" onSubmit={save}>
          <label>
            {t.name}
            <input
              name="displayName"
              maxLength={100}
              defaultValue={user.displayName ?? ''}
              autoComplete="name"
            />
          </label>
          <label>
            {t.language}
            <select name="preferredLocale" defaultValue={user.preferredLocale ?? locale}>
              <option lang="km" value="km">
                ខ្មែរ
              </option>
              <option lang="en" value="en">
                English
              </option>
            </select>
          </label>
          <button disabled={busy}>{t.save}</button>
          <div role="status">{msg}</div>
          <a href={'/' + locale + '/recover'}>{t.reset}</a>
        </form>
      </div>
    </main>
  );
}
export function Recovery({ locale }: { locale: Locale }) {
  const t = office[locale],
    c = copy[locale],
    other = locale === 'en' ? 'km' : 'en';
  const [hash, setHash] = useState<string | null>(null),
    [msg, setMsg] = useState(''),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  useEffect(() => {
    const open = () => {
      const h = window.location.hash;
      setHash(h);
      setMsg('');
      setDone(false);
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    if (hash && f.get('password') !== f.get('confirm')) return setMsg(t.mismatch);
    setBusy(true);
    setMsg('');
    try {
      if (hash) {
        await api('auth/reset-password', 'POST', { token: hash.slice(1), password: f.get('password') });
        window.history.replaceState(null, '', window.location.pathname);
        setHash('');
        setDone(true);
        setMsg(t.done);
      } else {
        await api('auth/forgot-password', 'POST', { email: f.get('email'), locale });
        setMsg(t.mail);
      }
      form.reset();
    } catch (err) {
      setMsg(
        err instanceof ApiError && err.status === 503
          ? t.disabled
          : err instanceof ApiError && err.status === 400 && hash
            ? t.invalid
            : c.failed,
      );
    } finally {
      setBusy(false);
    }
  }
  const invalid = hash && !/^#[a-f0-9]{64}$/.test(hash);
  return (
    <>
      <header className="directory-header">
        <a className="brand" href={'/' + locale}>
          <span className="rings" aria-hidden />
          {c.brand}
        </a>
        <a lang={other} href={'/' + other + '/recover' + (invalid ? '' : (hash ?? ''))}>
          {other === 'km' ? 'ខ្មែរ' : 'English'}
        </a>
      </header>
      <main>
        <section>
          <h1>{hash || done ? t.reset : t.forgot}</h1>
          {!done && <p>{hash ? t.passwordHint : t.recoveryHint}</p>}
        </section>
        <section className="card gov-recovery">
          {invalid ? (
            <p role="alert">{t.invalid}</p>
          ) : (
            !done &&
            hash !== null && (
              <form key={hash} onSubmit={submit}>
                {hash ? (
                  <>
                    {(['password', 'confirm'] as const).map((key) => (
                      <label key={key}>
                        {t[key]}
                        <input
                          type="password"
                          name={key}
                          autoComplete="new-password"
                          required
                          minLength={12}
                          maxLength={128}
                        />
                      </label>
                    ))}
                  </>
                ) : (
                  <label>
                    {c.email}
                    <input name="email" type="email" maxLength={254} autoComplete="email" required />
                  </label>
                )}
                <button disabled={busy}>{hash ? t.reset : t.request}</button>
              </form>
            )
          )}
          <div role="status">{msg}</div>
          {hash && <a href={'/' + locale + '/recover'}>{t.again}</a>}
          <a href={'/' + locale}>{c.login} →</a>
        </section>
      </main>
    </>
  );
}
