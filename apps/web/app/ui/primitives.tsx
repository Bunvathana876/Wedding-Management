'use client';
import { ArrowLeft, Eye, EyeOff, Globe2, Sparkle } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import type { Locale } from '../planning/model';
import { copy } from '../copy';

export function Brand({ locale }: { locale: Locale }) {
  return (
    <a className="brand" href={'/' + locale}>
      <span className="rings" aria-hidden>
        <Sparkle size={14} fill="currentColor" />
      </span>
      {copy[locale].brand}
    </a>
  );
}

export function Language({ locale, path }: { locale: Locale; path: string }) {
  const other = locale === 'en' ? 'km' : 'en';
  return (
    <a
      className="language"
      lang={other}
      href={'/' + other + path}
      onClick={(event) => {
        if (path.startsWith('/rsvp') || path.startsWith('/recover')) return;
        const hash = window.location.hash;
        event.currentTarget.hash = ['#signin', '#register', '#how'].includes(hash) ? hash : '';
      }}
    >
      <Globe2 size={18} aria-hidden />
      {other === 'km' ? 'ខ្មែរ' : 'English'}
    </a>
  );
}

export function Password({
  locale,
  label,
  name = 'password',
  fresh = false,
}: {
  locale: Locale;
  label: string;
  name?: string;
  fresh?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const id = useId();
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="secret-field">
      <label htmlFor={id}>{label}</label>
      <div>
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          name={name}
          autoComplete={fresh ? 'new-password' : 'current-password'}
          required
          minLength={12}
          maxLength={128}
        />
        <label className="reveal">
          <input
            type="checkbox"
            checked={shown}
            onChange={(e) => setShown(e.target.checked)}
            aria-label={(locale === 'en' ? 'Show ' : 'បង្ហាញ') + label}
          />
          <Icon size={19} aria-hidden />
        </label>
      </div>
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="plan-back" href={href}>
      <ArrowLeft size={17} aria-hidden />
      {children}
    </a>
  );
}

export function Loading({ locale }: { locale: Locale }) {
  return (
    <div className="skeleton" role="status">
      <span>{copy[locale].loading}</span>
      <i />
      <i />
      <i />
    </div>
  );
}

export function Notice({
  children,
  error = false,
  className = '',
}: {
  children: ReactNode;
  error?: boolean;
  className?: string;
}) {
  return (
    <p role={error ? 'alert' : 'status'} className={'notice ' + className}>
      {children}
    </p>
  );
}

export function Meter({ value, total }: { value: number; total: number }) {
  const percent = total > 0 ? Math.min(100, (value * 100) / total) : value > 0 ? 100 : 0;
  return (
    <div aria-hidden className="budget-meter">
      <span style={{ width: percent + '%' }} />
    </div>
  );
}

export function Skip({ locale }: { locale: Locale }) {
  return (
    <a
      className="skip"
      href="#main"
      onClick={(event) => {
        event.preventDefault();
        const main = document.querySelector('main');
        if (main) {
          main.tabIndex = -1;
          main.focus();
          main.scrollIntoView();
        }
      }}
    >
      {locale === 'en' ? 'Skip to content' : 'រំលងទៅមាតិកា'}
    </a>
  );
}
