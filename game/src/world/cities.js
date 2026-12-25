// City menu data. The builders live beside this file.
// `day` is the name of the daytime look. Cities that have one can also be played at night; the others are always night.
export const CITIES = [
  { id: 'reno', name: 'RENO', tagline: 'The Biggest Little City', color: '#ff3fb4',
    blurb: 'Neon night on Virginia Street: the Arch, the casinos, the golden dome, the Space Whale and the Truckee River.' },
  { id: 'sanfrancisco', name: 'SAN FRANCISCO', tagline: 'Now Run By Robots', color: '#ff8a3d', day: 'SUNSET',
    blurb: 'The machines took the Bay: AI billboards on every block, driverless cars, a robot army and a cyborg crab.' },
  { id: 'tahoe', name: 'LAKE TAHOE', tagline: 'Home of Tessie', color: '#25c4e8', day: 'DAY',
    blurb: 'Casinos on the state line, cabins in the pines, a paddlewheeler on Emerald Bay and something large in the water.' },
  { id: 'mountrose', name: 'MOUNT ROSE', tagline: 'Abominable Ski Resort', color: '#8fd0ff', day: 'DAY',
    blurb: 'Fresh powder above Tahoe: gondolas, chairlifts, lodges and one very territorial Yeti. Mind the avalanches.' },
  { id: 'northpole', name: 'NORTH POLE', tagline: 'Naughty List HQ', color: '#6fe3ff',
    blurb: 'Christmas Eve under the northern lights: the big tree, the workshop, the toy factory and a town made of candy.' },
];
export const cityById = (id) => CITIES.find((c) => c.id === id) || CITIES[0];
