'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { copy } from './copy';
import { labels } from './planning/labels';
import { api, ApiError, errorText, type Locale, type Summary } from './planning/model';
import { BookingDesk, type BookingPage } from './booking/desk';
import { bookingLabels } from './booking/labels';
import { Projects } from './planning/projects';
import { Inbox } from './coordination/inbox';
import { Checklist } from './coordination/checklist';
import { Guests } from './coordination/guests';
import type { Section } from './coordination/common';
import { WeddingBudget } from './budget/wedding-budget';
import { WeddingPlan } from './planning/wedding-plan';

import { Profile, type User } from './governance/account';
import { Reports, Directory } from './governance/staff';
import { office } from './governance/labels';
export default function Workspace({
  locale,
  projectId,
  booking,
  budget,
  section,
  panel,
}: {
  locale: Locale;
  projectId?: string;
  booking?: BookingPage;
  budget?: boolean;
  section?: Section;
  panel?: 'account' | 'reports' | 'admin/customers' | 'admin/audit';
}) {
  const t = copy[locale];
  const [user, setUser] = useState<User | null>(null);
  const [weddings, setWeddings] = useState<Summary[]>();
  const g = office[locale];
  const [busy, setBusy] = useState(true);
  const [register, setRegister] = useState(false);
  const [message, setMessage] = useState('');
  const b = bookingLabels[locale];
  const path = panel
    ? '/' + panel
    : booking
      ? booking.admin
        ? '/admin/bookings'
        : '/bookings' + (booking.packageId ? '?package=' + encodeURIComponent(booking.packageId) : '')
      : projectId
        ? '/weddings/' + encodeURIComponent(projectId) + (budget ? '/budget' : section ? '/' + section : '')
        : '';
  async function load(account: User) {
    setUser(account);
    if (booking || budget || section || panel) return;
    if (account.role === 'CUSTOMER') {
      if (!projectId) setWeddings(await api<Summary[]>('weddings'));
    }
  }
  useEffect(() => {
    api<User>('auth/me')
      .then(load)
      .catch((e) => {
        if (!(e instanceof ApiError && e.status === 401)) setMessage(t.failed);
      })
      .finally(() => setBusy(false));
  }, [projectId, t]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setMessage('');
    try {
      if (register) {
        await api('auth/register', 'POST', data);
        setRegister(false);
        setMessage(t.registered);
      } else {
        const account = await api<User>('auth/login', 'POST', data);
        if (account.preferredLocale && account.preferredLocale !== locale)
          window.location.assign('/' + account.preferredLocale + path);
        else await load(account);
      }
      form.reset();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setMessage(t.duplicate);
      else if (e instanceof ApiError && e.status === 401) setMessage(t.invalid);
      else setMessage(errorText(e, locale));
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      await api('auth/logout', 'POST', {});
      setUser(null);
      setWeddings(undefined);

      setMessage('');
      if (projectId || booking || panel) window.location.replace('/' + locale);
    } catch {
      setMessage(t.failed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="directory-header">
        <a className="brand" href={'/' + locale}>
          <span className="rings" aria-hidden />
          {t.brand}
        </a>
        <nav>
          <a href={'/' + locale + '/catalog'}>
            {locale === 'en' ? 'Wedding directory' : 'បញ្ជីសេវាមង្គលការ'}
          </a>
          {user?.role === 'CUSTOMER' && <a href={'/' + locale + '/bookings'}>{b.mine}</a>}
          {user?.role === 'ADMIN' && <a href={'/' + locale + '/admin/bookings'}>{b.queue}</a>}
          {user?.role === 'ADMIN' && (
            <a href={'/' + locale + '/admin/catalog'}>
              {locale === 'en' ? 'Manage catalog' : 'គ្រប់គ្រងបញ្ជីសេវា'}
            </a>
          )}
          {user && user.role !== 'CUSTOMER' && <a href={'/' + locale + '/reports'}>{g.reports}</a>}
          {user?.role === 'ADMIN' && (
            <>
              <a href={'/' + locale + '/admin/customers'}>{g.customers}</a>
              <a href={'/' + locale + '/admin/audit'}>{g.audit}</a>
            </>
          )}
          {user && <a href={'/' + locale + '/account'}>{g.account}</a>}
          {user && user.role !== 'MANAGER' && <Inbox locale={locale} admin={user.role === 'ADMIN'} />}
          <a href={'/km' + path} lang="km" aria-current={locale === 'km' ? 'page' : undefined}>
            ខ្មែរ
          </a>
          <a href={'/en' + path} lang="en" aria-current={locale === 'en' ? 'page' : undefined}>
            English
          </a>
          {user && (
            <button className="link" disabled={busy} onClick={logout}>
              {t.logout}
            </button>
          )}
        </nav>
      </header>
      {user && message && (
        <p className="workspace-error" role="alert">
          {message}
        </p>
      )}
      {user && panel === 'account' ? (
        <Profile locale={locale} user={user} update={setUser} />
      ) : user &&
        ((panel?.startsWith('admin/') && user.role !== 'ADMIN') ||
          (panel === 'reports' && user.role === 'CUSTOMER') ||
          ((booking || projectId) && user.role !== (booking?.admin ? 'ADMIN' : 'CUSTOMER'))) ? (
        <main className="planning">
          <p role="alert">{labels[locale].noAccess}</p>
          <a href={'/' + locale}>{b.home}</a>
        </main>
      ) : user && (panel === 'admin/customers' || panel === 'admin/audit') ? (
        <Directory locale={locale} audit={panel === 'admin/audit'} />
      ) : user && booking ? (
        <BookingDesk locale={locale} page={booking} />
      ) : user?.role === 'CUSTOMER' ? (
        projectId ? (
          section === 'guests' ? (
            <Guests id={projectId} locale={locale} />
          ) : section === 'checklist' ? (
            <Checklist id={projectId} locale={locale} />
          ) : budget ? (
            <WeddingBudget id={projectId} locale={locale} />
          ) : (
            <WeddingPlan id={projectId} locale={locale} />
          )
        ) : weddings ? (
          <Projects locale={locale} initial={weddings} email={user.displayName || user.email} />
        ) : (
          <main role="status">{busy ? t.loading : t.failed}</main>
        )
      ) : user ? (
        <Reports locale={locale} />
      ) : (
        <main>
          <section>
            <div className="flower" aria-hidden="true">
              ❦
            </div>
            <h1>{t.title}</h1>
            <p>{booking ? b.login : t.intro}</p>
          </section>
          <section className="card">
            <div className="tabs">
              {[false, true].map((mode) => (
                <button
                  key={String(mode)}
                  aria-pressed={register === mode}
                  onClick={() => {
                    setRegister(mode);
                    setMessage('');
                  }}
                >
                  {mode ? t.register : t.login}
                </button>
              ))}
            </div>
            <form onSubmit={submit}>
              <label>
                {t.email}
                <input autoComplete="email" name="email" type="email" maxLength={254} required />
              </label>
              <label>
                {t.password}
                <input
                  name="password"
                  type="password"
                  autoComplete={register ? 'new-password' : 'current-password'}
                  minLength={12}
                  maxLength={128}
                  required
                />
              </label>
              {register && <small>{t.hint}</small>}
              <button disabled={busy}>{register ? t.register : t.login}</button>
            </form>
            <div role="status">{message}</div>
            {!register && (
              <a className="gov-forgot" href={'/' + locale + '/recover'}>
                {g.forgot}
              </a>
            )}
          </section>
        </main>
      )}
    </>
  );
}
