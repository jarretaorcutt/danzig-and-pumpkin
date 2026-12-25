// Lake Tahoe gig poster: Tessie comes up out of the lake between the casinos and the snowy Sierra.
// viewBox 330 x 470; everything that matters sits between y = 141 and y = 329, because the city cards
// may show only that strip. `id` is unique, for gradient names.
export function tahoePoster(id, DISPLAY) {
  const ink = '#052a3a', n1 = (v) => Math.round(v * 10) / 10;
  const text = (str, x, y, size, fill, stroke, sw, extra = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-family="${DISPLAY}" font-size="${size}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" paint-order="stroke" ${extra}>${str}</text>`;
  // sunburst behind the head
  let rays = '';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, b = a + Math.PI / 18, R = 420;
    rays += `M165 168L${n1(165 + Math.cos(a) * R)} ${n1(168 + Math.sin(a) * R)}L${n1(165 + Math.cos(b) * R)} ${n1(168 + Math.sin(b) * R)}Z`;
  }
  const pine = (x, y, s, fill) => `<path d="M${x} ${y - 46 * s}l${9 * s} ${17 * s}h${-4 * s}l${9 * s} ${15 * s}h${-5 * s}l${9 * s} ${16 * s}h${-36 * s}l${9 * s} ${-16 * s}h${-5 * s}l${9 * s} ${-15 * s}h${-4 * s}Z" fill="${fill}"/>`;
  const windows = (x, y, cols, rows, dx, dy, fill) => {
    let d = '';
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if ((i * 7 + j * 5 + x) % 6) d += `M${x + i * dx} ${y + j * dy}h${dx * 0.5}v${dy * 0.5}h${-dx * 0.5}Z`;
    return `<path d="${d}" fill="${fill}"/>`;
  };
  const letters = (str, x, y, size, step, fill) => [...str].map((c, i) => `<text x="${x}" y="${y + i * step}" text-anchor="middle" font-family="${DISPLAY}" font-size="${size}" fill="${fill}">${c}</text>`).join('');
  const neck = 'M150 330C120 292 196 262 190 214C186 188 176 178 168 166';
  let fins = '';
  for (const [x, y, r, s] of [[181, 292, 62, 1.1], [197, 266, 74, 1.25], [207, 238, 86, 1.25], [207, 208, 100, 1.15], [198, 182, 118, 1]]) fins += `<path transform="translate(${x} ${y}) rotate(${r - 90}) scale(${s})" d="M-3 -10L17 -2L-3 9Z"/>`;
  const hump = (x, w, h) => `<path d="M${x - w} 344C${x - w} ${344 - h * 1.35} ${x + w} ${344 - h * 1.35} ${x + w} 344Z" fill="url(#${id}b)" stroke="${ink}" stroke-width="4"/><path d="M${x - w * 0.55} ${344 - h * 0.66}Q${x} ${344 - h * 1.08} ${x + w * 0.5} ${344 - h * 0.72}" fill="none" stroke="#7cf0dc" stroke-width="4" stroke-linecap="round" opacity=".8"/><path d="M${x - 7} ${344 - h + 1}L${x + 2} ${344 - h - 17}L${x + 9} ${344 - h + 1}Z" fill="#136a7a" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>`;
  let waves = '';
  for (let j = 0; j < 9; j++) for (let i = 0; i < 6; i++) waves += `M${n1(-20 + i * 66 + (j % 2) * 33)} ${352 + j * 13}q8 -7 16 0t16 0`;
  return `<svg viewBox="0 0 330 470" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a2a74"/><stop offset=".45" stop-color="#1c7fd0"/><stop offset="1" stop-color="#ffd9a0"/></linearGradient>
    <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d5cb0"/><stop offset=".45" stop-color="#17a6d8"/><stop offset="1" stop-color="#4fe6d6"/></linearGradient>
    <linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#49e6d0"/><stop offset=".55" stop-color="#22b0a6"/><stop offset="1" stop-color="#0f6f7c"/></linearGradient>
    <linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5674a8"/><stop offset="1" stop-color="#23406e"/></linearGradient>
    <radialGradient id="${id}g"><stop offset="0" stop-color="#fff6d0"/><stop offset=".45" stop-color="#ffd86a" stop-opacity=".75"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="330" height="470" fill="url(#${id}s)"/>
  <path d="${rays}" fill="#fff2c0" opacity=".16"/>
  <circle cx="165" cy="168" r="122" fill="url(#${id}g)"/>
  <path d="M-10 262L-10 172L22 138L44 160L78 108L104 146L126 128L158 176L186 132L212 150L246 100L280 152L304 126L340 166L340 262Z" fill="url(#${id}m)" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M22 138L4 158L14 156L20 166L30 154L40 164L44 160ZM78 108L56 143L68 137L74 152L84 138L92 150L104 146ZM126 128L112 141L122 142L128 152L138 142ZM186 132L172 154L182 150L190 160L198 148L212 150ZM246 100L222 140L236 132L244 150L256 134L266 148L280 152ZM304 126L290 141L300 140L308 150L322 146Z" fill="#fff" stroke="#c8dcf4" stroke-width="1"/>
  <path d="M-10 262V214Q30 190 74 208T170 214T262 206T340 212V262Z" fill="#1c5a4c"/>
  ${pine(116, 262, 0.8, '#0f4a3c')}${pine(134, 266, 0.62, '#17604a')}${pine(228, 264, 0.76, '#0f4a3c')}${pine(214, 268, 0.56, '#17604a')}
  <g stroke="${ink}" stroke-width="3" stroke-linejoin="round">
    <path d="M10 280V126H22V112H78V126H90V280Z" fill="#f2c25a"/>
    <path d="M250 280V146H262L266 130L278 142H300L312 130L316 146H326V280Z" fill="#a878e0"/>
  </g>
  ${windows(40, 152, 5, 12, 9.4, 9.6, '#7a2a18')}${windows(258, 176, 7, 10, 9.4, 9.6, '#ffe89a')}
  <g stroke="${ink}" stroke-width="2.5"><rect x="17" y="136" width="18" height="112" rx="3" fill="#2a0f3a"/><rect x="24" y="116" width="52" height="16" rx="3" fill="#2a0f3a"/><rect x="256" y="152" width="64" height="18" rx="3" fill="#2a0f3a"/></g>
  ${letters('CASINO', 26, 153, 17, 17.6, '#ffd84a')}
  ${text('GOLDEN PADDLE', 50, 127.4, 8.2, '#ffd84a', '#2a0f3a', 0)}${text('LITTERBOX', 288, 165.4, 13, '#ff7ad0', '#2a0f3a', 0)}
  <rect x="-10" y="270" width="350" height="210" fill="url(#${id}w)"/>
  <path d="M-10 270H340" stroke="#bff4ff" stroke-width="3"/>
  <path d="M0 283H70M96 279H130M214 281H262M280 288H330M8 296H44" stroke="#8fe8ff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>
  <g fill="#136a7a" stroke="${ink}" stroke-width="3" stroke-linejoin="round">${fins}</g>
  <path d="${neck}" fill="none" stroke="${ink}" stroke-width="50" stroke-linecap="round"/>
  <path d="${neck}" fill="none" stroke="url(#${id}b)" stroke-width="42" stroke-linecap="round"/>
  <path d="M138 324C112 290 184 262 179 216C176 194 166 186 160 176" fill="none" stroke="#e8f2c0" stroke-width="15" stroke-linecap="round"/>
  <path d="M133 306l14 -8M137 291l15 -4M148 278l14 1M160 264l12 5M168 248l13 6M171 231l14 4M170 214l15 1" stroke="#a8c890" stroke-width="2.5" stroke-linecap="round"/>
  <g stroke="${ink}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M196 146L222 128L212 152Z" fill="#136a7a"/>
    <path d="M178 134L190 106L196 138Z" fill="#136a7a"/>
    <path d="M72 180C78 156 110 152 130 142C150 128 184 128 200 146C214 164 204 194 180 200C150 206 92 206 78 196C72 192 70 186 72 180Z" fill="url(#${id}b)"/>
    <path d="M78 184C104 192 140 190 172 178C168 196 150 204 124 204C104 205 80 204 78 184Z" fill="#5a1238"/>
  </g>
  <path d="M86 187l5 9 5 -8ZM103 189l5 9 5 -9ZM121 188l5 9 5 -10ZM139 185l5 8 4 -10Z" fill="#fff" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M112 202Q134 194 154 198Q136 206 112 202Z" fill="#ff7a9a"/>
  <ellipse cx="86" cy="171" rx="4" ry="2.6" fill="${ink}"/>
  <g stroke="${ink}" stroke-width="3.5"><ellipse cx="146" cy="150" rx="15" ry="16" fill="#ffe14a"/><ellipse cx="180" cy="152" rx="11" ry="13" fill="#ffe14a"/></g>
  <ellipse cx="141" cy="152" rx="5" ry="10" fill="${ink}"/><ellipse cx="176" cy="154" rx="4" ry="8" fill="${ink}"/>
  <circle cx="139" cy="146" r="2.6" fill="#fff"/><circle cx="175" cy="149" r="2" fill="#fff"/>
  <path d="M128 136L160 140M170 141L192 143" stroke="${ink}" stroke-width="6" stroke-linecap="round"/>
  <g transform="translate(0 -52)">${hump(238, 27, 42)}${hump(292, 19, 28)}</g>
  <g stroke="${ink}" stroke-width="2.4" stroke-linejoin="round">
    <circle cx="87" cy="258" r="10" fill="none" stroke="#e0342a" stroke-width="3.4"/><path d="M87 248V268M77 258H97M80 251L94 265M94 251L80 265" stroke="#e0342a" stroke-width="1.8"/>
    <path d="M22 262H84L80 274H30Z" fill="#c22c20"/><rect x="34" y="251" width="42" height="11" fill="#fff"/><rect x="40" y="242" width="28" height="9" fill="#fff"/><path d="M46 242V228M54 242V228" stroke-width="4.5"/>
  </g>
  <path d="M38 256.500H72M44 246.500H64" stroke="#1c4a7a" stroke-width="3.4" stroke-dasharray="4 3"/>
  <path d="M-10 336Q10 322 30 334T72 334T114 334T156 334T198 334T240 334T282 334T324 334T366 334V480H-10Z" fill="url(#${id}w)" stroke="#dffcff" stroke-width="4"/>
  <path d="${waves}" fill="none" stroke="#e6ffff" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>
  ${text('LAKE TAHOE', 165, 320, 58, '#fff', '#07305e', 9, 'textLength="292" lengthAdjust="spacingAndGlyphs"')}
  <g transform="rotate(-3 165 372)"><rect x="49" y="354" width="232" height="34" rx="5" fill="#ffd23a" stroke="${ink}" stroke-width="3.500"/>${text('HOME OF TAHOE TESSIE', 165, 379, 23, '#c2202a', '#ffd23a', 0, 'textLength="212" lengthAdjust="spacingAndGlyphs"')}</g>
  ${text('ONE NIGHT ONLY - BRING A TOWEL', 165, 420, 17, '#fff', '#07305e', 4)}
  ${text('NO SWIMMING FOR 1 HOUR AFTER CASINOS', 165, 444, 12.5, '#fff6c0', '#07305e', 3)}
  ${pine(16, 480, 1.7, '#0a3a3a')}${pine(318, 484, 1.9, '#0a3a3a')}
</svg>`;
}
