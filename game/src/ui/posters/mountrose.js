// Gig poster for the city menu: viewBox 330 x 470, painted as SVG. `id` is unique, for gradient names. Placeholder.
export function mountRosePoster(id, DISPLAY) {
  return `<svg viewBox="0 0 330 470" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a62b8"/><stop offset="1" stop-color="#f4fbff"/></linearGradient></defs>
  <rect width="330" height="470" fill="url(#${id}s)"/>
  <text x="165" y="240" text-anchor="middle" font-family="${DISPLAY}" font-size="40" fill="#fff" stroke="#1c4a8a" stroke-width="3" paint-order="stroke">MOUNT ROSE</text>
  </svg>`;
}
