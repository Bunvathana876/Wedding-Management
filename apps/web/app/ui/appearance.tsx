'use client';
import { useEffect, useState } from 'react';
import type { Locale } from '../planning/model';

function applyAppearance(value: string) {
  document.documentElement.dataset.appearance = value;
  try { localStorage.setItem('wm-appearance', value); } catch { /* Current page only. */ }
}

export function Appearance() {
  useEffect(() => {
    try { document.documentElement.classList.toggle('presenting', sessionStorage.getItem('wm-present') === '1'); }
    catch { /* Storage is disabled. */ }
    try { document.documentElement.dataset.appearance = localStorage.getItem('wm-appearance') ?? 'system'; }
    catch { document.documentElement.dataset.appearance = 'system'; }
  }, []);
  return null;
}

export function AppearancePicker({ locale }: { locale: Locale }) {
  const [present, setPresent] = useState(false);
  const [mode, setMode] = useState('system');
  useEffect(() => { setPresent(document.documentElement.classList.contains('presenting')); setMode(document.documentElement.dataset.appearance || 'system'); }, []);
  const en = locale === 'en';
  return (
    <>
    <button type="button" className="plain" aria-pressed={present} onClick={() => {
      document.documentElement.classList.toggle('presenting', !present);
      setPresent(!present);
      try { sessionStorage.setItem('wm-present', present ? '0' : '1'); } catch { /* Current page only. */ }
    }}>
      {en ? 'Presentation privacy' : 'ឯកជនភាពពេលបង្ហាញ'} · {present ? (en ? 'On' : 'បើក') : (en ? 'Off' : 'បិទ')}
    </button>
    <label>
      {en ? 'Appearance on this device' : 'រូបរាងលើឧបករណ៍នេះ'}
      <select value={mode} onChange={(e) => { setMode(e.target.value); applyAppearance(e.target.value); }}>
        <option value="system">{en ? 'Use device setting' : 'តាមឧបករណ៍'}</option>
        <option value="dark">{en ? 'Dark' : 'ងងឹត'}</option>
        <option value="light">{en ? 'Light' : 'ភ្លឺ'}</option>
      </select>
    </label>
    </>
  );
}
