// Screenshots every UI screen at 1280x720 (desktop) and 844x390 (touch phone).
//   node test/ui-shots.mjs [filter] [--size=desktop|phone|wide|all]
import { execFileSync } from 'node:child_process';
import { open } from './harness.mjs';

const args = process.argv.slice(2);
const filter = args.find((a) => !a.startsWith('--')) || '';
const which = (args.find((a) => a.startsWith('--size=')) || '--size=all').slice(7);

execFileSync('node', ['build.mjs', '--entry', 'test/ui-harness.entry.js', '--out', 'test/out/ui-harness.html', '--stubs', 'monsters,world,fx,audio'], { stdio: 'inherit' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [
  { name: 'desktop', width: 1280, height: 720, touch: false },
  { name: 'phone', width: 844, height: 390, touch: true },
  { name: 'wide', width: 1920, height: 1080, touch: false, only: ['title', 'menu', 'select-versus', 'hud-versus', 'results-win'] },
];

/** Press a sequence of menu actions, e.g. 'confirm down confirm' or 'confirm:1'. */
async function press(page, seq) {
  for (const token of seq.split(/\s+/).filter(Boolean)) {
    const [action, slot] = token.split(':');
    await page.evaluate((a, s) => window.__t.menu(a, s), action, Number(slot || 0));
    await sleep(70);
  }
}

const hud = (page, script) => page.evaluate(script);

const DUEL = `(() => {
  const t = window.__t; t.arena(['danzig','pumpkin']); t.ui.show('hud');
  const f = [t.fighter(0,'danzig','p1',{energy:1, rage:0.55, wins:1}), t.fighter(1,'pumpkin','cpu',{energy:0.45, rage:1, raging:true})];
  const h = { mode:'versus', cityName:'Reno', timer:73, round:2, roundsToWin:2, fighters:f, score:0, hiScore:0, destruction:18, stage:0, stageTotal:5 };
  t.ui.updateHUD(h);
  setTimeout(() => { f[0].hp = 720; f[1].hp = 380; f[0].combo = 5; t.ui.updateHUD(h); }, 250);
  window.__hud = h;
})()`;

const STEPS = [
  ['loading', async (p) => hud(p, `window.__t.ui.show('loading', { progress: 0.62 })`), 900],
  ['title', async (p) => hud(p, `window.__t.attract(); window.__t.ui.show('title')`), 1400],
  ['menu', async (p) => { await press(p, 'confirm'); }, 700],
  ['menu-rampage', async (p) => { await press(p, 'down down down'); }, 500],
  ['select-versus', async (p) => { await press(p, 'up up confirm'); }, 800],
  ['select-versus-cpu', async (p) => { await press(p, 'confirm right'); }, 700],
  ['select-versus-ready', async (p) => { await press(p, 'confirm'); }, 800],
  ['city-reno', async (p) => { await press(p, 'confirm'); }, 800],
  ['city-sf', async (p) => { await press(p, 'right'); }, 800],
  ['select-ffa', async (p) => { await press(p, 'back back back back back back'); await hud(p, `window.__t.ui.show('menu')`); await sleep(100); await press(p, 'down confirm'); }, 800],
  ['select-ffa-2p', async (p) => { await press(p, 'start:1'); await press(p, 'right right right:1 confirm:1'); }, 800],
  ['select-story', async (p) => { await hud(p, `window.__t.ui.show('menu')`); await sleep(100); await press(p, 'up up confirm right'); }, 800],
  ['city-story', async (p) => { await press(p, 'confirm confirm'); }, 800],
  ['select-rampage', async (p) => { await hud(p, `window.__t.ui.show('menu')`); await sleep(100); await press(p, 'down down down confirm'); }, 800],
  ['select-random', async (p) => {
    await hud(p, `window.__t.ui.show('menu')`); await sleep(100); await press(p, 'up up confirm');
    for (let i = 0; i < 7; i++) {
      if (await p.evaluate(() => !!document.querySelector('.dp-card[data-id="random"].cur-p1'))) break;
      await press(p, 'right');
    }
  }, 700],
  ['select-costume', async (p) => {
    await hud(p, `Object.assign(window.__t.settings, { progress: { cities: [], stages: [1], as: [], story: 0, buildings: 12, throws: 0, ultimates: 0, score: 0, fresh: ['pumpkin:showgirl', 'tessie:luau'] }, wear: {} }); window.__t.ui.show('menu')`);
    await sleep(100); await press(p, 'down confirm start:1 up up:1');
  }, 700],
  ['select-costume-locked', async (p) => { await press(p, 'up up up:1 up:1'); }, 500],
  ['story-intro', async (p) => hud(p, `window.__t.ui.show('storyIntro', { title:'Stage 2: Fisherman\\u2019s Wharf', text:'The Emperor of the Wharf has claimed San Francisco. He did not ask nicely.', stage:2, stageTotal:5, playerId:'danzig', foeId:'clawdius', allyId:null, city:'sanfrancisco' })`), 1100],
  ['story-finale', async (p) => hud(p, `window.__t.ui.show('storyIntro', { title:'Finale: The Biggest Little Battle', text:'The vacuum is back, and it upgraded. This time cat and dog fight side by side.', stage:5, stageTotal:5, playerId:'pumpkin', foeId:'sucktron', allyId:'danzig', city:'reno' })`), 1100],
  ['howto', async (p) => { await hud(p, `window.__t.attract(); window.__t.ui.show('menu')`); await sleep(100); await hud(p, `window.__t.ui.show('howto')`); }, 600],
  ['howto-tips', async (p) => { await press(p, 'right'); }, 500],
  ['options', async (p) => { await press(p, 'back'); await hud(p, `window.__t.ui.show('options')`); await sleep(150); await press(p, 'down'); }, 600],
  ['hud-versus', async (p) => hud(p, DUEL), 520],
  ['hud-fight', async (p) => { await hud(p, `window.__t.ui.announce('FIGHT!', { sub: 'Round 2', duration: 2 })`); }, 450],
  ['hud-ko', async (p) => { await hud(p, `window.__t.ui.announce('K.O.!', { sub: 'Pumpkin takes a nap', duration: 2, style: 'ko' }); window.__t.ui.damageFlash(1)`); }, 180],
  ['hud-popup', async (p) => { await sleep(1900); await hud(p, `window.__t.ui.popup('+500'); window.__t.ui.popup('CATNIP!'); window.__t.ui.announce('TAHOE TESSIE WINS', { duration: 2 })`); }, 600],
  ['hud-ffa', async (p) => hud(p, `(() => { const t=window.__t; t.ui.show('menu'); t.arena(['danzig','pumpkin','tessie','sucktron'],'sanfrancisco'); t.ui.show('hud');
      const h={ mode:'ffa', cityName:'San Francisco', timer:null, round:1, roundsToWin:1, destruction:41, score:0, hiScore:0, stage:0, stageTotal:0,
        fighters:[t.fighter(0,'danzig','p1',{hp:610,energy:0.8,combo:3}), t.fighter(1,'pumpkin','p2',{hp:900,rage:1,raging:true}), t.fighter(2,'tessie','cpu',{hp:180,energy:1}), t.fighter(3,'sucktron','cpu',{hp:0,out:true})] };
      t.ui.updateHUD(h); })()`), 900],
  ['hud-story-ally', async (p) => hud(p, `(() => { const t=window.__t; t.ui.show('menu'); t.arena(['pumpkin','danzig','sucktron']); t.ui.show('hud');
      const h={ mode:'story', cityName:'Reno', timer:null, round:1, roundsToWin:1, destruction:9, score:0, hiScore:0, stage:5, stageTotal:5,
        fighters:[t.fighter(0,'pumpkin','p1',{hp:800,team:0}), t.fighter(1,'danzig','cpu',{hp:420,team:0}), t.fighter(2,'sucktron','cpu',{hp:2100,maxHp:2500,team:1,rage:0.7,combo:2})] };
      t.ui.updateHUD(h); })()`), 700],
  ['hud-rampage', async (p) => hud(p, `(() => { const t=window.__t; t.ui.show('menu'); t.arena(['danzig','pumpkin']); t.ui.show('hud');
      const h={ mode:'rampage', cityName:'Reno', timer:86.4, round:1, roundsToWin:0, destruction:37, score:0, hiScore:98200, stage:0, stageTotal:0,
        fighters:[t.fighter(0,'danzig','p1',{hp:740,energy:1,combo:14,team:0}), t.fighter(1,'pumpkin','p2',{hp:990,rage:0.6,combo:4,team:0})] };
      t.ui.updateHUD(h); h.score=48750; t.ui.updateHUD(h); })()`), 1300],
  ['pause', async (p) => { await hud(p, DUEL); await sleep(400); await hud(p, `window.__t.ui.show('pause', { mode: 'versus' })`); }, 600],
  ['results-win', async (p) => hud(p, `window.__t.ui.show('results', { mode:'versus', title:'DANZIG WINS!', sub:'Flawless contempt.', winnerId:'danzig', won:true, stats:[{label:'Damage dealt',value:'2,140'},{label:'Best combo',value:'7 hits'},{label:'City wrecked',value:'34%'},{label:'Time',value:'2:12'}], canContinue:false, canRetry:true, score:0, hiScore:0, newRecord:false })`), 1500],
  ['results-story', async (p) => hud(p, `window.__t.ui.show('menu'); window.__t.ui.show('results', { mode:'story', title:'STAGE CLEAR', sub:'The emperor has been returned to the sea.', winnerId:'pumpkin', won:true, stats:[{label:'Damage taken',value:'410'},{label:'Best combo',value:'9 hits'},{label:'Stage',value:'2 / 5'}], canContinue:true, canRetry:true, score:18400, hiScore:30100, newRecord:false })`), 1500],
  ['results-rampage', async (p) => hud(p, `window.__t.ui.show('menu'); window.__t.ui.show('results', { mode:'rampage', title:'TIME!', sub:'Reno will remember this.', winnerId:null, won:true, stats:[{label:'Buildings down',value:'21'},{label:'Tanks thrown',value:'8'},{label:'Best combo',value:'x14'},{label:'Destruction',value:'62%'}], canContinue:false, canRetry:true, score:128450, hiScore:128450, newRecord:true })`), 1600],
  ['results-lost', async (p) => hud(p, `window.__t.ui.show('menu'); window.__t.ui.show('results', { mode:'story', title:'SWEPT UP', sub:'The vacuum got you. Again.', winnerId:'sucktron', won:false, stats:[{label:'Damage dealt',value:'640'},{label:'Stage',value:'1 / 5'}], canContinue:false, canRetry:true, score:0, hiScore:0, newRecord:false })`), 1500],
  ['ann-name', async (p) => { await hud(p, `(() => { const t=window.__t; t.ui.show('menu'); t.arena(['danzig','sucktron']); t.ui.show('hud'); t.ui.updateHUD({ mode:'versus', cityName:'Reno', timer:99, round:1, roundsToWin:2, destruction:0, score:0, hiScore:0, stage:0, stageTotal:0, fighters:[t.fighter(0,'danzig','p1'), t.fighter(1,'sucktron','cpu')] }); })()`); await sleep(100); await hud(p, `window.__t.ui.announce('SUCK-O-TRON 9000', { sub:'EVERY PET\\'S NIGHTMARE', duration:4, style:'name' })`); }, 700],
  ['ann-info', async (p) => { await hud(p, `(() => { const t=window.__t; t.ui.show('menu'); t.arena(['danzig','sucktron']); t.ui.show('hud'); t.ui.updateHUD({ mode:'versus', cityName:'Reno', timer:99, round:1, roundsToWin:2, destruction:0, score:0, hiScore:0, stage:0, stageTotal:0, fighters:[t.fighter(0,'danzig','p1'), t.fighter(1,'sucktron','cpu')] }); })()`); await sleep(100); await hud(p, `window.__t.ui.announce('AIR SUPPORT INBOUND!', { duration:4, style:'info' })`); }, 600],
  ['ann-ultimate', async (p) => { await hud(p, `(() => { const t=window.__t; t.ui.show('menu'); t.arena(['danzig','sucktron']); t.ui.show('hud'); t.ui.updateHUD({ mode:'versus', cityName:'Reno', timer:99, round:1, roundsToWin:2, destruction:0, score:0, hiScore:0, stage:0, stageTotal:0, fighters:[t.fighter(0,'danzig','p1'), t.fighter(1,'sucktron','cpu')] }); })()`); await sleep(100); await hud(p, `window.__t.ui.announce('NINE LIVES NOVA', { sub:'DANZIG', duration:4, style:'ultimate' })`); }, 600],
  ['ann-round', async (p) => { await hud(p, `(() => { const t=window.__t; t.ui.show('menu'); t.arena(['danzig','sucktron']); t.ui.show('hud'); t.ui.updateHUD({ mode:'versus', cityName:'Reno', timer:99, round:1, roundsToWin:2, destruction:0, score:0, hiScore:0, stage:0, stageTotal:0, fighters:[t.fighter(0,'danzig','p1'), t.fighter(1,'sucktron','cpu')] }); })()`); await sleep(100); await hud(p, `window.__t.ui.announce('VIRGINIA STREET', { sub:'Reno', duration:4, style:'round' })`); }, 600],
  ['results-engine-versus', async (p) => hud(p, `window.__t.ui.show('menu'); window.__t.ui.show('results', { mode:'versus', title:'SUCK-O-TRON 9000 WINS!', sub:'The living room is immaculate. The city is not.', winnerId:'sucktron', won:false, stats:[{label:'Rounds',value:'1 - 2'},{label:'Damage dealt',value:2140},{label:'Hits landed',value:58},{label:'Best combo',value:9},{label:'Throws',value:4},{label:'City destroyed',value:'37%'}], canContinue:false, canRetry:true, score:12800, hiScore:30100, newRecord:false })`), 1700],
  ['results-unlock', async (p) => hud(p, `window.__t.ui.show('menu'); window.__t.ui.show('results', { mode:'story', title:'STAGE CLEAR', sub:'SUCK-O-TRON 9000 has been sent packing.', winnerId:'pumpkin', won:true, stats:[{label:'City destroyed',value:'34%'},{label:'Biggest combo',value:'12 hits'},{label:'New costume for PUMPKIN',value:'Jackpot Showgirl',kind:'unlock'},{label:'New costume for SUCK-O-TRON 9000',value:'The Vac-quero',kind:'unlock'},{label:'More new costumes',value:'+2',kind:'unlock'}], canContinue:true, canRetry:false, score:0, hiScore:0 })`), 2600],
  ['results-engine-finale', async (p) => hud(p, `window.__t.ui.show('menu'); window.__t.ui.show('results', { mode:'story', title:'THE BIGGEST LITTLE HEROES', sub:'Reno and San Francisco are safe. Danzig demands breakfast. Pumpkin demands belly rubs.', winnerId:'danzig', won:true, stats:[{label:'Damage dealt',value:3310},{label:'Hits landed',value:91},{label:'Best combo',value:14},{label:'Throws',value:7},{label:'City destroyed',value:'52%'}], canContinue:false, canRetry:false, score:61200, hiScore:61200, newRecord:false })`), 1700],
  ['results-engine-rampage', async (p) => hud(p, `window.__t.ui.show('menu'); window.__t.ui.show('results', { mode:'rampage', title:'NEW RECORD!', sub:'San Francisco will be rebuilding for a while.', winnerId:'pumpkin', won:true, stats:[{label:'Score',value:128450},{label:'Destroyed',value:'62%'},{label:'Buildings flattened',value:21},{label:'Tanks wrecked',value:8},{label:'Helicopters downed',value:3},{label:'Best destruction combo',value:14}], canContinue:false, canRetry:true, score:128450, hiScore:128450, newRecord:true })`), 1700],
];

for (const size of SIZES) {
  if (which !== 'all' && which !== size.name) continue;
  const t = await open('test/out/ui-harness.html', { width: size.width, height: size.height, touch: size.touch });
  await t.page.waitForFunction(() => window.__ready, { timeout: 30000 });
  await sleep(600);
  for (const [name, run, wait] of STEPS) {
    // Every step runs so that the flow stays intact; only matching ones are photographed.
    await run(t.page);
    await sleep(wait);
    if (size.only && !size.only.includes(name)) continue;
    if (filter && !filter.split(',').some((f) => name.startsWith(f))) continue;
    await t.shot(`test/out/ui-${size.name}-${name}.png`);
  }
  console.log(size.name, 'errors:', t.errors.length ? t.errors : 'none');
  const warns = t.logs.filter((l) => l.startsWith('[warn'));
  if (warns.length) console.log(size.name, 'warnings:', warns.slice(0, 8));
  await t.close();
}
