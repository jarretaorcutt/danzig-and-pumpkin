// Trailer titles, drawn with the game's own logo, lettering and pet photos. __render(t) is a pure function of time.
import { logoSVG } from '../src/ui/art.js';
import danzig from '../assets/danzig.png';
import pumpkin from '../assets/pumpkin.png';
import kitty from '../assets/kitty.png';
import atreyu from '../assets/atreyu.png';
import shiloh from '../assets/shiloh.png';
import kyla from '../assets/kyla.png';
import css from '../src/ui/styles.css';

const PHOTO = { danzig, pumpkin, kitty, atreyu, shiloh, kyla };
const style = document.createElement('style');
style.textContent = `${css}
html,body{margin:0;background:transparent!important;overflow:hidden}
#stage{position:fixed;inset:0;width:1920px;height:1080px;overflow:hidden;color:#f7eedb;font-family:Impact,Haettenschweiler,'Arial Narrow',sans-serif;
 --ink:#0d0714;--paper:#f7eedb;--pink:#ff2d78;--acid:#ffd60a;--violet:#7b2ff7;--cyan:#37d6ff;--orange:#ff7a1a}
.t{position:absolute;left:0;right:0;text-align:center}
.t b{display:inline-block;font-weight:400;font-size:190px;line-height:1.02;letter-spacing:.03em;-webkit-text-stroke:20px var(--ink);paint-order:stroke fill;text-shadow:12px 12px 0 var(--c);transform:rotate(-3deg) skewX(-8deg);white-space:nowrap}
.t i{display:inline-block;font-style:normal;font-size:46px;letter-spacing:.2em;padding:8px 40px 10px;background:var(--ink);border:4px solid var(--c);color:var(--acid);transform:skewX(-12deg) rotate(-3deg);margin-top:22px;white-space:nowrap}
.plate{position:absolute;left:90px;bottom:90px;padding:16px 60px 20px 44px;background:var(--ink);border:5px solid var(--paper);border-left:26px solid var(--c);box-shadow:14px 14px 0 rgba(0,0,0,.45);transform:skewX(-10deg) rotate(-2deg)}
.plate.right{left:auto;right:110px}
.plate b{display:block;font-weight:400;font-size:104px;line-height:1.05;letter-spacing:.03em;white-space:nowrap}
.plate i{display:block;font-style:normal;font-size:36px;letter-spacing:.16em;color:var(--acid);white-space:nowrap}
.logo{position:absolute;left:410px;width:1100px}
.pet{position:absolute;inset:0;background:linear-gradient(160deg,var(--c),#0d0714 130%)}
.pet .ray{position:absolute;left:-300px;top:-600px;width:2200px;height:2200px;opacity:.16;background:repeating-conic-gradient(#fff 0 8deg,transparent 8deg 16deg);border-radius:50%}
.pet img{position:absolute;bottom:-6px;left:120px;width:1010px;filter:drop-shadow(0 0 3px #fff) drop-shadow(0 0 3px #fff) drop-shadow(0 0 5px #fff) drop-shadow(18px 18px 0 rgba(13,7,20,.55))}
.end img[src='${danzig}'],.pet:not(.r) img{filter:brightness(1.2) drop-shadow(0 0 3px #fff) drop-shadow(0 0 3px #fff) drop-shadow(0 0 5px #fff)}
.pet.r img{left:auto;right:120px}
.pet .n{position:absolute;left:1040px;right:60px;top:330px;text-align:center}
.pet.r .n{left:60px;right:1040px}
.pet .n small{display:block;font-size:54px;letter-spacing:.22em;color:var(--acid);-webkit-text-stroke:10px var(--ink);paint-order:stroke fill}
.pet .n b{display:block;font-weight:400;font-size:200px;line-height:1.05;-webkit-text-stroke:20px var(--ink);paint-order:stroke fill;transform:rotate(-3deg) skewX(-8deg)}
.pet .n u{display:block;text-decoration:none;font-size:46px;margin-top:20px;-webkit-text-stroke:10px var(--ink);paint-order:stroke fill;letter-spacing:.05em}
.end{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,rgba(58,23,102,.72),rgba(13,7,20,.93) 75%)}
.end img{position:absolute;bottom:-8px;width:560px;filter:drop-shadow(0 0 3px #fff) drop-shadow(0 0 4px #fff)}
.end .logo{left:460px;width:1000px;top:50px}
.family{position:absolute;inset:0;background:linear-gradient(rgba(13,7,20,.12),rgba(13,7,20,.25) 45%,rgba(13,7,20,.88))}
.family .logo{left:535px;width:850px;top:24px}
.family .row{position:absolute;left:0;right:0;bottom:-6px;display:flex;justify-content:center;align-items:flex-end}
.family .row img{width:368px;margin:0 -27px;filter:drop-shadow(0 0 3px #fff) drop-shadow(0 0 4px #fff)}
.family .t{top:462px}.family .t b{font-size:120px}.family .t i{font-size:32px;letter-spacing:.13em;margin-top:10px}
.end .t{top:690px}.end .t b{font-size:130px}.end .t i{font-size:33px;letter-spacing:.14em}
`;
document.head.appendChild(style);
const stage = document.createElement('div');
stage.id = 'stage';
document.body.appendChild(stage);

const draw = {
  big: (d) => `<div class="t" style="top:${d.top ?? 400}px"><b style="font-size:${d.size || 190}px">${d.text}</b>${d.sub ? `<br><i>${d.sub}</i>` : ''}</div>`,
  plate: (d) => `<div class="plate ${d.side || ''}"><i>${d.sub}</i><b>${d.text}</b></div>`,
  logo: (d) => `<div class="logo" style="top:${d.top ?? 230}px">${logoSVG()}</div>`,
  pet: (d) => `<div class="pet ${d.side || ''}"><div class="ray"></div><img src="${PHOTO[d.pet]}"><div class="n"><small>${d.kicker}</small><b>${d.text}</b><u>${d.sub}</u></div></div>`,
  family: (d) => `<div class="family"><div class="logo">${logoSVG()}</div><div class="row">${Object.values(PHOTO).map((p) => `<img src="${p}">`).join('')}</div><div class="t"><b>${d.text}</b><br><i>${d.sub}</i></div></div>`,
  end: (d) => `<div class="end"><img src="${PHOTO.danzig}" style="left:-10px"><img src="${PHOTO.pumpkin}" style="right:-20px"><div class="logo">${logoSVG()}</div><div class="t"><b>${d.text}</b><br><i>${d.sub}</i></div></div>`,
};
let items = [];
window.__set = async (list) => {
  stage.innerHTML = '';
  items = list.map((d) => {
    const el = document.createElement('div');
    el.style.cssText = `position:absolute;inset:0;display:none;--c:${d.color || '#ff2d78'}`;
    el.innerHTML = draw[d.kind](d);
    stage.appendChild(el);
    return { ...d, el };
  });
  await Promise.all([...stage.querySelectorAll('img')].map((i) => i.decode()));
};
const IN = 0.2, OUT = 0.1;
const back = (x) => { const s = 1.9, y = x - 1; return 1 + y * y * ((s + 1) * y + s); };
/** Draws time t and returns a key: equal keys mean an identical picture. */
window.__render = (t) => {
  let key = '';
  for (const [i, d] of items.entries()) {
    const on = t >= d.at - 1e-4 && t < d.at + d.secs - 1e-4;
    d.el.style.display = on ? '' : 'none';
    if (!on) continue;
    const a = Math.min(1, (t - d.at) / IN), b = d.hold ? 0 : Math.max(0, 1 - (d.at + d.secs - t) / OUT);
    const full = ['pet', 'end', 'family'].includes(d.kind);
    const e = back(a);
    let tf, op;
    if (full) { tf = d.kind === 'pet' ? `translateX(${(1 - Math.min(1, a * 1.0) ** 0.5) * (d.side === 'r' ? 1 : -1) * 1920}px)` : 'none'; op = d.kind === 'pet' ? 1 : a; }
    else if (d.kind === 'plate') { tf = `translateX(${(1 - e) * (d.side ? 1 : -1) * 1300}px)`; op = 1 - b; }
    else { tf = `scale(${1 + (1 - e) * 1.1 + b * 0.15})`; op = Math.min(1, a * 2.5) * (1 - b); }
    d.el.style.transform = tf; d.el.style.opacity = op;
    key += `${i}:${a.toFixed(3)}:${b.toFixed(3)};`;
  }
  return key;
};
window.__done = true;
