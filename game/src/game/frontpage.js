// The newspaper on the results screen: turns the facts of a match (news.js) into a headline and small stories.
import { cityById } from '../world/cities.js';
import { moneyWords } from '../core/money.js';
import { rosterById, PETS } from '../monsters/roster.js';
import { CALLED, CITY_CALLED, LANDMARKS } from './news-script.js';

const PAPERS = {
  reno: { name: 'The Biggest Little Bark', motto: 'All the chews that\u2019s fit to print' },
  sanfrancisco: { name: 'The Foghorn Yowler', motto: 'Written by humans, mostly' },
  tahoe: { name: 'The Tahoe Daily Splash', motto: 'Clear water, muddy facts' },
  mountrose: { name: 'The Powder & Paw', motto: 'Fresh tracks every morning' },
  northpole: { name: 'The Northern Jingle', motto: 'We know if you\u2019ve been bad' },
};
const WEATHER = {
  reno: ['Neon, with scattered casinos. Low 41.', 'Light rain, heavy furniture. Bring a hard hat.', 'Clear skies where the towers used to be.'],
  sanfrancisco: ['Fog, clearing by lunch, along with Market Street.', 'Mild, with a 70% chance of crab.', 'Breezy. Very breezy, now the tall ones are gone.'],
  tahoe: ['Sunny. Lake level: on the road.', 'Warm, with waves up to the second floor.', 'Perfect beach day. The beach is on the highway.'],
  mountrose: ['Fresh powder, nine feet, all at once.', 'Snow, then more snow, then the whole mountain.', 'Cold. The Yeti says \u201cbalmy\u201d.'],
  northpole: ['Snow, sprinkles and falling gumdrops. Low: very.', 'Northern lights, southern exits. Dress warm.', 'White Christmas confirmed. Mostly plaster dust.'],
};
const FILLERS = {
  reno: [['Buffet still open', 'Management says the shrimp was never at risk.'], ['Slots pay out in gravel', 'Winners asked to bring a shovel.']],
  sanfrancisco: [['Rent goes up again', 'Listing praises \u201copen floor plan, open walls, open roof.\u201d'], ['Robot files complaint', 'Says stepping on is \u201cnot in the user agreement.\u201d']],
  tahoe: [['Bears ask for quiet', 'Neighbors were \u201cup all night with the dog thing.\u201d'], ['Paddle boarder unaware', 'Calls the afternoon \u201cpretty chill, actually.\u201d']],
  mountrose: [['Ski lift now a slide', 'Resort raises price of slide.'], ['Lodge out of cocoa', 'Governor declares state of emergency.']],
  northpole: [['Elves want hazard pay', 'And smaller pets.'], ['Reindeer call in sick', 'All nine. Same handwriting.']],
};
const ADS = [
  ['For sale', 'Apartment. Lightly stepped on. No roof, great light.'], ['Lost', 'One tank. Answers to \u201cSquad B.\u201d Has bite marks.'],
  ['Wanted', 'Leash, 400 feet or longer. Urgent. Ask for the mayor.'], ['Found', 'Tennis ball, size of a bus. Come and get it. Please.'],
  ['Doggy daycare full', 'Next opening is in the spring of 2041.'],
];

const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const strip = (s) => s.replace(/^the /i, '');
const short = (id) => ({ yeti: 'Yeti', clawdius: 'Clawdius', tessie: 'Tessie', sucktron: 'Suck-O-Tron' }[id] || up(rosterById(id).name.toLowerCase()));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const animal = (id) => (PETS.includes(id) ? rosterById(id).pet : 'monster');

/** @returns {{ paper, motto, price, edition, headline, sub, stories: {h, t}[], weather, city }} */
export function writeFrontPage(facts, results, rng = Math.random) {
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const city = facts.city, place = up(CITY_CALLED[city] || cityById(city).name), town = up(strip(place));
  const paper = PAPERS[city] || PAPERS.reno;
  const money = moneyWords(facts.points), big = facts.points >= 1000;
  const w = facts.winner, l = facts.loser;
  const W = w ? short(w) : '', L = l ? short(l) : '';
  const land = facts.landmarks.map((x) => strip(LANDMARKS[x.id] || x.name));
  const heads = []; // [how good, headline, topic]
  const add = (score, text, topic) => heads.push([score + rng() * 1.5, text, topic]);

  if (facts.mode === 'rampage') {
    const crew = facts.crew?.length > 1 ? 'Pair' : up(animal(facts.crew?.[0] || w || 'danzig'));
    if (results.newRecord) add(8.6, `Record mess! ${crew} runs up ${money} bill`, 'money');
    else if (big) add(6, `${crew} does ${money} in damage, wants dinner`, 'money');
    if (facts.percent >= 45) add(7.5, `${town} ${facts.percent}% gone, 100% surprised`, 'percent');
    if (facts.tanks >= 5) add(6.4, `Army 0, ${crew} ${facts.tanks}`, 'tanks');
    add(4, `${crew} goes for walk, ${town} regrets it`, 'win');
  } else if (!w) add(9, 'Nobody wins! Everybody naps!', 'win');
  else if (facts.mode === 'story' && results.won && facts.stage === 4) add(20, 'Hero pets save everything but the buildings', 'win');
  else if (facts.mode === 'story' && !results.won) add(9, `${W} rules ${town}! Pets sent to bed early`, 'win');
  else {
    add(6.3, `${W} flattens ${L}!`, 'win');
    add(6.2, `${W} wins, ${town} loses`, 'win');
    if (facts.winnerHp > 0.7) add(7.2, `${W} wins without spilling water bowl`, 'win');
    if (facts.winnerHp > 0 && facts.winnerHp < 0.14) add(7.4, `${W} wins by a whisker!`, 'win');
    if (facts.comeback && facts.comeback === w) add(8.4, `${W} back from the doghouse!`, 'win');
    if (animal(w) !== 'monster' && animal(l) !== 'monster' && animal(w) !== animal(l)) add(6.4, `${animal(w) === 'cat' ? 'Cat puts dog to bed' : 'Dog finally catches cat'}!`, 'win');
  }
  if (facts.avalanches) add(8.2, 'Mountain comes to town!', 'avalanche');
  if (facts.jackpots) add(8, `Jackpot! ${W || 'Monster'} breaks the bank, and the building`, 'jackpot');
  if (land.length >= 3) {
    add(6.4, `${town} runs out of postcards`, 'landmarks');
    add(6.4, `${land.length} landmarks down, ${town} \u201ca bit flat\u201d`, 'landmarks');
  }
  if (land.length) {
    add(6.4, `Goodbye, ${pick(land)}!`, 'landmarks');
    if (w) add(6.6, `${W} sits on ${pick(land)}, wins`, 'landmarks');
  }
  heads.sort((a, b) => b[0] - a[0]);
  const [, headline, topic] = heads[0];

  // The line under the headline: the numbers.
  const wreck = facts.collapses ? `${plural(facts.collapses, 'building', 'buildings')} down` : `${facts.percent}% of downtown rearranged`;
  const sub = topic === 'money' ? `${up(wreck)}, ${facts.percent}% of ${town} flattened. Nobody has a big enough newspaper.`
    : big ? `${up(wreck)} and ${money} in damage. ${pick(['Mayor hides under desk.', 'Insurance firm \u201cunavailable.\u201d', 'Animals show no remorse.', 'Treats have been offered.'])}`
      : `${up(wreck)}. ${pick(['City calls it \u201cgetting off lightly.\u201d', 'Several lamp posts still in shock.'])}`;

  const stories = [];
  const tell = (h, t, about) => { if (about !== topic) stories.push({ h, t }); };
  if (facts.mode !== 'rampage' && w && topic !== 'win') tell(`${W} takes the win`, l ? `${L} blames the sidewalk.` : 'Nobody else is standing.');
  if (land.length) tell(land.length > 1 ? 'Landmarks lost' : `${up(land[0])} gone`, land.length > 1 ? `${up(land[0])} and ${land[1]}${land.length > 2 ? `, plus ${land.length - 2} more` : ''}. Gift shops wept.` : 'Tourists asked to imagine it.', 'landmarks');
  if (facts.combo && facts.combo.n >= 6) tell(`${facts.combo.n} hits in a row`, `${short(facts.combo.who)} calls it \u201cplaying nicely.\u201d`);
  if (facts.tanks) tell('Army wants tanks back', `${plural(facts.tanks, 'was', 'were')} used as chew toys.`, 'tanks');
  if (facts.helis) tell('Chopper crews bail out', `${plural(facts.helis, 'pilot is', 'pilots are')} fine, thank you, and up a tree.`);
  if (facts.throws >= 2) tell('No-throwing sign ignored', `${plural(facts.throws, 'monster', 'monsters')} tossed. Sign tossed too.`);
  if (facts.ultimates.length) { const u = facts.ultimates[facts.ultimates.length - 1]; tell(`\u201c${u.move}\u201d banned`, `Council votes 7 to 0. ${short(u.who)} not present.`); }
  if (facts.boats) tell('Brunch cruise cut short', 'Passengers praise the view.');
  if (facts.climbs >= 2) tell('Windows to stay shut', 'Tenants report large face on twelfth floor.');
  if (facts.wobbles) tell('TV chopper has close call', 'Reporter\u2019s hair described as \u201cstable.\u201d');
  // Real stories first, in a different order each time, then the local colour.
  for (let i = stories.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [stories[i], stories[j]] = [stories[j], stories[i]]; }
  const spare = [pick(FILLERS[city] || FILLERS.reno), pick(ADS)].map(([h, t]) => ({ h, t }));
  stories.length = Math.min(stories.length, 2);
  stories.push(...spare);
  stories.length = 3;

  return {
    paper: paper.name, motto: paper.motto, price: pick(['Price: one treat', 'Price: two bones', 'Free with any fish']),
    edition: facts.night ? 'Late night edition' : 'Afternoon extra', headline, sub, stories, weather: pick(WEATHER[city] || WEATHER.reno),
    quote: facts.quotes?.length ? pick(facts.quotes) : null, city, winner: w || facts.crew?.[0] || null, loser: l,
  };
}

/** What the picture shows when the photographer missed. */
export const drawnCaption = (page) => (page.winner ? `Artist\u2019s impression. The artist was running. ${up(CALLED[page.winner] || '')} is the large one.` : 'Artist\u2019s impression. The artist was running.');
