// All UI artwork, drawn in code: the title logo, city gig posters, monster emblems, mode icons.
import { tahoePoster } from './posters/tahoe.js';
import { mountRosePoster } from './posters/mountrose.js';

const DISPLAY = "Impact, Haettenschweiler, 'Franklin Gothic Demi Cond', 'Arial Narrow', 'Bahnschrift Condensed', sans-serif";

let uid = 0;

/** Jagged comic burst as an SVG path. */
export function burstPath(cx, cy, r1, r2, points, twist = 0) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + twist;
    const wob = i % 2 ? 1 : 1 + Math.sin(i * 2.7) * 0.09;
    const r = (i % 2 ? r2 : r1) * wob;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  }
  return `${d}Z`;
}

/** Three tapered claw slashes. */
function clawMarks(x, y, len, color, width = 16) {
  let out = '';
  for (let i = 0; i < 3; i++) {
    const ox = x + i * width * 2.1;
    const oy = y + i * width * 0.5;
    const l = len * (i === 1 ? 1.12 : 0.92);
    out += `<path d="M${ox + l * 0.55} ${oy} Q${ox + l * 0.34} ${oy + l * 0.46} ${ox} ${oy + l}
      Q${ox + l * 0.34 + width * 1.15} ${oy + l * 0.5} ${ox + l * 0.55} ${oy}Z" fill="${color}"/>`;
  }
  return out;
}

export function pawPath(x, y, s, fill, extra = '') {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}" ${extra}>
    <path d="M0 4C9 4 17 14 14 20C11 25 5 20 0 20S-11 25-14 20C-17 14-9 4 0 4Z"/>
    <ellipse cx="-17" cy="0" rx="5.6" ry="7.4" transform="rotate(-28 -17 0)"/>
    <ellipse cx="-6.5" cy="-9" rx="5.8" ry="8" transform="rotate(-9 -6.5 -9)"/>
    <ellipse cx="6.5" cy="-9" rx="5.8" ry="8" transform="rotate(9 6.5 -9)"/>
    <ellipse cx="17" cy="0" rx="5.6" ry="7.4" transform="rotate(28 17 0)"/></g>`;
}

export const pawIcon = (fill = 'currentColor') => `<svg viewBox="-26 -22 52 48" class="dp-paw">${pawPath(0, 0, 1, fill)}</svg>`;

export const padlock = () => `<svg viewBox="0 0 24 28" class="dp-padlock"><path d="M6 13V8.5a6 6 0 0 1 12 0V13" fill="none" stroke="currentColor" stroke-width="3.4"/><rect x="2" y="12" width="20" height="15" rx="3" fill="currentColor"/><circle cx="12" cy="18.6" r="2.4" fill="#12061f"/><rect x="10.9" y="19" width="2.2" height="4.4" fill="#12061f"/></svg>`;

// ---------------------------------------------------------------- title logo

function word(text, x, y, size, length, grad, depth, id) {
  const attrs = `x="${x}" y="${y}" font-size="${size}" textLength="${length}" lengthAdjust="spacingAndGlyphs" font-family="${DISPLAY}"`;
  let out = '';
  for (let i = 14; i >= 2; i -= 2) out += `<text ${attrs} transform="translate(${i * 0.8} ${i})" fill="${depth}" stroke="${depth}" stroke-width="20" stroke-linejoin="round">${text}</text>`;
  out += `<text ${attrs} fill="none" stroke="#0c0313" stroke-width="24" stroke-linejoin="round">${text}</text>`;
  out += `<text ${attrs} fill="none" stroke="#fbf1dc" stroke-width="11" stroke-linejoin="round">${text}</text>`;
  out += `<text ${attrs} fill="url(#${grad})" stroke="#12051f" stroke-width="2">${text}</text>`;
  out += `<text ${attrs} fill="url(#${id}dots)">${text}</text>`;
  return out;
}

const logoDefs = (id) => `<defs>
    <linearGradient id="${id}d" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
      <stop offset=".12" stop-color="#f6eaff"/><stop offset=".5" stop-color="#b47cff"/><stop offset=".52" stop-color="#8d46f5"/><stop offset=".9" stop-color="#4a12a8"/></linearGradient>
    <linearGradient id="${id}p" x1="0" y1="0" x2="0" y2="1">
      <stop offset=".12" stop-color="#fff6c9"/><stop offset=".5" stop-color="#ffb02e"/><stop offset=".52" stop-color="#ff7a1a"/><stop offset=".9" stop-color="#d02d06"/></linearGradient>
    <pattern id="${id}dots" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
      <circle cx="5.5" cy="5.5" r="2.4" fill="#1a0428" opacity=".22"/></pattern>
  </defs>`;

const DANZIG_AT = [92, 205, 196, 600];
const PUMPKIN_AT = [236, 378, 196, 690];

/** The logo in paint order. Each part can stand alone, so the title screen can throw them in one by one. */
const LOGO_PARTS = {
  burst: () => `<path d="${burstPath(520, 215, 470, 355, 19, 0.11)}" fill="#0c0313" opacity=".55" transform="translate(520 215) scale(1.02 .49) translate(-520 -215)"/>`,
  danzig: (id) => `<g transform="translate(0 4)">
      <!-- cat ears on the D -->
      <g stroke-linejoin="round">
        <path d="M102 84L92 -6Q134 14 156 62Z" fill="#9a55ff" stroke="#fbf1dc" stroke-width="22"/>
        <path d="M144 62Q170 18 214 0L204 74Z" fill="#9a55ff" stroke="#fbf1dc" stroke-width="22"/>
        <path d="M102 84L92 -6Q134 14 156 62ZM144 62Q170 18 214 0L204 74Z" fill="#9a55ff" stroke="#0c0313" stroke-width="10"/>
        <path d="M104 56L103 17L135 50ZM166 52L198 21L193 60Z" fill="#ffc4e4"/>
      </g>
      ${word('DANZIG', ...DANZIG_AT, `${id}d`, '#26084a', id)}</g>`,
  pumpkin: (id) => `<g transform="translate(0 4)">${word('PUMPKIN', ...PUMPKIN_AT, `${id}p`, '#5c1603', id)}</g>`,
  claws: () => `${clawMarks(730, 22, 182, '#0c0313', 22)}
    ${clawMarks(734, 26, 170, '#ff2d78', 17)}`,
  amp: () => `<g transform="rotate(-9 148 305)">
      <path d="${burstPath(148, 305, 98, 72, 13)}" fill="#0c0313" transform="translate(7 9)"/>
      <path d="${burstPath(148, 305, 98, 72, 13)}" fill="#ffd60a" stroke="#0c0313" stroke-width="8" stroke-linejoin="round"/>
      <text x="150" y="350" text-anchor="middle" font-family="${DISPLAY}" font-size="126" fill="#0c0313">&amp;</text>
    </g>`,
  ribbon: () => `<g transform="rotate(1.5 560 432)">
      <path d="M205 405L930 398L903 430L936 463L200 468L228 437Z" fill="#0c0313" transform="translate(7 8)"/>
      <path d="M205 405L930 398L903 430L936 463L200 468L228 437Z" fill="#fbf1dc" stroke="#0c0313" stroke-width="6" stroke-linejoin="round"/>
      <text x="568" y="452" text-anchor="middle" font-family="${DISPLAY}" font-size="47" textLength="610" lengthAdjust="spacingAndGlyphs" fill="#0c0313">BIGGEST LITTLE MONSTERS</text>
      ${pawPath(241, 438, 0.7, '#ff2d78')}
      ${pawPath(899, 434, 0.7, '#ff2d78')}
    </g>`,
};

const logoFrame = (cls, id, body) => `<svg class="${cls}" viewBox="0 0 1000 470" xmlns="http://www.w3.org/2000/svg">
  ${logoDefs(id)}<g transform="rotate(-3.5 500 235)">${body}</g></svg>`;

export function logoSVG(cls = '') {
  const id = `dpl${uid++}`;
  return logoFrame(`dp-logo ${cls}`, id, Object.values(LOGO_PARTS).map((part) => part(id)).join('\n'))
    .replace('<svg ', '<svg aria-label="Danzig &amp; Pumpkin: Biggest Little Monsters" ');
}

/** The same logo as a stack of layers (`dp-lg-danzig`, `dp-lg-amp`, ...) that CSS moves separately, plus a glint. */
export function logoLayers() {
  const parts = Object.entries(LOGO_PARTS).map(([name, part]) => {
    const id = `dpl${uid++}`;
    return logoFrame(`dp-lg dp-lg-${name}`, id, part(id));
  });
  const id = `dpl${uid++}`;
  const text = ([x, y, size, length], label) => `<text x="${x}" y="${y + 4}" font-size="${size}" textLength="${length}" lengthAdjust="spacingAndGlyphs" font-family="${DISPLAY}">${label}</text>`;
  const glint = `<svg class="dp-lg dp-lg-glint" viewBox="0 0 1000 470" xmlns="http://www.w3.org/2000/svg">
    <defs><clipPath id="${id}c">${text(DANZIG_AT, 'DANZIG')}${text(PUMPKIN_AT, 'PUMPKIN')}</clipPath></defs>
    <g transform="rotate(-3.5 500 235)" clip-path="url(#${id}c)"><path class="dp-glint-bar" d="M-190 -40H-120L-250 480H-320ZM-90 -40H-68L-198 480H-220Z" fill="#fff" opacity=".85"/></g></svg>`;
  return `<div class="dp-logo-stack" role="img" aria-label="Danzig &amp; Pumpkin: Biggest Little Monsters">${parts.join('')}${glint}</div>`;
}

/** Three big claw slashes for knock-outs; each stroke is its own path so they can rip in one after another. */
export function clawSlash(color = '#ff1744') {
  const cut = (x, y, l, w) => `M${x + l * 0.42} ${y}Q${x + l * 0.3} ${y + l * 0.5} ${x} ${y + l}Q${x + l * 0.3 + w} ${y + l * 0.52} ${x + l * 0.42} ${y}Z`;
  const cuts = [[60, -40, 800, 96], [390, -90, 900, 124], [760, -40, 800, 96]];
  return `<svg class="dp-claws" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice">${cuts
    .map(([x, y, l, w], i) => `<g style="--i:${i}"><path d="${cut(x, y, l, w)}" fill="#0d0714" stroke="#0d0714" stroke-width="26" stroke-linejoin="round"/><path d="${cut(x, y, l, w)}" fill="${color}"/></g>`)
    .join('')}</svg>`;
}

// ---------------------------------------------------------------- city gig posters (viewBox 330 x 470)

function windows(x, y, w, h, colors, seed) {
  let out = '';
  let n = seed;
  for (let j = y + 6; j < y + h - 6; j += 11) {
    for (let i = x + 5; i < x + w - 6; i += 10) {
      n = (n * 73 + 41) % 997;
      if (n % 5 < 3) out += `<rect x="${i}" y="${j}" width="5" height="6" fill="${colors[n % colors.length]}" opacity="${0.55 + (n % 45) / 100}"/>`;
    }
  }
  return out;
}

function renoPoster() {
  const id = `dpr${uid++}`;
  let stars = '';
  for (let i = 0; i < 46; i++) stars += `<circle cx="${(i * 97) % 330}" cy="${(i * 53) % 170}" r="${i % 7 === 0 ? 1.7 : 0.8}" fill="#fff" opacity="${0.4 + (i % 5) * 0.12}"/>`;
  let bulbs = '';
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const x = 22 + t * 286;
    const y = (1 - t) * (1 - t) * 318 + 2 * (1 - t) * t * 214 + t * t * 318;
    bulbs += `<circle cx="${x.toFixed(1)}" cy="${(y - 1).toFixed(1)}" r="3.1" fill="${i % 2 ? '#fff6b0' : '#ffd60a'}"/>`;
  }
  return `<svg viewBox="0 0 330 470" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d0626"/><stop offset=".45" stop-color="#32106b"/><stop offset=".72" stop-color="#a3218c"/><stop offset=".86" stop-color="#ff5aa8"/></linearGradient>
    <radialGradient id="${id}e"><stop offset="0" stop-color="#fff3a8"/><stop offset=".35" stop-color="#ffb000"/><stop offset="1" stop-color="#ff6a00" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="330" height="470" fill="url(#${id}s)"/>
  ${stars}
  <!-- the looming cat -->
  <path d="M70 240C58 190 66 140 92 112L86 36L138 82Q165 74 192 82L246 34L238 112C266 142 274 190 262 240Z" fill="#0a0410" stroke="#a86bff" stroke-width="4" stroke-linejoin="round"/>
  <path d="M100 98L98 58L124 86ZM232 96L234 56L208 85Z" fill="#43204f"/>
  <circle cx="130" cy="150" r="30" fill="url(#${id}e)" opacity=".75"/><circle cx="204" cy="150" r="30" fill="url(#${id}e)" opacity=".75"/>
  <path d="M108 143Q130 134 154 152Q130 170 108 143ZM226 143Q204 134 180 152Q204 170 226 143Z" fill="#ffc22b"/>
  <ellipse cx="132" cy="153" rx="3.6" ry="10" fill="#120500"/><ellipse cx="202" cy="153" rx="3.6" ry="10" fill="#120500"/>
  <path d="M104 143Q130 130 158 151M230 143Q204 130 176 151" stroke="#0a0410" stroke-width="7" fill="none"/>
  <path d="M157 180L177 180L167 190Z" fill="#8a4a66"/>
  <path d="M150 192L70 184M150 200L76 212M184 192L264 184M184 200L258 212" stroke="#e8dcff" stroke-width="1.6" opacity=".8"/>
  <!-- Sierra -->
  <path d="M0 270L46 208L76 244L116 196L170 262L214 206L252 246L292 200L330 240V330H0Z" fill="#2a1152"/>
  <path d="M46 208L62 228L50 224L40 232L30 230ZM116 196L136 219L122 215L112 226L98 218ZM214 206L232 226L218 222L208 232L196 228ZM292 200L310 219L296 217L286 226L276 222Z" fill="#d9ccff"/>
  <!-- casinos -->
  <rect x="4" y="256" width="52" height="124" fill="#140a30"/>${windows(4, 256, 52, 124, ['#ffd60a', '#ff5aa8', '#5ee7ff'], 7)}
  <rect x="58" y="292" width="42" height="90" fill="#1d0c3d"/>${windows(58, 292, 42, 90, ['#ffd60a', '#ffffff'], 31)}
  <rect x="236" y="282" width="40" height="98" fill="#1d0c3d"/>${windows(236, 282, 40, 98, ['#5ee7ff', '#ffd60a'], 87)}
  <rect x="276" y="244" width="52" height="136" fill="#140a30"/>${windows(276, 244, 52, 136, ['#ff5aa8', '#ffd60a', '#ffffff'], 53)}
  <rect x="104" y="318" width="128" height="62" fill="#120828"/>${windows(104, 318, 128, 62, ['#ff9e3d', '#ff5aa8'], 19)}
  <!-- the Arch -->
  <rect x="18" y="312" width="14" height="78" fill="#e8e0ff"/><rect x="298" y="312" width="14" height="78" fill="#e8e0ff"/>
  <path d="M22 318Q165 214 308 318L308 344Q165 258 22 344Z" fill="#12082c" stroke="#5ee7ff" stroke-width="4"/>
  ${bulbs}
  <path d="M165 210l7 17 18 1-14 12 5 18-16-10-16 10 5-18-14-12 18-1z" fill="#ffd60a" stroke="#7a2c00" stroke-width="2.5"/>
  <rect x="98" y="262" width="134" height="50" rx="7" fill="#1b0b3c" stroke="#ff3fb4" stroke-width="4"/>
  <text x="165" y="303" text-anchor="middle" font-family="${DISPLAY}" font-size="46" textLength="112" lengthAdjust="spacingAndGlyphs" fill="#fff" stroke="#ff3fb4" stroke-width="3" paint-order="stroke">RENO</text>
  <rect x="62" y="318" width="206" height="17" fill="#0d0626" stroke="#ffd60a" stroke-width="1.5"/>
  <text x="165" y="330.500" text-anchor="middle" font-family="${DISPLAY}" font-size="11.5" textLength="194" lengthAdjust="spacingAndGlyphs" fill="#ffe680">THE BIGGEST LITTLE CITY IN THE WORLD</text>
  <!-- Truckee -->
  <rect y="380" width="330" height="90" fill="#0b1650"/>
  <path d="M0 380H330" stroke="#5ee7ff" stroke-width="3"/>
  <g stroke-width="3" opacity=".75" fill="none">
    <path d="M14 394h52M96 402h34M250 392h56M186 410h44" stroke="#ff5aa8"/><path d="M40 416h40M142 394h40M262 412h38M120 424h30" stroke="#ffd60a"/><path d="M8 432h30M214 428h52M84 440h60" stroke="#5ee7ff"/></g>
  </svg>`;
}

function sfPoster() {
  const id = `dps${uid++}`;
  let stripes = '';
  for (let i = 0; i < 6; i++) stripes += `<rect x="40" y="${168 + i * 17}" width="250" height="${2 + i * 1.4}" fill="url(#${id}s)"/>`;
  let cables = '';
  for (let x = 14; x < 330; x += 13) {
    const yc = x < 82 ? 232 + ((82 - x) / 82) * 90 : x < 248 ? 232 + 96 * (1 - Math.pow((x - 165) / 83, 2)) : 232 + ((x - 248) / 82) * 90;
    cables += `<path d="M${x} ${yc.toFixed(0)}V330" stroke="#8f1d14" stroke-width="1.6"/>`;
  }
  let houses = '';
  const paint = ['#ffd7e8', '#bde8ff', '#fff0b3', '#cdf2c4', '#e4ccff', '#ffcdb0'];
  for (let i = 0; i < 7; i++) {
    const x = i * 48 - 3;
    const top = 396 + ((i * 7) % 13);
    houses += `<path d="M${x} ${top + 20}L${x + 24} ${top}L${x + 48} ${top + 20}V470H${x}Z" fill="${paint[i % 6]}" stroke="#2a0b2e" stroke-width="3"/>
      <rect x="${x + 9}" y="${top + 26}" width="12" height="16" fill="#3a1840"/><rect x="${x + 27}" y="${top + 26}" width="12" height="16" fill="#3a1840"/>
      <rect x="${x + 17}" y="${top + 52}" width="14" height="22" fill="#b5335a"/><circle cx="${x + 24}" cy="${top + 13}" r="4" fill="#3a1840"/>`;
  }
  // advertising on posts, robotaxis and a delivery drone: the city runs itself now (all of it reads in the middle 40%)
  const type = 'font-family="Arial Black,Arial,sans-serif" font-weight="900" text-anchor="middle"';
  const board = (x, y, w, h, fill, ink, lines, size, tilt = 0) => `<g transform="translate(${x} ${y}) rotate(${tilt})">
    <path d="M${-w * 0.28} ${h / 2}V${h / 2 + 60}M${w * 0.28} ${h / 2}V${h / 2 + 60}" stroke="#1b0a2a" stroke-width="5"/>
    <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="#1b0a2a" stroke-width="5"/>
    ${lines.map((l, i) => `<text y="${(i - (lines.length - 1) / 2) * size * 1.04 + size * 0.36}" font-size="${size}" fill="${ink}" ${type}>${l}</text>`).join('')}</g>`;
  const taxi = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="#1b0a2a" stroke-width="3.5" stroke-linejoin="round">
    <path d="M-44 16V-2Q-44-9-34-10L-24-28H18L32-10Q46-9 46 2V16Z" fill="#fdfdff"/><path d="M-26-10L-19-23H-4V-10ZM2-10V-23H15L24-10Z" fill="#241436"/>
    <path d="M-44 3H46" stroke="#19d3c5" stroke-width="6"/><rect x="-11" y="-42" width="16" height="13" rx="3" fill="#ff3d6e"/><path d="M-13-36H7" stroke="#fff" stroke-width="3"/>
    <circle cx="-25" cy="17" r="10" fill="#241436"/><circle cx="27" cy="17" r="10" fill="#241436"/><circle cx="-25" cy="17" r="3" fill="#fff"/><circle cx="27" cy="17" r="3" fill="#fff"/><circle cx="43" cy="1" r="4" fill="#ffe14a" stroke="none"/></g>`;
  const drone = `<g transform="translate(276 172) rotate(-7) scale(.92)" stroke="#1b0a2a" stroke-width="3.5" stroke-linejoin="round">
    <path d="M-32-6H32M-32-6V-14M32-6V-14" fill="none" stroke-width="5"/><path d="M-50-15H-14M14-15H50" stroke="#fff" stroke-width="4"/>
    <rect x="-17" y="-14" width="34" height="19" rx="8" fill="#39d0ff"/><circle cy="-4" r="5" fill="#ff3d6e"/><path d="M-10 6L-12 14M10 6L12 14" fill="none"/>
    <rect x="-15" y="14" width="30" height="22" fill="#d99a55"/><path d="M0 14V36" stroke="#fff3d6" stroke-width="5"/></g>`;
  return `<svg viewBox="0 0 330 470" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}s" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="360">
      <stop offset="0" stop-color="#3b1660"/><stop offset=".38" stop-color="#c2356b"/><stop offset=".66" stop-color="#ff7438"/><stop offset=".92" stop-color="#ffc45c"/></linearGradient>
  </defs>
  <rect width="330" height="470" fill="url(#${id}s)"/>
  <circle cx="165" cy="178" r="112" fill="#ffd96a"/>
  ${stripes}
  <!-- the looming puppy -->
  <g stroke="#2a0b2e" stroke-width="4.5" stroke-linejoin="round">
    <path d="M98 92C66 74 38 98 42 136C44 160 54 178 66 184C72 152 86 126 112 116Z" fill="#8d97ab"/>
    <path d="M232 92C264 74 292 98 288 136C286 160 276 178 264 184C258 152 244 126 218 116Z" fill="#6f7a90"/>
    <path d="M165 66C112 66 88 108 88 158C88 190 96 214 112 232L218 232C234 214 242 190 242 158C242 108 218 66 165 66Z" fill="#fdf6ee"/>
  </g>
  <path d="M184 72C222 80 240 112 238 154C236 182 220 192 204 184C186 176 182 154 184 132C186 112 176 86 184 72Z" fill="#7d879d"/>
  <ellipse cx="132" cy="142" rx="11" ry="12" fill="#1d1015"/><ellipse cx="200" cy="142" rx="11" ry="12" fill="#1d1015"/>
  <circle cx="136" cy="137" r="3.8" fill="#fff"/><circle cx="204" cy="137" r="3.8" fill="#fff"/>
  <ellipse cx="166" cy="190" rx="46" ry="34" fill="#ffd9d9"/>
  <path d="M146 172Q166 162 186 172Q184 190 166 193Q148 190 146 172Z" fill="#3a2430"/>
  <path d="M166 193V204M143 205Q154 216 166 204Q178 216 189 205" stroke="#3a2430" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  <path d="M154 213Q166 238 178 213Q166 209 154 213Z" fill="#ff6f8d" stroke="#3a2430" stroke-width="2.5"/>
  <!-- fog -->
  <g fill="#fff4ec" opacity=".72"><path d="M-10 262Q30 240 70 258Q112 240 140 264Q120 278 60 274Q20 282-10 276Z"/><path d="M196 252Q230 236 262 254Q300 242 340 260V276Q280 282 240 272Q210 274 196 252Z"/></g>
  <!-- Pyramid and Coit Tower -->
  <path d="M286 186L306 372H264Z" fill="#3a1548"/><path d="M286 186L289 372H306Z" fill="#54215f"/>
  <path d="M0 372Q42 318 92 372Z" fill="#2f1140"/><path d="M36 346V294H50V346Z" fill="#f6e3cf"/><path d="M33 294H53L50 284H36Z" fill="#f6e3cf"/>
  <!-- Golden Gate -->
  ${cables}
  <path d="M-6 324Q38 282 82 232Q165 424 248 232Q292 282 336 324" fill="none" stroke="#c9301c" stroke-width="5"/>
  <g fill="#e0462a" stroke="#5a0f0a" stroke-width="2.5">
    <path d="M70 372L74 224H80L82 372ZM84 372L86 224H92L96 372Z"/><path d="M236 372L240 224H246L248 372ZM250 372L252 224H258L262 372Z"/></g>
  <g stroke="#e0462a" stroke-width="7"><path d="M76 244h16M76 274h16M76 306h16M242 244h16M242 274h16M242 306h16"/></g>
  <rect y="325" width="330" height="13" fill="#e0462a" stroke="#5a0f0a" stroke-width="2"/>
  <!-- the Bay -->
  <rect y="370" width="330" height="100" fill="#3d1d63"/>
  <path d="M10 382h60M110 390h40M186 380h50M250 392h46M60 398h30" stroke="#ffc45c" stroke-width="3" opacity=".8"/>
  ${houses}
  <!-- the city that runs itself -->
  ${drone}
  ${board(62, 256, 100, 54, '#19d3c5', '#1b0a2a', ['NOW HIRING:', 'NOBODY'], 13.5, -4)}
  ${board(268, 262, 104, 56, '#ffe14a', '#1b0a2a', ['AN AI FOR', 'YOUR AI'], 16, 4)}
  ${board(165, 276, 92, 38, '#ff3d8b', '#fff', ['I NAP FOR YOU'], 10.5)}
  ${taxi(104, 307, 0.72)}${taxi(226, 307, 0.72)}
  </svg>`;
}

function northPolePoster() {
  const id = `dpn${uid++}`;
  let flakes = '';
  for (let i = 0; i < 90; i++) flakes += `<circle cx="${(i * 89 + 13) % 330}" cy="${(i * 137) % 470}" r="${i % 9 === 0 ? 3.4 : i % 3 === 0 ? 2.1 : 1.2}" fill="#fff" opacity="${0.45 + (i % 5) * 0.12}"/>`;
  const tree = [];
  for (let i = 0; i < 5; i++) {
    const y = 262 + i * 30, w = 22 + i * 15;
    tree.unshift(`<path d="M165 ${y - 26}L${165 + w} ${y + 24}Q165 ${y + 38} ${165 - w} ${y + 24}Z" fill="${i % 2 ? '#1f7a48' : '#17633a'}" stroke="#06231c" stroke-width="3" stroke-linejoin="round"/>
      <path d="M${165 - w * 0.78} ${y + 18}Q165 ${y + 6} ${165 + w * 0.78} ${y + 18}" stroke="#ffd24a" stroke-width="3" fill="none"/>`);
  }
  let bulbs = '';
  for (let i = 0; i < 26; i++) {
    const t = (i * 0.618) % 1, y = 258 + (i / 26) * 148, w = 6 + ((y - 246) / 150) * 66;
    bulbs += `<circle cx="${(165 + (t * 2 - 1) * w).toFixed(0)}" cy="${y.toFixed(0)}" r="4" fill="${['#ff3040', '#ffd24a', '#5ee7ff', '#ff7ac8'][i % 4]}"/>`;
  }
  const cane = (flip) => `<g transform="${flip ? 'translate(330 0) scale(-1 1)' : ''}">
    <path d="M44 420V286Q44 252 74 252Q104 252 104 284" fill="none" stroke="#06122c" stroke-width="28" stroke-linecap="round"/>
    <path d="M44 420V286Q44 252 74 252Q104 252 104 284" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round"/>
    <path d="M44 420V286Q44 252 74 252Q104 252 104 284" fill="none" stroke="#e01a30" stroke-width="20" stroke-dasharray="14 14"/></g>`;
  return `<svg viewBox="0 0 330 470" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#040a24"/><stop offset=".5" stop-color="#0e3560"/><stop offset=".85" stop-color="#3f86a8"/></linearGradient>
    <linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a4dff" stop-opacity="0"/><stop offset=".5" stop-color="#36ffb0" stop-opacity=".55"/><stop offset="1" stop-color="#36ff9a" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="330" height="470" fill="url(#${id}s)"/>
  <path d="M-10 60Q60 0 130 50T270 30T350 60V190Q280 130 210 170T80 160T-10 200Z" fill="url(#${id}a)"/>
  <!-- the looming snow white golden, in a borrowed hat -->
  <g stroke="#0a1a3c" stroke-width="4.5" stroke-linejoin="round">
    <path d="M92 116C62 122 52 158 58 194C62 214 74 226 88 224C96 200 98 164 112 140Z" fill="#dfe6f4"/>
    <path d="M238 116C268 122 278 158 272 194C268 214 256 226 242 224C234 200 232 164 218 140Z" fill="#d3dcee"/>
    <path d="M165 82C112 82 90 118 92 164C94 206 116 250 165 250C214 250 236 206 238 164C240 118 218 82 165 82Z" fill="#fbfdff"/>
    <path d="M96 108Q110 40 178 20Q236 24 262 92Q238 66 220 74Q236 92 234 108Q165 78 96 108Z" fill="#e01a30"/>
    <path d="M88 118Q84 98 102 98Q165 72 228 98Q246 98 242 118Q240 126 228 122Q165 98 102 122Q90 126 88 118Z" fill="#fff"/>
    <circle cx="264" cy="100" r="14" fill="#fff"/>
  </g>
  <ellipse cx="131" cy="160" rx="11" ry="12.500" fill="#14131c"/><ellipse cx="199" cy="160" rx="11" ry="12.500" fill="#14131c"/>
  <circle cx="135" cy="155" r="4" fill="#fff"/><circle cx="203" cy="155" r="4" fill="#fff"/>
  <path d="M140 190Q165 178 190 190Q188 212 165 216Q142 212 140 190Z" fill="#1c1a24"/>
  <ellipse cx="156" cy="192" rx="7" ry="3.500" fill="#6a6880"/>
  <path d="M165 214V226M138 226Q151 240 165 226Q179 240 192 226" stroke="#1c1a24" stroke-width="3.500" fill="none" stroke-linecap="round"/>
  <!-- hills -->
  <path d="M0 330Q60 286 120 322T250 312T330 326V470H0Z" fill="#a9c6ea"/>
  ${tree.join('')}${bulbs}
   <path d="M165 234l6 12 14 2-10 9 3 14-13-7-13 7 3-14-10-9 14-2z" fill="#ffd24a" stroke="#7a3c00" stroke-width="3"/>
  <path d="M-4 420Q80 392 165 408T334 404V474H-4Z" fill="#e8f2ff"/>
  ${cane(false)}${cane(true)}
  <rect x="74" y="366" width="182" height="50" rx="7" fill="#5a2c16" stroke="#2a1008" stroke-width="4"/>
  <path d="M72 370Q84 356 104 366Q126 354 150 365Q176 353 200 365Q228 354 258 370Z" fill="#fff"/>
  <text x="165" y="406" text-anchor="middle" font-family="${DISPLAY}" font-size="34" textLength="158" lengthAdjust="spacingAndGlyphs" fill="#fff" stroke="#e01a30" stroke-width="3" paint-order="stroke">NORTH POLE</text>
  <g stroke="#0a1a3c" stroke-width="3"><rect x="98" y="430" width="32" height="28" fill="#e01a30"/><rect x="204" y="434" width="28" height="24" fill="#2a9a50"/><rect x="150" y="438" width="30" height="24" fill="#5a86ff"/></g>
  <path d="M114 430V458M98 443H130M218 434V458M204 446H232M165 438V462M150 450H180" stroke="#ffd24a" stroke-width="4.500"/>
  ${flakes}
  </svg>`;
}

const POSTERS = {
  reno: renoPoster, sanfrancisco: sfPoster, northpole: northPolePoster,
  tahoe: () => tahoePoster(`dpt${uid++}`, DISPLAY), mountrose: () => mountRosePoster(`dpm${uid++}`, DISPLAY),
};
export const cityPoster = (id) => (POSTERS[id] || renoPoster)();

// ---------------------------------------------------------------- villain emblems (used until a 3D render exists)

const svgUrl = (body) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400">${body}</svg>`)}`;

const EMBLEMS = {
  tessie: () => svgUrl(`<g stroke="#052a2b" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M30 200C24 148 40 106 74 82L60 56L90 68L84 36L112 60L120 30L132 62C160 66 188 88 194 112C196 124 184 130 170 128L126 124C112 138 110 166 122 200Z" fill="#2fd0c0"/>
    <path d="M122 200C110 166 112 138 126 124L150 126C132 142 128 168 144 200Z" fill="#c9fbef"/>
    <path d="M44 120L18 108L40 100L22 80L52 86Z" fill="#127f79"/>
    <path d="M116 124L170 128C184 130 190 140 178 148C158 156 128 150 116 138Z" fill="#159a92"/></g>
    <path d="M126 128l8 11 6-10 9 12 7-11 9 9 6-9" fill="#fff" stroke="#052a2b" stroke-width="2.5"/>
    <path d="M112 86Q132 72 150 90Q132 104 112 86Z" fill="#ffe14a" stroke="#052a2b" stroke-width="4"/>
    <ellipse cx="133" cy="89" rx="3.5" ry="8.5" fill="#052a2b"/><path d="M106 74L154 84" stroke="#052a2b" stroke-width="7" stroke-linecap="round"/>
    <circle cx="180" cy="108" r="4" fill="#052a2b"/>
    <path d="M0 184Q18 168 36 184T72 184T108 184T144 184T180 184T216 184V200H0Z" fill="#1e90ff" stroke="#052a2b" stroke-width="4"/>`),
  // half crab, half machine: his right side (left in the picture) is the one that needs charging
  clawdius: () => svgUrl(`<g stroke="#1c0508" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M148 140L178 160L190 186M140 156L158 176L162 196" fill="none" stroke="#c92a20" stroke-width="11"/>
    <path d="M52 140L22 160L10 186M60 156L42 176L38 196" fill="none" stroke="#1c0508" stroke-width="13"/>
    <path d="M52 140L22 160L10 186M60 156L42 176L38 196" fill="none" stroke="#8b97aa" stroke-width="7"/>
    <path d="M142 120L166 100" fill="none" stroke="#c92a20" stroke-width="15"/>
    <path d="M60 124L34 100" fill="none" stroke="#1c0508" stroke-width="19"/><path d="M60 124L34 100" fill="none" stroke="#dbe4ee" stroke-width="9"/>
    <path d="M164 106C192 108 202 74 190 46C182 30 168 28 164 40L174 62L154 54L144 32C126 50 130 92 164 106Z" fill="#ff4b3e"/>
    <path d="M36 108L10 96L2 66L12 36L34 28L38 42L26 62L46 54L54 30L68 48L66 84Z" fill="#7d8aa0"/>
    <path d="M12 36L34 28L38 42L26 62ZM46 54L54 30L68 48L60 62Z" fill="#dbe4ee"/>
    <path d="M118 96V74" fill="none" stroke="#ff4b3e" stroke-width="10"/><path d="M82 96V74" fill="none" stroke="#8b97aa" stroke-width="10"/>
    <path d="M100 92C134 92 162 104 162 138C162 168 134 184 100 184Z" fill="#ff4b3e"/>
    <path d="M104 92L94 108L104 124L93 142L103 162L98 184C66 184 38 168 38 138C38 104 66 92 104 92Z" fill="#59657a"/>
    <path d="M52 116L92 112M46 146L68 142" fill="none" stroke-width="3.5"/>
    <circle cx="82" cy="68" r="18" fill="#2a3140"/><circle cx="118" cy="70" r="14" fill="#fff"/>
    <path d="M76 52L74 28L88 40L100 20L112 40L126 28L124 54Z" fill="#ffd60a"/>
    <path d="M62 56L50 24" fill="none" stroke-width="4"/></g>
    <circle cx="50" cy="22" r="6" fill="#ff2a3c"/><circle cx="82" cy="70" r="11" fill="#28f0ff"/><circle cx="82" cy="70" r="5" fill="#fff"/>
    <circle cx="115" cy="73" r="5.5" fill="#1c0201"/><path d="M134 56L106 66" stroke="#1c0508" stroke-width="7" stroke-linecap="round"/>
    <circle cx="38" cy="82" r="8" fill="#ffb020" stroke="#1c0508" stroke-width="4"/>
    <path d="M72 148Q100 132 128 148Q122 170 100 170T72 148Z" fill="#2a0508"/><path d="M80 145l7 10 7-11 6 10 7-10 7 11 6-9" fill="#fff"/>
    <circle cx="66" cy="130" r="11" fill="#28f0ff" stroke="#1c0508" stroke-width="4"/><circle cx="66" cy="130" r="4.5" fill="#fff"/>
    <g fill="#dbe4ee"><circle cx="52" cy="158" r="3"/><circle cx="78" cy="176" r="3"/><circle cx="88" cy="102" r="3"/></g>
    <g fill="#ffb3a6" opacity=".75"><circle cx="142" cy="122" r="6"/><circle cx="128" cy="112" r="4"/></g>`),
  yeti: () => svgUrl(`<g stroke="#0d2a47" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M56 62C24 58 6 36 14 8C30 26 46 30 74 36ZM144 62C176 58 194 36 186 8C170 26 154 30 126 36Z" fill="#c9a66b"/>
    <path d="M100 24L116 36L134 30L142 48L164 50L160 70L184 82L170 100L190 124L168 130L180 160L156 160L160 190L130 180L118 198L100 186L82 198L70 180L40 190L44 160L20 160L32 130L10 124L30 100L16 82L40 70L36 50L58 48L66 30L84 36Z" fill="#f4fbff"/>
    <path d="M100 62C124 52 150 68 148 100C158 120 150 160 126 170C110 178 90 178 74 170C50 160 42 120 52 100C50 68 76 52 100 62Z" fill="#8fc4ee"/></g>
    <path d="M62 92L94 108M138 92L106 108" stroke="#0d2a47" stroke-width="10" stroke-linecap="round"/>
    <path d="M68 104Q80 100 92 112Q76 120 68 104ZM132 104Q120 100 108 112Q124 120 132 104Z" fill="#eaffff" stroke="#0d2a47" stroke-width="3"/>
    <circle cx="80" cy="111" r="3.5" fill="#0d2a47"/><circle cx="120" cy="111" r="3.5" fill="#0d2a47"/>
    <path d="M90 118L110 118L100 130Z" fill="#2b5f8f"/>
    <path d="M70 140Q100 126 130 140Q126 168 100 168T70 140Z" fill="#122a45" stroke="#0d2a47" stroke-width="4"/>
    <path d="M78 137L84 156L92 135ZM122 137L116 156L108 135ZM86 166L92 152L98 167ZM114 166L108 152L102 167Z" fill="#fff"/>`),
  sucktron: () => svgUrl(`<g stroke="#170308" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M100 42V14" fill="none"/><circle cx="100" cy="13" r="9" fill="#ff3355"/>
    <path d="M30 112C4 110 4 150 22 164M170 112C196 110 196 150 178 164" fill="none" stroke="#3c3f52" stroke-width="16"/>
    <path d="M8 158L36 156L42 186L4 188ZM192 158L164 156L158 186L196 188Z" fill="#9aa0b8"/>
    <path d="M28 126C28 72 60 40 100 40S172 72 172 126Z" fill="#c7cbdc"/>
    <path d="M44 92C62 72 138 72 156 92L150 118C126 108 74 108 50 118Z" fill="#14060c"/>
    <rect x="18" y="122" width="164" height="40" rx="18" fill="#ff3355"/>
    <path d="M42 160H158L170 192H30Z" fill="#3c3f52"/></g>
    <path d="M58 90L90 102L60 108ZM142 90L110 102L140 108Z" fill="#ff2040"/><circle cx="72" cy="102" r="4" fill="#ffe3e8"/><circle cx="128" cy="102" r="4" fill="#ffe3e8"/>
    <path d="M36 178l10 14 10-14 11 14 11-14 11 14 11-14 11 14 11-14 11 14 11-14 10 14 10-12" fill="#fff" stroke="#170308" stroke-width="2"/>
    <g fill="#ffd60a" stroke="#170308" stroke-width="2.5"><circle cx="44" cy="142" r="7"/><circle cx="68" cy="142" r="7"/><circle cx="156" cy="142" r="7"/></g>
    <path d="M58 58Q76 48 92 50" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/>`),
};

export const emblem = (id) => (EMBLEMS[id] || EMBLEMS.sucktron)();

// ---------------------------------------------------------------- menu icons (viewBox 48)

const ICONS = {
  story: '<path d="M4 9c8-4 15-3 20 2 5-5 12-6 20-2v30c-8-3-15-2-20 2-5-4-12-5-20-2z"/><path d="M24 11v30" stroke="#0d0714" stroke-width="3"/>',
  versus: '<path d="M5 6l12 3 24 26-6 6L9 17zM43 6l-12 3L7 35l6 6 26-24z"/><path d="M5 40l5-9 8 8-9 5zM43 40l-5-9-8 8 9 5z"/>',
  ffa: `<path d="${burstPath(24, 24, 23, 11, 8, 0.2)}"/><circle cx="24" cy="24" r="6" fill="#0d0714"/>`,
  rampage: '<path d="M6 44V14l9 4 3-10 8 9 3 27zM30 44l2-22 12 5v17z"/><path d="M11 24h5v5h-5zM20 24h5v5h-5zM11 34h5v5h-5zM20 34h5v5h-5zM35 31h5v5h-5z" fill="#0d0714"/><path d="M31 4l-2 9 6-3-1 8 9-10-7 2 1-6z"/>',
  howto: '<circle cx="24" cy="24" r="22"/><path d="M17 18c0-10 15-10 15-1 0 7-8 6-8 13" fill="none" stroke="#0d0714" stroke-width="5"/><circle cx="24" cy="37" r="3.4" fill="#0d0714"/>',
  options: `<path d="${burstPath(24, 24, 23, 17, 9)}"/><circle cx="24" cy="24" r="7.5" fill="#0d0714"/>`,
};

export const modeIcon = (id) => `<svg viewBox="0 0 48 48" class="dp-icon" fill="currentColor">${ICONS[id] || ''}</svg>`;
