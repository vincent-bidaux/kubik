// ─────────────────────────────────────────────────────────────
// Onboarding tutorial — the 7 looping blueprint scenes (SVG markup).
//
// Drawn in the 880 × 330 coordinate system of the design (Main.dc.html);
// the stage SVG frames them with viewBox "55 -20 770 370" (centred, 20 px
// margin top and bottom). Animations are CSS keyframes from tutorial.css
// (.ta = animated; `--d` = cycle duration, read back by reduced motion).
// Captions come from i18n; prices follow the UI locale.
// ─────────────────────────────────────────────────────────────
import { t, locale } from '../../core/i18n';
import { isMac } from '../dom';

/** Stage frame: the design's 880 × 330 scene, centred in a 770 × 370 stage. */
export const STAGE_VIEWBOX = { x: 55, y: -20, w: 770, h: 370 };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const euro = (v: number) => esc(new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(v));

/** Animated group: keyframes `name`, cycle `d` seconds, optional delay and extra style. */
const A = (name: string, opts: { d?: number; delay?: number; style?: string; cls?: string } = {}) =>
  `class="ta${opts.cls ? ' ' + opts.cls : ''}" style="animation-name:tuto-${name};--d:${opts.d ?? 6}s${opts.delay ? `;animation-delay:${opts.delay}s` : ''}${opts.style ? ';' + opts.style : ''}"`;

function snapScene(): string {
  return `
  <line x1="180" y1="262" x2="700" y2="262" class="td"/>
  <g class="tl"><rect x="250" y="142" width="200" height="120"/><path d="M300 142V262M350 142V262M400 142V262M250 202H450"/></g>
  <g ${A('slideIn')}><g class="tl"><rect x="450" y="142" width="120" height="120" fill="rgba(10,132,255,.25)"/><path d="M510 142V262M450 202H570"/></g></g>
  <g ${A('flash')}><line x1="450" y1="120" x2="450" y2="284" stroke="#64d2ff" stroke-width="2.5"/><circle cx="450" cy="262" r="6" fill="#fff" stroke="#64d2ff" stroke-width="2.5"/></g>
  <text x="450" y="304" fill="rgba(255,255,255,.75)" font-size="13" text-anchor="middle" ${A('flash')}>${esc(t('tuto.sv.snapped'))}</text>`;
}

function libraryScene(): string {
  const tile = (x: number, y: number, delay: number, inner: string) =>
    `<g ${A('pop', { delay })}><rect x="${x}" y="${y}" width="86" height="86" rx="10" fill="rgba(255,255,255,.1)"/>${inner}</g>`;
  const line = (y: number, label: string, price: number) =>
    `<text x="520" y="${y}" fill="rgba(255,255,255,.75)" font-size="12">${esc(label)}</text><text x="710" y="${y}" fill="#fff" font-size="12" text-anchor="end">${euro(price)}</text>`;
  return `
  ${tile(170, 70, 0, '<rect x="196" y="96" width="34" height="34" class="tl"/>')}
  ${tile(268, 70, .25, '<path d="M287 96h48v34h-48zM311 96v34" class="tl"/>')}
  ${tile(366, 70, .5, '<path d="M392 92h34v42h-34zM392 113h34M405 102h8M405 124h8" class="tl"/>')}
  ${tile(170, 168, .75, '<path d="M195 232v-30h36v30M195 210h36M200 202v-18h26v18" class="tl"/>')}
  ${tile(268, 168, 1, '<path d="M286 200h50v20h-50zM290 220v12M332 220v12M288 200v-10h46v10" class="tl"/>')}
  ${tile(366, 168, 1.25, '<path d="M409 236v-40M409 200c-14-4-18-16-14-24 10 2 14 12 14 24 0-12 6-22 16-24 2 10-4 20-16 24" class="tl"/>')}
  <g ${A('pop', { delay: .6 })}><rect x="500" y="70" width="230" height="184" rx="12" fill="rgba(0,0,0,.28)" stroke="rgba(255,255,255,.18)"/>
    <text x="520" y="100" fill="#fff" font-size="13" font-weight="600">${esc(t('tuto.sv.list'))}</text>
    ${line(128, t('tuto.sv.line1'), 69.99)}
    ${line(150, t('tuto.sv.line2'), 25)}
    ${line(172, t('tuto.sv.line3'), 110)}
    <line x1="520" y1="190" x2="710" y2="190" stroke="rgba(255,255,255,.2)"/>
    <text x="520" y="228" fill="rgba(255,255,255,.75)" font-size="12">${esc(t('tuto.sv.total'))}</text><text x="710" y="230" fill="#fff" font-size="22" font-weight="700" text-anchor="end">${euro(204.99)}</text></g>`;
}

function roomScene(): string {
  return `
  <path d="M230 70H650V270H230Z" ${A('draw', { cls: 'tl', style: 'stroke-width:5;stroke-dasharray:1240' })}/>
  <g ${A('pop', { delay: 1.4 })}><rect x="380" y="64" width="90" height="12" fill="#1d4f91"/><path d="M380 64h90v12h-90zM425 64v12" stroke="#64d2ff" stroke-width="2" fill="none"/></g>
  <g ${A('pop', { delay: 1.7 })}><rect x="560" y="264" width="62" height="12" fill="#1d4f91"/><path d="M560 270h62M560 270a62 62 0 0 1 62 -62" stroke="#64d2ff" stroke-width="2" fill="none" stroke-dasharray="4 4"/></g>
  <g ${A('pop', { delay: 2.1 })}><rect x="250" y="90" width="150" height="40" class="tl" fill="rgba(10,132,255,.25)"/><path d="M287 90v40M325 90v40M362 90v40" class="tl"/></g>
  <g ${A('pop', { delay: 2.4 })}><rect x="420" y="170" width="160" height="80" rx="8" class="tl" fill="rgba(255,255,255,.08)"/><rect x="432" y="180" width="40" height="60" rx="6" class="tl"/></g>
  <g ${A('pop', { delay: 2.7 })}><circle cx="270" cy="235" r="18" class="tl"/><path d="M262 235h16M270 227v16" class="tl"/></g>`;
}

function rotateScene(): string {
  return `
  <circle cx="440" cy="168" r="120" fill="none" stroke="rgba(100,210,255,.9)" stroke-width="2"/>
  <path d="M440 58v42M440 236v42M330 168h42M508 168h42M362 90l25 25M493 221l25 25M518 90l-25 25M387 221l-25 25" stroke="rgba(255,255,255,.55)" stroke-width="2.5"/>
  <g ${A('spin', { d: 7, style: 'transform-origin:center' })}>
    <rect x="370" y="141" width="140" height="54" class="tl" fill="rgba(10,132,255,.3)"/><path d="M405 141v54M440 141v54M475 141v54" class="tl"/>
  </g>
  <g ${A('spin', { d: 7, style: 'transform-origin:440px 168px;transform-box:view-box' })}><circle cx="560" cy="168" r="10" fill="#0a84ff" stroke="#fff" stroke-width="2.5"/></g>
  <g ${A('flash45', { d: 7 })}><rect x="590" y="70" width="88" height="30" rx="15" fill="rgba(0,0,0,.35)"/><text x="634" y="90" fill="#fff" font-size="14" font-weight="600" text-anchor="middle">${esc(t('tuto.sv.step45'))}</text></g>
  <g transform="translate(600 112)"><rect width="26" height="30" rx="6" fill="rgba(0,0,0,.35)"/><path d="M8 14v-4a5 5 0 0 1 10 0v4M6 14h14v10H6z" stroke="#fff" stroke-width="1.6" fill="none"/></g>`;
}

function productivityScene(): string {
  const keys = isMac ? ['⌘C', '⌘V', '⌘G'] : ['Ctrl+C', 'Ctrl+V', 'Ctrl+G'];
  const w = isMac ? 44 : 62, gap = 8;
  const x0 = 594 - (keys.length * w + (keys.length - 1) * gap) / 2;
  const caps = keys.map((k, i) => {
    const x = x0 + i * (w + gap);
    return `<rect x="${x}" y="248" width="${w}" height="30" rx="7" fill="rgba(0,0,0,.35)" stroke="rgba(255,255,255,.25)"/><text x="${x + w / 2}" y="268" fill="#fff" font-size="${isMac ? 14 : 12.5}" text-anchor="middle">${esc(k)}</text>`;
  }).join('');
  return `
  <g class="tl"><rect x="230" y="150" width="60" height="60"/><rect x="300" y="110" width="60" height="100"/><rect x="370" y="170" width="60" height="40"/></g>
  <rect x="214" y="96" width="232" height="128" fill="rgba(10,132,255,.18)" stroke="#0a84ff" stroke-width="1.5" ${A('grow', { style: 'transform-origin:0 0' })}/>
  <g ${A('slideIn', { delay: .9 })}><g class="tl" style="stroke:#64d2ff"><rect x="490" y="150" width="60" height="60"/><rect x="560" y="110" width="60" height="100"/><rect x="630" y="170" width="60" height="40"/></g></g>
  <g ${A('pop', { delay: 1.6 })}>${caps}</g>
  <text x="330" y="250" fill="rgba(255,255,255,.75)" font-size="13" text-anchor="middle">${esc(t('tuto.sv.marquee'))}</text>`;
}

function viewsScene(): string {
  const { x, y, w, h } = STAGE_VIEWBOX;
  return `
  <rect x="${x}" y="${y}" width="${w}" height="${h}" ${A('theme', { d: 9, style: 'animation-timing-function:ease' })}/>
  <g ${A('ink', { d: 9, style: 'animation-timing-function:ease;fill:none;stroke-width:1.8;stroke-linejoin:round' })}>
    <path d="M360 120l80-40 80 40-80 40z"/><path d="M360 120v100l80 40v-100zM520 120v100l-80 40"/><path d="M400 140v100M480 140v100M360 170l80 40 80-40"/>
    <path d="M330 270h220" stroke-dasharray="3 4"/>
  </g>
  <g transform="translate(250 34)"><rect width="380" height="30" rx="8" fill="rgba(0,0,0,.3)"/>
    <rect y="3" height="24" width="120" rx="6" fill="rgba(255,255,255,.16)" ${A('viewPick', { d: 9, style: 'animation-timing-function:cubic-bezier(.32,.72,0,1)' })}/>
    <text x="64" y="20" fill="#fff" font-size="12.5" text-anchor="middle">${esc(t('view.iso'))}</text><text x="190" y="20" fill="#fff" font-size="12.5" text-anchor="middle">${esc(t('view.cavalier'))}</text><text x="316" y="20" fill="#fff" font-size="12.5" text-anchor="middle">${esc(t('proj.persp'))}</text></g>
  <text x="700" y="300" font-size="12.5" text-anchor="end" ${A('inkText', { d: 9, style: 'animation-timing-function:ease' })}>${esc(t('tuto.sv.themes'))}</text>`;
}

function walkScene(): string {
  return `
  <g ${A('bob', { d: 1.4, style: 'animation-timing-function:ease-in-out' })}>
    <g ${A('walk', { d: 6, style: 'transform-origin:center;animation-timing-function:linear' })}>
      <path d="M180 330L400 150M700 330L480 150M400 150H480M400 150V60M480 150V60" class="td"/>
      <path d="M250 270V160l70-42v95zM270 255v-80M290 245v-82" class="tl"/>
      <path d="M560 300v-70h70v70zM560 265h70M595 230v70" class="tl"/>
      <path d="M420 150v-50h40v50" class="tl" style="stroke:#64d2ff"/>
    </g>
  </g>
  <circle cx="440" cy="168" r="3" fill="#fff"/>
  <g transform="translate(330 270)"><rect width="34" height="30" rx="7" fill="rgba(0,0,0,.35)"/><text x="17" y="20" fill="#fff" font-size="14" text-anchor="middle">V</text><rect x="44" width="146" height="30" rx="7" fill="rgba(0,0,0,.35)"/><text x="117" y="20" fill="#fff" font-size="13" text-anchor="middle">${esc(t('tuto.sv.walkKeys'))}</text></g>`;
}

/** One builder per chapter, in order. */
export const SCENES: (() => string)[] = [snapScene, libraryScene, roomScene, rotateScene, productivityScene, viewsScene, walkScene];
