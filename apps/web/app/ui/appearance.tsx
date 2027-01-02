'use client';
import { useEffect, useState } from 'react';
import type { Locale } from '../planning/model';

function applyAppearance(value: string) {
  document.documentElement.dataset.appearance = value;
  try { localStorage.setItem('wm-appearance', value); } catch { /* Current page only. */ }
}

export function Appearance() {
  useEffect(() => {
    try { document.documentElement.dataset.appearance = localStorage.getItem('wm-appearance') ?? 'system'; }
    catch { document.documentElement.dataset.appearance = 'system'; }
  }, []);
  return null;
}

export function AppearancePicker({ locale }: { locale: Locale }) {
  const [mode, setMode] = useState('system');
  useEffect(() => { setMode(document.documentElement.dataset.appearance || 'system'); }, []);
  const en = locale === 'en';
  return (
    <label>
      {en ? 'Appearance on this device' : 'រូបរាងលើឧបករណ៍នេះ'}
      <select value={mode} onChange={(e) => { setMode(e.target.value); applyAppearance(e.target.value); }}>
        <option value="system">{en ? 'Use device setting' : 'តាមឧបករណ៍'}</option>
        <option value="dark">{en ? 'Dark' : 'ងងឹត'}</option>
        <option value="light">{en ? 'Light' : 'ភ្លឺ'}</option>
      </select>
    </label>
  );
}
