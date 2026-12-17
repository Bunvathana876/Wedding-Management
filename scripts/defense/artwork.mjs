import sharp from 'sharp';

// Original vector covers for the synthetic catalog. The projector needs no external image host.
const bloom = (x, y, s, tint) => `<g transform="translate(${x} ${y}) scale(${s})">
  ${Array.from({ length: 8 }, (_, i) => `<ellipse cy="-30" rx="19" ry="34" fill="${tint}" transform="rotate(${45 * i})" stroke="#b26a57" stroke-width="1.2"/>`).join('')}
  <circle r="18" fill="#e8b464"/><circle r="10" fill="#96563e"/></g>`;
const garden = `<path d="M0 330Q200 270 500 350T960 320V540H0Z" fill="#7d9b7c"/>
  <path d="M310 540L440 364H520L654 540" fill="#e9cb9d"/>
  <path d="M320 423V258a160 160 0 0 1 320 0V423M340 423V258a140 140 0 0 1 280 0V423" fill="none" stroke="#fff7d8" stroke-width="13"/>
  ${[0, 1, 2, 3, 4, 5, 6].map((i) => bloom(480 + 150 * Math.cos(i * 0.52), 260 - 150 * Math.sin(i * 0.52), 0.52 + (i % 2) * 0.18, i % 2 ? '#f6b299' : '#f9e5c4')).join('')}`;
const camera = `<path d="M284 230Q155 158 125 285T322 397M676 230Q810 145 834 288T640 408" fill="none" stroke="#b77b4e" stroke-width="14"/>
  <path d="M264 205H359L387 144H556L594 205H696V408H264Z" fill="#23453e" stroke="#17362f" stroke-width="14" stroke-linejoin="round"/>
  <rect x="262" y="206" width="435" height="58" rx="7" fill="#f2c989"/>
  <rect x="296" y="180" width="49" height="24" rx="7" fill="#a97343"/><rect x="604" y="218" width="54" height="28" rx="4" fill="#203530"/>
  <circle cx="480" cy="305" r="116" fill="#e6b37a"/><circle cx="480" cy="305" r="99" fill="#f5dab4"/>
  <circle cx="480" cy="305" r="82" fill="#285449"/><circle cx="480" cy="305" r="55" fill="#102e2b"/>
  <circle cx="452" cy="278" r="20" fill="#eaf6da" opacity=".8"/><circle cx="505" cy="326" r="8" fill="#faf9de"/>`;
const bouquet = `<path d="M295 216L464 488L535 488L677 202Z" fill="#f4e3c2"/>
  <path d="M349 148L520 482M480 105L480 481M592 143L456 487" stroke="#456a4e" stroke-width="12"/>
  <path d="M402 362Q250 280 312 408Q350 440 485 368Q630 455 638 402Q658 295 539 363Z" fill="#bf644d"/>
  ${[
    [350, 203],
    [480, 120],
    [610, 203],
    [424, 228],
    [543, 236],
  ]
    .map(([x, y], i) => bloom(x, y, 1.35, ['#ffcbac', '#f9dfb1', '#df8968', '#ffe2c9', '#f3a590'][i]))
    .join('')}`;
const subjects = [
  ['Garden reception arch', 'ក្លោងទ្វារពិធីក្នុងសួន', '#d8e3d4', garden],
  ['Portrait camera', 'កាមេរ៉ាថតរូប', '#f3dfc2', camera],
  ['Wedding bouquet', 'បាច់ផ្កាអាពាហ៍ពិពាហ៍', '#c6d8c8', bouquet],
];
export async function localCovers(db) {
  for (const [index, [caption_en, caption_km, background, drawing]] of subjects.entries()) {
    const art = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540">
      <rect width="960" height="540" fill="${background}"/>
      <circle cx="480" cy="282" r="237" fill="#fff7df" opacity=".62"/>
      ${drawing}
      ${[0, 1]
        .map(
          (i) => `<g transform="translate(${960 * i} 0) scale(${1 - 2 * i} 1)">
        <path d="M-20 40Q90 48 175 175Q25 160-20 40M-20 540Q0 315 124 229Q130 424-20 540M35 540Q130 382 262 383Q198 504 35 540" fill="#396650"/>
        ${bloom(74, 458, 0.95, '#ffdfbe')}${bloom(132, 495, 0.7, '#e19b7c')}</g>`,
        )
        .join('')}
      </svg>`;
    const photo = await sharp(Buffer.from(art)).webp({ quality: 90 }).toBuffer();
    await db.shop_media.update({
      where: { id: '20000000-0000-4000-8000-00000000050' + index },
      data: { url: '', photo, caption_en, caption_km },
    });
  }
}
