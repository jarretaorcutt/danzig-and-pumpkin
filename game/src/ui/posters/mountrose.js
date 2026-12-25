// Gig poster for the city menu: viewBox 330 x 470, painted as SVG. `id` is unique, for gradient names.
// The Yeti looks over his own summit while a cabin full of tourists passes his chin. Face, cabin and name all stay inside the
// middle strip (x 99 to 231), which is all that shows of a poster that is not picked.
const INK = '#0c2140';

function pine(x, y, s, dark) {
  let out = '';
  for (let i = 0; i < 3; i++) {
    const w = (9 + i * 6) * s, top = y - (58 - i * 15) * s, base = top + 24 * s;
    out = `<path d="M${x} ${top.toFixed(1)}L${(x + w).toFixed(1)} ${base.toFixed(1)}Q${x} ${(base + 6 * s).toFixed(1)} ${(x - w).toFixed(1)} ${base.toFixed(1)}Z" fill="${dark ? '#12463f' : '#1b6450'}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M${x} ${top.toFixed(1)}L${(x + w * 0.55).toFixed(1)} ${(top + 13 * s).toFixed(1)}L${(x + w * 0.1).toFixed(1)} ${(top + 10 * s).toFixed(1)}L${(x - w * 0.5).toFixed(1)} ${(top + 14 * s).toFixed(1)}Z" fill="#fff"/>` + out;
  }
  return `<path d="M${x - 2.5 * s} ${y - 8 * s}h${5 * s}v${10 * s}h${-5 * s}z" fill="#4a2c18"/>${out}`;
}

export function mountRosePoster(id, DISPLAY) {
  let rays = '', flakes = '', trees = '';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, b = a + Math.PI / 18, X = (t) => (165 + Math.cos(t) * 460).toFixed(0), Y = (t) => (150 + Math.sin(t) * 460).toFixed(0);
    rays += `M165 150L${X(a)} ${Y(a)}L${X(b)} ${Y(b)}Z`;
  }
  for (let i = 0; i < 46; i++) flakes += `<circle cx="${(i * 89 + 21) % 330}" cy="${(i * 131 + 9) % 400}" r="${i % 8 === 0 ? 3 : i % 3 === 0 ? 1.9 : 1.1}"/>`;
  for (const [x, y, s, d] of [[14, 398, 0.9, 1], [318, 392, 0.95, 1], [44, 414, 1.05, 0], [290, 412, 1.1, 0], [72, 420, 0.75, 1], [258, 420, 0.75, 1]]) trees += pine(x, y, s, d);
  const line = (t, y, size, len, fill = '#fff') => `<text x="165" y="${y}" text-anchor="middle" font-family="${DISPLAY}" font-size="${size}" textLength="${len}" lengthAdjust="spacingAndGlyphs" fill="${fill}" stroke="${INK}" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${t}</text>`;
  return `<svg viewBox="0 0 330 470" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b3f9c"/><stop offset=".4" stop-color="#2f93e6"/><stop offset=".72" stop-color="#b8ecff"/></linearGradient>
    <linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfe4fb"/></linearGradient>
  </defs>
  <rect width="330" height="470" fill="url(#${id}s)"/>
  <path d="${rays}" fill="#fff" opacity=".13"/>
  <!-- the far range and the lake -->
  <path d="M-4 268L34 214L60 240L88 206L128 262L204 262L240 200L274 238L304 208L336 256V330H-4Z" fill="#5f8fd0"/>
  <path d="M34 214L48 236L38 232L28 238L22 231ZM88 206L104 229L92 224L80 232L74 224ZM240 200L256 220L244 217L232 226L226 219ZM304 208L320 232L308 226L296 232L290 222Z" fill="#fff"/>
  <!-- the looming Yeti -->
  <path d="M165 168C120 168 84 176 58 196L40 192L36 214L14 222L22 244L2 262L18 280L4 306L26 316L26 430H304L304 316L326 306L312 280L328 262L308 244L316 222L294 214L290 192L272 196C246 176 210 168 165 168Z" fill="#dcecfb" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M62 226l-8 22 12-7M44 262l-4 22 12-9M268 226l8 22-12-7M286 262l4 22-12-9M96 252l-4 18 11-8M234 252l4 18-11-8" fill="none" stroke="#8fb4e4" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
  <g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M104 96C62 96 34 66 44 22C64 48 88 52 122 62ZM226 96C268 96 296 66 286 22C266 48 242 52 208 62Z" fill="#c9a66b"/>
    <path d="M62 52L84 42M70 72L92 58M268 52L246 42M260 72L238 58" fill="none" stroke-width="3.500"/>
    <path d="M165 30L186 48L208 38L219 62L248 64L244 92L274 106L256 130L284 160L254 170L270 210L236 214L222 240L205 226L190 254L165 238L140 254L125 226L108 240L94 214L60 210L76 170L46 160L74 130L56 106L86 92L82 64L111 62L122 38L144 48Z" fill="#f4fbff"/>
    <path d="M165 78C196 64 230 86 227 126C240 152 230 204 200 216C180 226 150 226 130 216C100 204 90 152 103 126C100 86 134 64 165 78Z" fill="#8fc4ee"/>
  </g>
  <path d="M116 116L157 136M214 116L173 136" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
  <path d="M123 131Q138 126 154 141Q133 152 123 131ZM207 131Q192 126 176 141Q197 152 207 131Z" fill="#ffe14a" stroke="${INK}" stroke-width="3.500"/>
  <circle cx="139" cy="139" r="4.500" fill="${INK}"/><circle cx="191" cy="139" r="4.500" fill="${INK}"/>
  <path d="M152 149H178L165 164Z" fill="#2b5f8f"/>
  <path d="M124 176Q165 158 206 176Q201 214 165 214T124 176Z" fill="#122a45" stroke="${INK}" stroke-width="4.500"/>
  <path d="M134 172L142 197L153 169ZM196 172L188 197L177 169ZM146 212L154 194L162 214ZM184 212L176 194L168 214Z" fill="#fff"/>
  <!-- his mountain, and his paws on it -->
  <path d="M-6 420L70 318L98 334L150 246L165 232L181 248L236 336L262 316L336 420V474H-6Z" fill="url(#${id}m)" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M165 232L181 248L236 336L262 316L336 420H232L206 372L214 340L190 312L196 284Z" fill="#8fb4e4"/>
  <path d="M150 246L140 292L152 284L148 318L124 356L118 330L98 334ZM70 318L74 352L58 372L52 344Z" fill="#6f86a8"/>
  <g stroke="${INK}" stroke-width="5" stroke-linejoin="round" fill="#f4fbff">
    <path d="M52 330C44 300 58 278 82 278C106 276 118 296 112 322L102 312L96 330L86 316L78 336L68 318L60 338Z"/>
    <path d="M278 330C286 300 272 278 248 278C224 276 212 296 218 322L228 312L234 330L244 316L252 336L262 318L270 338Z"/>
  </g>
  <path d="M62 336l-3 12 9-9M80 334l0 12 7-11M97 328l3 11 4-12M268 336l3 12-9-9M250 334l0 12-7-11M233 328l-3 11-4-12" fill="#2b5f8f" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
  <!-- the gondola -->
  <path d="M-6 296Q150 262 336 214" stroke="${INK}" stroke-width="5" fill="none"/><path d="M-6 294Q150 260 336 212" stroke="#dfe9f5" stroke-width="1.500" fill="none"/>
  <g stroke="${INK}" stroke-linejoin="round"><path d="M165 255V280" stroke-width="6"/><rect x="154" y="250" width="22" height="9" rx="4" fill="#ffd60a" stroke-width="3"/>
    <path d="M136 280H194L203 298V326Q203 336 192 336H138Q127 336 127 326V298Z" fill="#e5342b" stroke-width="4.500"/>
    <path d="M141 286H189L196 300V314H134V300Z" fill="#ffe9a8" stroke-width="3"/><path d="M165 286V314" stroke-width="3"/></g>
  <g fill="${INK}"><circle cx="146" cy="304" r="4.500"/><path d="M139 314q7-10 14 0z"/><circle cx="182" cy="303" r="4.500"/><path d="M175 314q7-11 14 0z"/></g>
  <path d="M133 325H197" stroke="#fff" stroke-width="4"/>
  ${trees}
  <g fill="#fff" opacity=".9">${flakes}</g>
  <!-- the name -->
  ${line('MOUNT', 390, 50, 122)}
  ${line('ROSE', 442, 60, 122, '#ffe14a')}
  <rect x="-6" y="450" width="342" height="26" fill="#b3231c" stroke="${INK}" stroke-width="3"/>
  <text x="165" y="464.500" text-anchor="middle" font-family="${DISPLAY}" font-size="12" textLength="122" lengthAdjust="spacingAndGlyphs" fill="#fff">SKI WITH THE YETI</text>
  </svg>`;
}
