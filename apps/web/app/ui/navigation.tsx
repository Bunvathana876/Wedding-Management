'use client';
import { useRef, useState, type ReactNode } from 'react';
import {
  CalendarCheck,
  ClipboardList,
  Contact,
  House,
  LogOut,
  Menu,
  NotebookTabs,
  ChartNoAxesCombined,
  Store,
  UserRound,
  X,
  Heart,
} from 'lucide-react';
import { Brand, Language } from './primitives';
import { copy } from '../copy';
import { office } from '../governance/labels';
import { bookingLabels } from '../booking/labels';
import { Inbox, InboxProvider } from '../coordination/inbox';
import type { User } from '../governance/account';
import type { Locale } from '../planning/model';

type NavProps = { locale: Locale; path: string };
export function PublicHeader({ locale, path }: NavProps) {
  const [open, setOpen] = useState(false);
  const en = locale === 'en',
    home = '/' + locale;
  const t = copy[locale];
  const catalog = path.startsWith('/catalog');
  const Icon = open ? X : Menu;
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  return (
    <header
      className="directory-header public-nav"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <Brand locale={locale} />
      <nav ref={menu} id="public-links" data-open={open} onClick={() => setOpen(false)}>
        <a href={home} aria-current={!path ? 'page' : undefined}>
          {en ? 'Home' : 'ទំព័រដើម'}
        </a>
        <a href={home + '/catalog?view=packages'} aria-current={catalog ? 'page' : undefined}>
          {en ? 'Wedding services' : 'សេវាមង្គលការ'}
        </a>
        {!catalog && <a href={home + '#how'}>{en ? 'How it works' : 'របៀបប្រើប្រាស់'}</a>}
        {catalog ? (
          <a className="mobile-start" href={home}>
            {en ? 'My workspace' : 'គម្រោងរបស់ខ្ញុំ'}
          </a>
        ) : (
          <>
            <a className="mobile-start" href="#signin">
              {t.login}
            </a>
            <a className="mobile-start" href="#register">
              {t.register}
            </a>
          </>
        )}
      </nav>
      <div className="utilities">
        <Language locale={locale} path={path} />
        {catalog ? (
          <a className="button" href={home}>
            {en ? 'My workspace' : 'គម្រោងរបស់ខ្ញុំ'}
          </a>
        ) : (
          <>
            <a className="signin" href={path ? '#signin' : home + '#signin'}>
              {t.login}
            </a>
            <a className="button" href="#register">
              {t.register}
            </a>
          </>
        )}
        <button
          ref={toggle}
          className="nav-toggle"
          aria-label={en ? 'Menu' : 'ម៉ឺនុយ'}
          aria-controls="public-links"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
            if (!open) requestAnimationFrame(() => menu.current?.querySelector('a')?.focus());
          }}
        >
          <Icon size={22} />
        </button>
      </div>
    </header>
  );
}

export function AppShell({
  locale,
  path,
  user,
  logout,
  busy,
  children,
}: NavProps & {
  user: User;
  logout: () => void;
  busy: boolean;
  children: ReactNode;
}) {
  const en = locale === 'en',
    home = '/' + locale,
    g = office[locale],
    b = bookingLabels[locale],
    t = copy[locale];
  const admin = user.role === 'ADMIN',
    customer = user.role === 'CUSTOMER';
  const workspace = {
    CUSTOMER: t.weddings,
    ADMIN: en ? 'Administrator' : 'អ្នកគ្រប់គ្រង',
    MANAGER: en ? 'Manager' : 'អ្នកមើលរបាយការណ៍',
  }[user.role];
  const route = path.split('?')[0];
  const links = customer
    ? [
        { to: '', title: t.weddings, Icon: Heart },
        { to: '/bookings', title: b.mine, Icon: CalendarCheck },
        { to: '/catalog?view=packages', title: b.book, Icon: Store },
      ]
    : [
        { to: '/reports', title: g.reports, Icon: ChartNoAxesCombined },
        ...(admin
          ? [
              { to: '/admin/bookings', title: b.queue, Icon: ClipboardList },
              { to: '/admin/catalog', title: en ? 'Manage catalog' : 'គ្រប់គ្រងបញ្ជីសេវា', Icon: Store },
              { to: '/admin/customers', title: g.customers, Icon: Contact },
              { to: '/admin/audit', title: g.audit, Icon: NotebookTabs },
            ]
          : []),
        { to: '/catalog', title: en ? 'Wedding directory' : 'បញ្ជីសេវាមង្គលការ', Icon: House },
      ];
  const shell = (
    <>
      <header className="directory-header app-bar">
        <Brand locale={locale} />
        <div className="utilities">
          <Language locale={locale} path={path} />
          {user.role !== 'MANAGER' && <Inbox locale={locale} admin={admin} />}
          <a
            href={home + '/account'}
            aria-label={g.account}
            title={g.account}
            aria-current={path === '/account' ? 'page' : undefined}
          >
            <UserRound size={19} />
            <span>{g.account}</span>
          </a>
          <button className="signout" aria-label={t.logout} title={t.logout} disabled={busy} onClick={logout}>
            <LogOut size={18} />
            <span>{t.logout}</span>
          </button>
        </div>
      </header>
      <div className={'workspace ' + (customer ? 'customer' : 'staff')}>
        <nav className="workspace-links" aria-label={workspace}>
          {links.map(({ to, title, Icon }) => {
            const active =
              route === to || (to === '' && route.startsWith('/weddings/')) || (to === '/reports' && !route);
            return (
              <a
                key={to}
                href={home + to}
                aria-current={active ? 'page' : undefined}
                aria-label={title}
                title={title}
              >
                <Icon size={19} />
                <span>{title}</span>
              </a>
            );
          })}
        </nav>
        <div className="work-area">{children}</div>
      </div>
    </>
  );
  return user.role === 'MANAGER' ? shell : <InboxProvider locale={locale}>{shell}</InboxProvider>;
}
