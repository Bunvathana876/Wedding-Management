import { Printer } from 'lucide-react';
import { useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { dateLabel, localDay, type Locale } from '../planning/model';

type Props = {
  locale: Locale;
  title: string;
  summary: string;
  headings: string[];
  rows: string[][];
};

export function PrintReport({ locale, title, summary, headings, rows }: Props) {
  const [printing, setPrinting] = useState(false);
  function print() {
    flushSync(() => setPrinting(true));
    window.addEventListener('afterprint', () => setPrinting(false), { once: true });
    window.print();
  }
  return (
    <>
      <button type="button" className="plain print-report" onClick={print}>
        <Printer size={16} /> {locale === 'en' ? 'Print / Save PDF' : 'បោះពុម្ព / រក្សាទុក PDF'}
      </button>
      {printing && createPortal(
        <article className="report-paper">
          <header>Wedding Management · {dateLabel(localDay(new Date().toISOString()), locale)}</header>
          <h1>{title}</h1>
          <p>{summary}</p>
          <table>
            <thead><tr>{headings.map((text) => <th scope="col" key={text}>{text}</th>)}</tr></thead>
            <tbody>{rows.map((row, i) => (
              <tr key={i}>{row.map((text, j) => <td key={j}>{text}</td>)}</tr>
            ))}</tbody>
          </table>
        </article>, document.body,
      )}
    </>
  );
}
