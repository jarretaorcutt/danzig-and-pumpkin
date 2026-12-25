// Who turns up when a city fights back. Every city has the same seven jobs (patrol, barrier, truck, van, tank, heli, boss),
// dressed in its own colours: `kinds` lists the vehicle skins for each job, `lines` the banner for each step.
export const LEVELS = 4;

const NATIONAL = { ground: 'Vehicles wrecked', air: 'Helicopters downed' };

export const FLAVORS = {
  reno: {
    kinds: { patrol: ['police', 'police', 'cart'], barrier: ['barricade'], truck: ['armoured'], van: ['swat'], tank: ['tank'], heli: ['heli'], boss: ['glove'] },
    lines: ['THE POLICE ARE HERE!', 'ARMORED TRUCKS ROLL IN!', 'NATIONAL GUARD INBOUND!', 'UNLEASH THE BIG GLOVE!'],
    calls: ['siren', 'siren', 'round', 'charge'],
    bossDown: 'GLOVES OFF!', stats: NATIONAL,
  },
  sanfrancisco: {
    haste: 1.25, // small robots hit softly, so they fire more often
    kinds: { patrol: ['robodog'], barrier: ['lasergate'], truck: ['guardbot'], van: ['courier'], tank: ['walker'], heli: ['drones'], boss: ['mainframe'] },
    lines: ['ROBOT DOGS RELEASED!', 'SECURITY BOTS DEPLOYED!', 'WALKERS AND DRONES INBOUND!', 'THE MAINFRAME IS AWAKE!'],
    calls: ['robot', 'robot', 'robot', 'charge'],
    bossDown: 'MAINFRAME CRASHED!', stats: { ground: 'Robots scrapped', air: 'Drone swarms swatted' },
  },
  tahoe: {
    kinds: { patrol: ['buggy', 'boat', 'buggy'], barrier: ['barricade'], truck: ['laketruck'], van: ['plow'], tank: ['laketank'], heli: ['lakeheli'], boss: ['duck'] },
    lines: ['BEACH PATROL IS HERE!', 'SNOWPLOWS ROLL IN!', 'NATIONAL GUARD INBOUND!', 'RELEASE THE GIANT DUCK!'],
    calls: ['siren', 'siren', 'round', 'squeak'],
    bossDown: 'DUCK DEFLATED!', stats: NATIONAL,
  },
  mountrose: {
    kinds: { patrol: ['sled'], barrier: ['snowfence'], truck: ['snowgun'], van: ['plow'], tank: ['snowcat'], heli: ['skiheli'], boss: ['thrower'] },
    lines: ['SKI PATROL IS HERE!', 'SNOW GUNS ROLL IN!', 'SNOWCAT CANNONS INBOUND!', 'BEWARE THE SNOW THROWER!'],
    calls: ['siren', 'siren', 'round', 'charge'],
    bossDown: 'SNOW DAY CANCELED!', stats: { ground: 'Snow machines wrecked', air: 'Helicopters downed' },
  },
  northpole: {
    kinds: { patrol: ['toycar'], barrier: ['candy'], truck: ['toytruck'], van: ['toyvan'], tank: ['toytank'], heli: ['toyheli'], boss: ['nutcracker'] },
    lines: ['ELF PATROL IS HERE!', 'TOY TRUCKS ROLL IN!', 'TOY TANKS INBOUND!', 'THE NUTCRACKER WALKS!'],
    calls: ['jingle', 'jingle', 'jingle', 'charge'],
    bossDown: 'NUTCRACKER CRACKED!', stats: { ground: 'Toys broken', air: 'Toy helicopters downed' },
  },
};

/** crew: how many jump out. color: the bits that fly off. name: what a headline would call it. */
export const TRAITS = {
  police: { crew: 2, color: 0x2a2e38, name: 'police car' },
  cart: { crew: 1, color: 0x5a2aa0, name: 'casino security cart' },
  buggy: { crew: 1, color: 0xe0b030, name: 'beach patrol buggy' },
  boat: { crew: 2, color: 0x2a7a50, name: 'sheriff boat', water: true },
  sled: { crew: 1, color: 0xd02030, name: 'ski patrol sled' },
  toycar: { crew: 0, color: 0xd02030, name: 'toy patrol car' },
  robodog: { crew: 0, color: 0xd8dce4, name: 'robot dog', robot: true },
  barricade: { color: 0xff7a20, name: 'barricade' },
  lasergate: { color: 0x60d0ff, name: 'laser gate', robot: true },
  snowfence: { color: 0xffffff, name: 'snow fence' },
  candy: { color: 0xff3040, name: 'candy cane fence' },
  armoured: { crew: 2, color: 0x505a66, name: 'armored truck' },
  laketruck: { crew: 2, color: 0xe8ece8, name: 'armored truck' },
  snowgun: { crew: 2, color: 0xd02030, name: 'snow gun truck' },
  toytruck: { crew: 0, color: 0x209040, name: 'toy truck' },
  guardbot: { crew: 0, color: 0xd8dce4, name: 'security robot', robot: true },
  swat: { crew: 3, color: 0x20283a, name: 'SWAT van' },
  plow: { crew: 1, color: 0xf07020, name: 'snowplow' },
  toyvan: { crew: 0, color: 0x7030c0, name: 'toy van' },
  courier: { crew: 0, color: 0xe8ece8, name: 'delivery robot', robot: true },
  tank: { crew: 2, color: 0x5b6a38, name: 'tank' },
  laketank: { crew: 2, color: 0x4a6a80, name: 'tank' },
  toytank: { crew: 0, color: 0xd02030, name: 'toy tank' },
  snowcat: { crew: 2, color: 0xd02030, name: 'snowcat cannon' },
  walker: { crew: 0, color: 0xd8dce4, name: 'walker', robot: true },
  heli: { crew: 2, color: 0x586572, name: 'helicopter' },
  lakeheli: { crew: 2, color: 0xe8ece8, name: 'helicopter' },
  skiheli: { crew: 2, color: 0xd02030, name: 'rescue helicopter' },
  toyheli: { crew: 0, color: 0x209040, name: 'toy helicopter' },
  drones: { crew: 0, color: 0xd8dce4, name: 'drone swarm', robot: true },
  glove: { crew: 3, color: 0xe02030, name: 'giant boxing glove' },
  mainframe: { crew: 0, color: 0x30343c, name: 'server-rack mech', robot: true },
  duck: { crew: 0, color: 0xffd030, name: 'giant duck' },
  thrower: { crew: 2, color: 0x3060c0, name: 'snow thrower' },
  nutcracker: { crew: 0, color: 0xd02030, name: 'giant nutcracker' },
};

export const flavorOf = (cityId) => FLAVORS[cityId] || FLAVORS.reno;
