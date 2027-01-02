'use client';
import { useEffect, useState } from 'react';

const key = 'wm-shortlist';
export function Shortlist({ locale, selected }: { locale: string; selected: string[] }) {
  const en = locale === 'en';
  const [saved, setSaved] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    try {
      const value = localStorage.getItem(key);
      if (value && /^[\da-f-]{36}(,[\da-f-]{36}){0,2}$/i.test(value)) setSaved(value);
    } catch { setError(true); }
  }, []);
  function store(value: string) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
      setSaved(value);
    } catch { setError(true); }
  }
  if (error) return <p role="alert">{en ? 'Browser storage unavailable' : 'មិនអាចរក្សាទុកលើឧបករណ៍នេះបានទេ'}</p>;
  return (
    <div className="shortlist">
      {!!selected.length && saved !== selected.join(',') && (
        <button className="plain" onClick={() => store(selected.join(','))}>
          {en ? 'Save shortlist on this device' : 'រក្សាទុកបញ្ជីលើឧបករណ៍នេះ'}
        </button>
      )}
      {saved && <>
        <a href={'/' + locale + '/catalog?view=packages&compare=' + saved + '#compare'}>
          {en ? 'Open saved shortlist' : 'បើកបញ្ជីបានរក្សាទុក'}
        </a>
        <button className="plain" onClick={() => store('')}>{en ? 'Forget shortlist' : 'លុបបញ្ជី'}</button>
      </>}
    </div>
  );
}
