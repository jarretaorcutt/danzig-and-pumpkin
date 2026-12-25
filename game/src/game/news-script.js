// Everything the chopper reporter can say. news.js picks from here; it never says a line twice in a match.
//
// A key is an event, optionally narrowed to one kind of monster, one monster, one city or one landmark:
//   'special'   'special@cat'  '@dog'  '@wild'   'special:kitty'   'open#reno'   'landmark=reno-arch'
// {who} {foe} {city} {landmark} {move} {n} {money} are filled in, {Who} / {Foe} / {Landmark} start a sentence.
// A tag in front sets the reporter's face for one line: [shock] [duck] [thrill] [smug] [calm].

export const REPORTER = { name: 'SKIP HOVERTON', station: 'PAWS 3\u00bd', studio: 'Brenda' };

/** What the reporter calls each monster. */
export const CALLED = {
  danzig: 'Danzig', pumpkin: 'Pumpkin', kitty: 'Kitty', atreyu: 'Atreyu', shiloh: 'Shiloh', kyla: 'Kyla',
  tessie: 'Tahoe Tessie', clawdius: 'Emperor Clawdius', yeti: 'the Mount Rose Yeti', sucktron: 'Suck-O-Tron 9000',
};
export const CITY_CALLED = { reno: 'Reno', sanfrancisco: 'San Francisco', tahoe: 'Lake Tahoe', mountrose: 'Mount Rose', northpole: 'the North Pole' };

/** Buildings worth naming, by the name the city builders give them. Other names are read out as they are. */
export const LANDMARKS = {
  'reno-arch': 'the Reno Arch', 'giggles-sign': 'Giggles the Clown', 'giggles-funhouse': 'the Giggles Funhouse', 'silver-dome': 'the Silver Legend dome',
  'lucky-paws': 'the Lucky Paws', 'comstock-crown': 'the Comstock Crown', 'high-sierra': 'the High Sierra tower', sagebrush: 'the Sagebrush',
  'catnip-palace': 'the Catnip Palace', 'golden-bone': 'the Golden Bone', 'pumpkins-diner': 'Pumpkin\u2019s Diner', 'midnight-ace': 'the Midnight Ace',
  'jackrabbit-motel': 'the Jackrabbit Motel', 'silver-spurs': 'the Silver Spurs',
  pyramid: 'the Pyramid tower', 'fog-spire': 'the Fog Spire', 'ferry-clock': 'the ferry clock tower', monument: 'the square\u2019s monument',
  'coit-tower': 'Coit Tower', 'wharf-sign': 'the Wharf sign', 'sutter-building': 'the Sutter Building', 'market-glass': 'the big glass tower on Market',
  'christmas-tree': 'the big Christmas tree', 'candy-gate': 'the Candy Gate', 'toy-factory': 'the toy factory', 'cocoa-cabin': 'the Cocoa Cabin',
  'cookie-bakery': 'the cookie bakery', 'mail-room': 'the letter office', 'naughty-nice': 'the Naughty or Nice office',
  'north-star-hotel': 'the North Star Hotel', 'reindeer-stables': 'the reindeer stables',
  // Reno's say these same names themselves (Structure.landmark), so that one wreck is one story
  'golden-turtle': 'the Golden Turtle', courthouse: 'the County Courthouse', 'space-whale': 'the Space Whale', believe: 'the BELIEVE sign',
  'first-arch': 'the very first Reno Arch', 'bowling-stadium': 'the Bowling Stadium', ballpark: 'the ballpark',
  // Lake Tahoe
  'golden-paddle': 'the Golden Paddle', 'lucky-litterbox': 'the Lucky Litterbox', 'silver-scale': 'the Silver Scale', 'lode-and-behold': 'the Lode and Behold',
  'state-line': 'the state line sign', 'tessie-statue': 'the Tessie statue', 'incline-lodge': 'the Incline Lodge', 'tea-house': 'the island tea house',
  chapel: 'the wedding chapel', volcano: 'the mini golf volcano', windmill: 'the mini golf windmill', 'gondola-station': 'the gondola station',
  // San Francisco
  'data-centre': 'the building where the Cloud lives', 'ai-lab': 'Head in the Cloud Labs',
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((n) => [`victorian-${n}`, 'one of the Painted Ladies'])),
  // Mount Rose
  'mountain-gate': 'the Mount Rose gate', 'clock-tower': 'the village clock tower', 'grand-hotel': 'the grand hotel', 'bigfoot-inn': 'the Bigfoot Inn',
  'ski-jump': 'the ski jump', 'finish-arch': 'the finish line', 'ski-school': 'the ski school', 'fondue-factory': 'the Fondue Factory',
  'yodel-hall': 'the Yodel Hall', 'trail-map': 'the trail map',
};

/** The reporter's face for each event, unless the line has a tag. */
export const MOODS = {
  open: 'calm', about: 'smug', hits: 'thrill', combo: 'thrill', throw: 'shock', special: 'thrill', ultimate: 'shock', climb: 'shock', lowHealth: 'shock',
  comeback: 'thrill', ko: 'shock', rage: 'duck', landmark: 'shock', collapse: 'shock', tank: 'thrill', heli: 'duck', response: 'calm', jackpot: 'thrill',
  avalanche: 'duck', storm: 'duck', boss: 'shock', balloon: 'thrill', boat: 'thrill', gondola: 'shock', robot: 'smug', money: 'shock', quiet: 'smug',
  wobble: 'duck', round: 'calm', clock: 'shock', signoff: 'calm', down: 'shock',
};

export const SCRIPT = {
  // ---- on the air
  open: [
    'I\u2019m coming to you live from the scene, where massive animals are completely out of control!',
    'Skip Hoverton, live over {city}. Those are not parade balloons, folks. Those are pets.',
    'We\u2019re live over {city}, where somebody has clearly left the gate open.',
    'This is Skip Hoverton in Chopper Three and a Half. I was told this would be a traffic report.',
    'Live from {city}! If you can see {who} from your window, please stop waving treats.',
    'Hello from {city}. The good news is no traffic. The bad news is no roads.',
    'I\u2019m live above {city}, where the leash law has failed on a truly historic scale.',
    'Coming to you live, and slightly sideways, from the skies over {city}!',
    '{Who} is downtown, {studio}. All of {who} is downtown.',
  ],
  'open#reno': [
    'Live over Virginia Street, where the Biggest Little City just met something bigger.',
    'It\u2019s neon, it\u2019s Reno, and the house is not winning tonight. The house is being sat on.',
  ],
  'open#sanfrancisco': [
    'Live over San Francisco, where rent just became the second biggest problem.',
    'The robots run this city, {studio}, and even the robots have asked to go home.',
  ],
  'open#tahoe': [
    'Live over Lake Tahoe, where the water is clear and the beach is absolutely not.',
    'It was a quiet lake weekend, {studio}. I\u2019d like everyone to remember that.',
  ],
  'open#mountrose': [
    'Live over Mount Rose, where today\u2019s ski conditions are fresh powder and giant paws.',
    'The slopes are closed, {studio}. {Who} is standing on them.',
  ],
  'open#northpole': [
    'Live from the North Pole, where the Naughty List just got some very large updates.',
    'It\u2019s Christmas Eve up here, and somebody\u2019s present has gotten out of the box.',
  ],
  round: [
    'And we are back. They\u2019ve had a drink of water and they have learned nothing.',
    'Here we go again, {studio}! I had just unwrapped my sandwich.',
    'Round {n}! {City} would like it noted that it did not agree to a round {n}.',
    'They\u2019re up again. I have seen house cats give up on a closed door faster than this.',
    'Back to it! The street sweepers were out there for almost nine seconds.',
  ],

  // ---- who they are
  'about@dog': [
    '{Who} needs to be in doggy daycare, {studio}. A very, very large doggy daycare.',
    'I called three doggy daycares about {who}. All three have moved.',
    'Experts say {who} is just playing. Experts are saying it from Nevada\u2019s other end.',
    'Has anyone tried a firm \u201csit\u201d? I tried it from up here. Nothing.',
    'That is a good dog having an enormous day.',
    'If this is your dog, please come downtown with a leash and a crane.',
  ],
  'about@cat': [
    '{Who} belongs in a cat hotel, {studio}. Preferably one with a roof that stays on.',
    'That cat has knocked everything off the table, and the table is {city}.',
    'Somebody get {who} a cardboard box! A big one! Think warehouse!',
    'We tried a laser pointer from the chopper. {Who} looked at us. We\u2019ve stopped.',
    'Cats land on their feet. Please check that you are not under them.',
  ],
  'about@wild': [
    '{Who} is nobody\u2019s pet, {studio}, and frankly it shows.',
    'Animal control has seen {who} and asked for a different job.',
    'There is no daycare for {who}. I checked. Twice.',
  ],
  'about:danzig': [
    'Danzig, the Midnight Menace. Black cat, amber eyes, zero apologies.',
    'Danzig just looked right at the camera. I feel judged, and so does our pilot.',
  ],
  'about:pumpkin': [
    'That\u2019s Pumpkin, a pit bull puppy. A puppy! It gets bigger, {studio}!',
    'Pumpkin wants a belly rub. We are going to need every firefighter in {city}.',
  ],
  'about:kitty': [
    'Known only as Kitty. No last name. No mercy. Black belt in Kitty Fu.',
    'Kitty bowed first. I don\u2019t think Kitty meant it.',
  ],
  'about:atreyu': [
    'That is Atreyu, also known as Addy-Roo. The ears alone need flight clearance.',
    'Atreyu has the ball. Atreyu will not be giving back the ball.',
  ],
  'about:shiloh': [
    'Shiloh, white as snow, sweet as pie, and wanted for toy theft in four counties.',
    'Lock up your squeaky toys, {city}. Shiloh is in town.',
  ],
  'about:kyla': [
    'Kyla is a black lab, {studio}, and quite possibly part kangaroo.',
    'Kyla is bouncing. Our seismograph would like Kyla to stop bouncing.',
  ],
  'about:tessie': [
    'Tahoe Tessie is real! My grandmother was right, and I owe her five dollars!',
    'Tessie is dripping on everything. Lake levels are down four feet.',
  ],
  'about:clawdius': [
    'Emperor Clawdius says he rules the wharf. Nobody here is tall enough to argue.',
    'He is a crab, he has a crown, and I am out of melted butter jokes.',
  ],
  'about:yeti': [
    'The Mount Rose Yeti is out of the mountains, and he did not dress for this.',
    'I always said the Yeti was a guy in a suit. That is not a guy in a suit.',
  ],
  'about:sucktron': [
    'That\u2019s Suck-O-Tron 9000. Every pet\u2019s worst nightmare, and it does stairs now.',
    'It\u2019s a vacuum cleaner, {studio}. It has a face. Why did they give it a face?',
  ],

  // ---- the fight
  hits: [
    '{Who} is landing everything! {Foe} is just collecting them!',
    'Oh, that one rattled my coffee, and my coffee is up here with me!',
    '{Who} and {foe} are not sharing the street nicely at all.',
    'Fur is flying! That is not a figure of speech, it is on our windshield!',
    '{Foe} walked right into that. The whole block walked right into that.',
    'We had a boxing expert booked for this. He took one look and went home.',
    'Somebody is going to need a very big cone after this one.',
    'That\u2019s {n} hits for {who}, and I have stopped blinking.',
  ],
  combo: [
    '{n} hits in a row! {Who} has completely forgotten the word \u201cgentle\u201d!',
    'That is a {n} hit combo, {studio}! I ran out of fingers and used the pilot\u2019s!',
    '{Who} will not stop! {n} hits! Somebody shake a treat bag!',
    '{n} straight hits! {Foe} would like to speak to a manager!',
    'Count them! {n}! {Who} is playing {foe} like a drum kit!',
    '{Who} with {n} in a row! That is not in any training manual!',
  ],
  'combo@cat': ['{n} swats without a pause! {Who} thinks {foe} is a houseplant!'],
  'combo@dog': ['{n} hits! {Who} has found a favorite chew toy, and it is {foe}!'],
  throw: [
    '{Who} just threw {foe}! Threw! Like a tennis ball!',
    'And {foe} is flying! That is our airspace! That is MY airspace!',
    '{Foe} has left the ground, {studio}, and not on purpose!',
    'Up goes {foe}! Down comes the neighborhood!',
    'We have an unscheduled departure from {city}, and it is {foe}!',
    '[duck]Incoming! That is a monster at our altitude! Pull up, pull up!',
  ],
  'throw@dog': ['Usually the dog brings it back. {Who} is throwing instead!'],
  'throw@cat': ['{Who} pushed {foe} off the edge, just to see what would happen!'],
  special: [
    '{Move}! {Who} calls that one {move}, and I call it a lawsuit!',
    'There\u2019s the {move}! I felt that in my fillings!',
    '{Who} goes for the {move}! Cover your windows, {city}!',
    'That was {move}, folks. Please do not try {move} at home.',
  ],
  'special:danzig': ['Danzig\u2019s eyes are glowing! That is the Amber Glare! Do not look at the cat!', 'Amber Glare! My cat gives me that look over dry food!'],
  'special:pumpkin': ['Mega Bark! They heard that puppy in the next time zone!', 'One bark and every car alarm in {city} said hello!'],
  'special:kitty': ['That is Kitty Fu, {studio}! Ancient, deadly, and extremely fluffy!', 'Kitty Fu! I count five paws, and I know there are only four!'],
  'special:atreyu': ['Fetch! That is a tennis ball the size of a bus!', 'Atreyu threw the ball and wants it back immediately!'],
  'special:shiloh': ['Kisses! Polite ones! {Foe} is covered in polite kisses!', 'Shiloh is kissing {foe} into submission! I can\u2019t look away!'],
  'special:kyla': ['Boing boing! Kyla has gone vertical! Kyla is coming back down!', 'Here comes the pounce! Everybody off the landing pad!'],
  'special:tessie': ['Lake Blast! {City} did not have rain in the forecast!', 'Tessie is hosing down the block! Free car wash, no cars left!'],
  'special:clawdius': ['Bubbles! Beautiful! Terrible! Do not pop the bubbles!', 'It\u2019s a Bubble Barrage! The cutest thing I\u2019ve ever run from!'],
  'special:yeti': ['He\u2019s throwing snowballs, {studio}! They have boulders in them!', 'Avalanche Toss! Somebody never got picked for snowball teams!'],
  'special:sucktron': ['It\u2019s on turbo! Hold your hats! Hold your buildings!', 'Suction! It just inhaled a bus stop and asked for seconds!'],
  ultimate: [
    '[shock]That is {move}! Everybody down! Not you, pilot! You stay up!',
    'Oh my goodness, {move}! I am out of adjectives, {studio}!',
    '{Who} has unleashed {move}! Goodbye, block! It was a nice block!',
    '[duck]{Move}! Hang on to something! Hang on to ME!',
  ],
  'ultimate:danzig': ['Nine Lives Nova! Danzig used all nine at once!', 'The whole sky went purple! Bad kitty! Magnificent, but bad!'],
  'ultimate:pumpkin': ['It\u2019s the Zoomies! Pumpkin has the Zoomies! Clear the entire city!', 'Zoomies! We have confirmed Zoomies downtown! This is not a drill!'],
  'ultimate:kitty': ['The Stink Eye! My own mother never looked at me like that!', 'That is the Stink Eye at full power! Paint is coming off cars!'],
  'ultimate:atreyu': ['Addy-Roo Zoomies! All I can see is ears and dust!', 'Atreyu is a blur! A tiny tuxedo blur with a bus in tow!'],
  'ultimate:shiloh': ['It\u2019s a Crime Spree! Shiloh is stealing everything that isn\u2019t nailed down!', 'Shiloh took the sign, the bench, and I believe a bakery!'],
  'ultimate:kyla': ['Kyla is driving a couch! I repeat, the dog is driving a couch!', 'Couch Commander! Somebody told Kyla to get off the couch. Look at us now!'],
  'ultimate:tessie': ['The lake is coming to town, {studio}! Deep Water Surge!'],
  'ultimate:clawdius': ['He\u2019s stampeding! Sideways! How is that faster?'],
  'ultimate:yeti': ['Total whiteout! I can\u2019t see the fight! I can\u2019t see my tie!'],
  'ultimate:sucktron': ['Deep Clean! The street is spotless! The street is also gone!'],
  rage: [
    '{Who} is seeing red! I recommend being somewhere else!',
    'Uh-oh. The ears are back. {Who} is officially furious!',
    '{Who} has gone past \u201cplayful\u201d and straight into \u201cweather event\u201d!',
    'Somebody said the word \u201cbath\u201d. {Who} heard it!',
    'That is a full tantrum from {who}, and {city} has no nap room!',
  ],
  climb: [
    '{Who} is going up the side of a building! This is why we close windows!',
    'We have a climber! {Who} is at about the twelfth floor and rising!',
    '{Who} is climbing toward us! Pilot? Pilot, let\u2019s not be here!',
    'No parking and no climbing, {who}! It\u2019s on the sign! You\u2019re holding the sign!',
  ],
  'climb@cat': ['The cat is up high and will now refuse to come down. Send a ladder. Send ten.'],
  'climb@dog': ['Dogs do not climb, {studio}! Someone please tell {who} that dogs do not climb!'],
  lowHealth: [
    '{Who} is wobbling! One more good one and it\u2019s nap time!',
    '{Who} is running on empty and pure stubbornness!',
    'It looks bad for {who}! Someone wave a biscuit!',
    '{Who} could really use a snack and a sit-down right about now!',
    'I don\u2019t like how {who} is standing. I don\u2019t like how the building is, either.',
  ],
  comeback: [
    'I had {who} written off! {Who} has eaten my notes!',
    'What a comeback! {Who} was one sneeze from losing!',
    'Turn that frown around, {who} is back in it!',
    'You cannot count out {who}, {studio}! I did, and I look silly!',
  ],
  down: [
    '{Who} is down for a nap! Give it a few seconds, {city}, and use them well!',
    'The army has put {who} to bed! For about as long as a dog holds a grudge!',
    '{Who} is lying down on what used to be a parking garage!',
  ],
  ko: [
    'It\u2019s over! {Foe} is out cold, and {who} is still standing!',
    'Down goes {foe}! {Who} takes it! I have dropped my sandwich!',
    'Good night, {foe}! {Who} just turned out the lights!',
    'That is a knockout, {studio}! {Foe} is taking up nine parking spots!',
  ],
  'ko@dog': ['{Who} wins it! Who\u2019s a good dog? It is a legal question now!'],
  'ko@cat': ['{Who} wins, and is already pretending it was no effort at all!'],
  'ko@wild': ['{Who} has won. I, for one, welcome our new very large neighbor.'],
  out: [
    '{Foe} is out! Fewer monsters, same amount of screaming!',
    'Scratch {foe}! We are running low on monsters, {studio}!',
    'That is all for {foe}! Somebody bring a very big blanket!',
  ],

  // ---- the city
  collapse: [
    'There goes a building! Somebody\u2019s lease just ended early!',
    'That one is coming down! Watch the dust! Watch the chopper!',
    'Another building gone! {City} is getting a lovely view of itself!',
    '{n} buildings down so far. The city planner has gone very quiet.',
    'Timber! Is it still \u201ctimber\u201d when it has an elevator?',
    'That was a perfectly good building, {studio}. Eleven floors of perfectly good.',
  ],
  landmark: [
    'Not {landmark}! {Landmark} just came down!',
    'They got {landmark}! I had my prom photos taken there!',
    '{Landmark} is gone, {studio}! It is on none of the postcards now!',
    '{Landmark} has been flattened! Gift shop and all!',
    'Say goodbye to {landmark}, folks! It had a good run!',
    '{Who} knocked over {landmark}! There is no newspaper big enough to scold with!',
  ],
  'landmark=reno-arch': ['The Arch is down! The Biggest Little City has no welcome mat!'],
  'landmark=silver-dome': ['The Silver Dome is rolling away! Somebody stop that ball! Nobody throw that ball!'],
  'landmark=pumpkins-diner': ['Pumpkin\u2019s Diner is gone! That was where I was going after this!'],
  'landmark=pyramid': ['The pyramid is down! It was the pointiest thing we had!'],
  'landmark=ferry-clock': ['The clock tower fell! It is now exactly rubble o\u2019clock!'],
  'landmark=coit-tower': ['There goes Coit Tower! The parrots are furious, {studio}!'],
  'landmark=christmas-tree': ['They knocked over the Christmas tree! It is always, ALWAYS the cat\u2019s fault!'],
  'landmark=toy-factory': ['The toy factory is down! Tell the children gently! Tell Shiloh never!'],
  'landmark=candy-gate': ['The Candy Gate is crushed! That is the sweetest wreck I\u2019ve ever covered!'],
  money: [
    'We just passed {money} in damage! The insurance company has hung up on me!',
    'The bill is at {money}, {studio}! Do not let them near the gift shops!',
    'That\u2019s {money} so far! For that you could buy every dog a yacht!',
    '{money} in damage and climbing! The mayor is checking the couch for change!',
    'Our calculator says {money}. Our calculator is now also crying.',
  ],

  // ---- the army and other guests
  response: [
    'Here comes the army! Tanks on the street! That should calm the animals right down!',
    'More military on the way! They brought tanks! They did not bring treats!',
    'The response just got bigger, {studio}! The paws did not get smaller!',
    'Reinforcements! I count a lot of green trucks and no plan!',
  ],
  tank: [
    'That was a tank! {Who} is using a tank as a chew toy!',
    '{n} tanks down! The army would like its deposit back!',
    'There goes another tank! They really should not squeak like that!',
    '{Who} flipped a tank over looking for treats underneath!',
  ],
  heli: [
    'That was a helicopter! I am ALSO in a helicopter, {studio}!',
    '{Who} swatted a helicopter! The crew has parachutes! Do WE have parachutes?',
    'Another chopper down! I\u2019d like {who} to know that we are the friendly one!',
    'Helicopter out of the sky! Pilot, higher! Higher than that!',
  ],
  robot: [
    'A robot just got stepped on! It rated the experience one star!',
    'The machines are losing, {studio}! Finally, some good news for my job!',
    '{Who} is swatting robots like moths! Please update and restart!',
  ],
  boss: [
    'That thing is even bigger than last time! Who keeps feeding it?',
    'It upgraded, {studio}! The vacuum UPGRADED!',
    'I\u2019ve covered nine giant monster fights, and that is the one that scares me!',
  ],
  jackpot: [
    'Jackpot! It is raining coins on Virginia Street! {Who} hit it with a building!',
    'Seven, seven, seven! {Who} is the first dog, cat or lizard to beat the house!',
    'We have a winner! The casino has asked {who} to leave! You go tell {who} to leave!',
  ],
  balloon: [
    'Balloons in the air! Pretty, slow, and extremely nervous!',
    'That hot air balloon picked a terrible day for romance!',
    '{Who} is looking at the balloons. Somebody distract {who} from the balloons!',
  ],
  boat: [
    'There goes the paddle boat! {Who} thinks it\u2019s a bath toy!',
    'Boat down, {studio}! The brunch cruise is now a snorkel tour!',
    '{Who} picked up a boat! An entire boat! With the buffet on!',
  ],
  gondola: [
    'The gondola is swinging, {studio}! That is not the scenic kind of swinging!',
    'There goes the ski lift! Everybody\u2019s day pass just became a day problem!',
  ],
  avalanche: [
    'Avalanche! The whole mountain is coming down to watch!',
    'That is a wall of snow, {studio}! Go left! Everyone go left!',
    'The mountain just sneezed! Avalanche on the main run!',
  ],
  storm: [
    'I have lost the ground! I have lost the sky! Snowstorm, {studio}!',
    'Wind\u2019s picking up! My tie is now flying the helicopter!',
    'Here comes the snow! I can only see the big ones! Sadly, they\u2019re all big ones!',
  ],
  wobble: [
    'Whoa! That was close! That was so close! Is that smoke? Is that MY smoke?',
    'We\u2019re hit! No, we\u2019re not! We\u2019re fine! I am not fine!',
    'Too low, too low! I did not wear the good trousers for this!',
    'Something just went past the door! It had windows! It was a BUILDING!',
    'Hold it steady! My hair does not do turbulence, {studio}!',
    'Mayday! May-maybe-day! Okay, we\u2019re level. Did we get that on tape?',
  ],

  // ---- when nothing much is happening
  quiet: [
    'A quiet moment, {studio}. They\u2019re circling. My lunch is also circling.',
    'It\u2019s calm down there. I don\u2019t trust it. I\u2019ve met animals.',
    'For viewers just joining us: yes. Everything you\u2019re seeing is real.',
    'If you are missing a pet the size of a hotel, our phone lines are open.',
    'Traffic update! There\u2019s no traffic! There\u2019s no traffic because there\u2019s no street!',
    'City officials ask you to stay indoors, if you still have an indoors.',
    'I went to journalism school for this, {studio}. I\u2019d like that on the record.',
    'The vet says {who} is perfectly healthy. Everyone else is a little stressed.',
    'We\u2019ll have sports later. There are no more stadiums, so it\u2019ll be short.',
    'Our viewers ask: who picks up after them? Nobody, folks. Nobody wants to say it.',
  ],
  'quiet#reno': [
    'Every slot machine in Reno is ringing. Nobody\u2019s winning. It\u2019s just the floor.',
    'The Truckee River is still running. So is everybody else.',
    'The buffet is still open, {studio}. That is the spirit of Reno.',
  ],
  'quiet#sanfrancisco': [
    'The driverless cars have all pulled over. Smartest thing they\u2019ve done all year.',
    'The fog came in, took one look, and went back out to sea.',
    'The sea lions at the pier are holding up score cards. That\u2019s a six from the big one.',
  ],
  'quiet#tahoe': [
    'The bears of Tahoe have issued a statement. It just says \u201cno thank you\u201d.',
    'Somebody\u2019s still paddle boarding down there. Sir! SIR! Look behind you!',
    'You can see seventy feet down in this lake. Today I would rather not.',
  ],
  'quiet#mountrose': [
    'There\u2019s one skier still on the run. Magnificent form. Terrible timing.',
    'The lodge is out of cocoa, {studio}. Now it\u2019s an emergency.',
    'The ski patrol has hung up a sign. It says \u201cYou\u2019re on your own\u201d.',
  ],
  'quiet#northpole': [
    'The elves have unionized since we went on the air, and I support them.',
    'I can see the reindeer from here. They\u2019ve decided to be somewhere else.',
    'Santa has asked us not to show his house. {Who} is standing on it anyway.',
  ],
  clock: [
    'Under half a minute left! If there\u2019s a building you like, look at it now!',
    'Not much time left, and not much {city} left either!',
    'Thirty seconds, {studio}! {Who} is speeding up! Why is {who} speeding up?',
  ],

  // ---- sign-offs
  signoff: [
    'For Paws Three and a Half, I\u2019m Skip Hoverton. Good night, and lock your cat flap!',
    'That\u2019s the scene from {city}. Back to you, {studio}. Please send a different helicopter.',
    'This is Skip Hoverton, hoping they grow out of it. Back to you in the studio!',
    'Total damage: {money}. Total regrets: several. Skip Hoverton, signing off!',
    '{Who} is having a victory lap and I\u2019m having a lie-down. Back to you, {studio}!',
  ],
  'signoff#reno': ['From what\u2019s left of the Biggest Little City, I\u2019m Skip Hoverton. Tip your waiters!'],
  'signoff#sanfrancisco': ['I left my heart in San Francisco, and my lunch over the bay. Skip Hoverton, out!'],
  'signoff#tahoe': ['From Lake Tahoe, where everything is wet, I\u2019m Skip Hoverton. Back to you!'],
  'signoff#mountrose': ['From the bottom of Mount Rose, which has moved, I\u2019m Skip Hoverton. Stay warm!'],
  'signoff#northpole': ['From the North Pole, happy holidays, and be good. They clearly weren\u2019t. Skip out!'],
};

/** Total number of lines; the tests print it. */
export const LINE_COUNT = Object.values(SCRIPT).reduce((n, list) => n + list.length, 0);
