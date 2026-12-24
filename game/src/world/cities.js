// City menu data. The builders live beside this file.
export const CITIES = [
  { id: 'reno', name: 'RENO', tagline: 'The Biggest Little City', color: '#ff3fb4',
    blurb: 'Neon night on Virginia Street: the Arch, casino towers, the Truckee River and the Sierra.' },
  { id: 'sanfrancisco', name: 'SAN FRANCISCO', tagline: 'Fog City', color: '#ff8a3d',
    blurb: 'Sunset on the Bay: the Golden Gate, the Pyramid, Coit Tower, cable cars and painted houses.' },
  { id: 'northpole', name: 'NORTH POLE', tagline: 'Naughty List HQ', color: '#6fe3ff',
    blurb: 'Christmas Eve under the northern lights: the big tree, the workshop, the toy factory and a town made of candy.' },
];
export const cityById = (id) => CITIES.find((c) => c.id === id) || CITIES[0];
