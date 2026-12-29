'use client';
import { useEffect, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import { copy } from './copy';
import { labels } from './planning/labels';
import { api, ApiError, errorText, type Locale, type Summary } from './planning/model';
import type { BookingPage } from './booking/desk';
import { bookingLabels } from './booking/labels';
import { AppShell, PublicHeader } from './ui/navigation';
import { Landing } from './landing';
import { Loading, Notice, Password } from './ui/primitives';
import type { Section } from './coordination/common';

import type { User } from './governance/account';
import { office } from './governance/labels';
const BookingDesk = dynamic(() => import('./booking/desk').then((module) => module.BookingDesk));
const Projects = dynamic(() => import('./planning/projects').then((module) => module.Projects));
const Guests = dynamic(() => import('./coordination/guests').then((module) => module.Guests));
const Checklist = dynamic(() => import('./coordination/checklist').then((module) => module.Checklist));
const WeddingBudget = dynamic(() => import('./budget/wedding-budget').then((module) => module.WeddingBudget));
const WeddingPlan = dynamic(() => import('./planning/wedding-plan').then((module) => module.WeddingPlan));
const Profile = dynamic(() => import('./governance/account').then((module) => module.Profile));
const Reports = dynamic(() => import('./governance/staff').then((module) => module.Reports));
const Directory = dynamic(() => import('./governance/staff').then((module) => module.Directory));
const CatalogAdmin = dynamic(() => import('./[locale]/admin/catalog/editor'));

export default function Workspace({
  locale,
  anonymous = false,
  projectId,
  booking,
  budget,
  section,
  panel,
}: {
  locale: Locale;
  anonymous?: boolean;
  projectId?: string;
  booking?: BookingPage;
  budget?: boolean;
  section?: Section;
  panel?: 'account' | 'reports' | 'admin/customers' | 'admin/audit' | 'admin/catalog';
}) {
  const t = copy[locale];
  const [user, setUser] = useState<User | null>(null);
  const [weddings, setWeddings] = useState<Summary[]>();
  const g = office[locale];
  const [busy, setBusy] = useState(!anonymous);
  const [ready, setReady] = useState(anonymous);
  const [register, setRegister] = useState(false);
  const [message, setMessage] = useState('');
  const b = bookingLabels[locale];
  const path = panel
    ? '/' + panel
    : booking
      ? booking.admin
        ? '/admin/bookings'
        : '/bookings' +
          (booking.packageId
            ? '?package=' + encodeURIComponent(booking.packageId)
            : booking.view && booking.view !== 'active'
              ? '?view=' + booking.view
              : '')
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
    if (anonymous) return;
    api<User>('auth/me')
      .then(load)
      .catch((e) => {
        if (!(e instanceof ApiError && e.status === 401)) setMessage(t.failed);
      })
      .finally(() => {
        setBusy(false);
        setReady(true);
      });
  }, [anonymous, projectId, t]);
  useEffect(() => {
    if (!ready || user) return;
    function follow() {
      const hash = window.location.hash;
      if (hash === '#how') document.getElementById('how')?.scrollIntoView();
      if (hash !== '#signin' && hash !== '#register') return;
      setRegister(hash === '#register');
      setMessage('');
      document.getElementById('access')?.scrollIntoView({ block: 'center' });
      document.querySelector<HTMLInputElement>('#access input[name=email]')?.focus({ preventScroll: true });
    }
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [ready, user]);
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
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        setMessage(t.registered);
      } else {
        const account = await api<User>('auth/login', 'POST', data);
        if (account.preferredLocale && account.preferredLocale !== locale)
          window.location.assign('/' + account.preferredLocale + path);
        else {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          await load(account);
          window.scrollTo(0, 0);
        }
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
  if (!ready)
    return (
      <main>
        <Loading locale={locale} />
      </main>
    );
  if (!user) {
    const form = (
      <section id="access" className="access">
        <div className="access-photo" aria-hidden="true" />
        <div className="card">
          {path ? (
            <h1>{booking ? b.login : t.title}</h1>
          ) : (
            <h2>
              {register
                ? locale === 'en'
                  ? 'Plan your wedding'
                  : 'រៀបចំមង្គលការរបស់អ្នក'
                : locale === 'en'
                  ? 'Welcome back'
                  : 'សូមស្វាគមន៍ជាថ្មី'}
            </h2>
          )}
          <p>
            {register
              ? locale === 'en'
                ? 'Create an account to start your private wedding plan.'
                : 'បង្កើតគណនីដើម្បីរៀបចំគម្រោងអាពាហ៍ពិពាហ៍ផ្ទាល់ខ្លួន។'
              : t.intro}
          </p>
          {panel === 'admin/catalog' && (
            <p role="alert">
              {locale === 'en' ? 'Sign in with an administrator account.' : 'សូមចូលដោយប្រើគណនីអ្នកគ្រប់គ្រង។'}
            </p>
          )}
          <div className="tabs">
            {[false, true].map((mode) => (
              <button
                type="button"
                id={mode ? 'register' : 'signin'}
                key={String(mode)}
                aria-pressed={mode === register}
                onClick={() => {
                  setRegister(mode);
                  setMessage('');
                  window.history.replaceState(null, '', mode ? '#register' : '#signin');
                }}
              >
                {mode ? t.register : t.login}
              </button>
            ))}
          </div>
          <form onSubmit={submit} method="post">
            <label>
              {t.email}
              <input autoComplete="email" name="email" type="email" maxLength={254} required />
            </label>
            <Password key={String(register)} locale={locale} label={t.password} fresh={register} />
            {register && <small>{t.hint}</small>}
            <button disabled={busy}>{register ? t.register : t.login}</button>
          </form>
          {message && <Notice error={message !== t.registered}>{message}</Notice>}
          {!register && (
            <a className="gov-forgot" href={'/' + locale + '/recover'}>
              {g.forgot}
            </a>
          )}
        </div>
      </section>
    );
    return (
      <>
        <PublicHeader locale={locale} path={path} />
        {path ? <main>{form}</main> : <Landing locale={locale}>{form}</Landing>}
      </>
    );
  }
  return (
    <AppShell locale={locale} path={path} user={user} busy={busy} logout={logout}>
      {message && <Notice error>{message}</Notice>}
      {panel === 'account' ? (
        <Profile locale={locale} user={user} update={setUser} />
      ) : (panel?.startsWith('admin/') && user.role !== 'ADMIN') ||
        (panel === 'reports' && user.role === 'CUSTOMER') ||
        ((booking || projectId) && user.role !== (booking?.admin ? 'ADMIN' : 'CUSTOMER')) ? (
        <main className="planning">
          <p role="alert">{labels[locale].noAccess}</p>
          <a href={'/' + locale}>{b.home}</a>
        </main>
      ) : panel === 'admin/catalog' ? (
        <CatalogAdmin locale={locale} />
      ) : panel === 'admin/customers' || panel === 'admin/audit' ? (
        <Directory locale={locale} audit={panel === 'admin/audit'} />
      ) : booking ? (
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
          <Projects locale={locale} initial={weddings} name={user.displayName || user.email.split('@')[0]} />
        ) : (
          <main role="status">{busy ? t.loading : t.failed}</main>
        )
      ) : (
        <Reports locale={locale} />
      )}
    </AppShell>
  );
}
