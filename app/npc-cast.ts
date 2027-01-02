/**
 * The people of campus: who they are, where they stand and what they say. All of them are invented except Bro, who is
 * a warm nod to the well-liked person at the Cool Spot stall. His lines are ours, not quotes, and he is drawn from
 * nobody's photo.
 */

/**
 * Where Bro stands: behind the Cool Spot counter in COM2 Level 1, outside LT 16 (OSM node 11210351494), as built by
 * campus/soc-biz/com2-hall.ts. If that floor is missing from the bake he waits outside the COM2 entrance instead.
 * After moving him, run `node tools/people-ground.ts`.
 */
export const BRO_AT = { x: -254.68, z: 256.11, y: 26.13, yaw: -1.18, reach: 4.2, fallback: { x: -268.3, z: 246.3 } };

/** People move inside a square of GRID by GRID cells around where they stand (tools/people-ground.ts). */
export const GRID = 64;
export const GRID_CELL = 0.75;

export const WEAR = {
  human: 1,
  plant: 2,
  backpack: 4,
  cap: 8,
  longHair: 16,
  bun: 32,
  glasses: 64,
  trousers: 128,
  coat: 256,
  apron: 512,
  cup: 1024,
  clipboard: 2048,
  flag: 4096,
  model: 8192,
  scoop: 16384,
  skirt: 32768,
  tudung: 65536,
  headband: 131072,
} as const;

export interface Look {
  skin: string;
  hair: string;
  top: string;
  accent: string;
  pants: string;
  shoes: string;
  /** Bag, apron, coat or prop. */
  extra: string;
  wear: number;
  scale?: number;
}

export type Idle = 'stand' | 'serve' | 'dance' | 'jacks' | 'sleep' | 'phone' | 'carry' | 'lookAround' | 'present' | 'plant';

export type Goal =
  | { to: 'place'; name: string; x: number; z: number; within: number }
  | { to: 'npc'; id: string }
  | { to: 'cat'; id: string };

/** A small favour: the giver asks, you go somewhere else on campus, and most givers want to hear about it after. */
export interface Errand {
  goal: Goal;
  ask: readonly string[];
  /** Said by the giver if you come back too early. */
  waiting: readonly string[];
  /** Said by the person you were sent to. */
  there?: readonly string[];
  /** Said by the giver at the end. Without it the errand ends with the person you were sent to. */
  done?: readonly string[];
}

export interface DialogueChoice {
  readonly label: string;
  readonly reply: readonly string[];
  readonly reaction?: 'cheer' | 'wave' | 'hop';
}

export interface PasserChat {
  readonly opener: readonly string[];
  readonly choices: readonly DialogueChoice[];
}

export interface NpcSpec {
  id: string;
  name: string;
  spot: string;
  x: number;
  z: number;
  yaw: number;
  /** Height of the floor for someone indoors, who then keeps exactly to x and z. */
  y?: number;
  /** Where to stand when that floor does not exist. */
  fallback?: { x: number; z: number };
  /** How far away you can talk to them, metres. */
  reach?: number;
  look: Look;
  idle: Idle;
  /** dash: sprints off and jogs back. flee: runs from you a few times. */
  moves?: 'dash' | 'flee';
  /** Walks along with you for a while after this visit (0 is the first). */
  followsAfter?: number;
  /** What each visit sounds like. The last one repeats. */
  visits: readonly (readonly string[])[];
  /** Optional interactive reply choices shown at the end of a visit. */
  choices?: readonly DialogueChoice[];
  errand?: Errand;
  /** Short things called out without a conversation. */
  bark: { notice?: string; idle?: string; bike?: string; bell?: string; fly?: string; jump?: string; bye?: string };
}

const W = WEAR;

export const CAST: readonly NpcSpec[] = [
  {
    id: 'utown-guide',
    name: 'UTown Guide',
    spot: 'UTown Plaza',
    x: -229.0,
    z: -775.5,
    yaw: 1.55,
    reach: 4.2,
    look: { skin: '#e5b892', hair: '#211c1a', top: '#f59e0b', accent: '#1e293b', pants: '#273142', shoes: '#f2f0ea', extra: '#1e3a5f', wear: W.human | W.backpack | W.trousers | W.clipboard },
    idle: 'lookAround',
    visits: [
      ['Welcome to Kent Ridge. Skipped the 8am? Good call—the whole campus is wide open.'],
      ['You’ve been getting around. Have you tried diving off the USC pool board yet?'],
      ['Puffin’s still holding court over by Town Plaza. Everyone stops to pet that dog.'],
    ],
    choices: [
      {
        label: 'Best spots to check out?',
        reply: [
          'Three must-sees: the new 19-storey Valour House courtyard beside USC, the 50m Olympic pool diving board, and the rooftop infinity pool over at SRC.',
          'You can also hit yellow jump ramps or grab a shuttle bus with F if you don’t feel like walking.',
        ],
        reaction: 'wave',
      },
      {
        label: 'Where are the campus cats?',
        reply: [
          'Puffin the campus dog hangs right here in UTown Plaza. The 17 real campus cats are spread across the halls, YIH, Science, and Computing.',
          'Press M anytime to open the map and teleport straight to any zone.',
        ],
        reaction: 'cheer',
      },
      {
        label: 'Any hidden Gold Stars nearby?',
        reply: ['Look right across UTown Town Green—there’s a glowing Gold Star floating above the jump ramp arc. Hit it at full sprint!'],
        reaction: 'hop',
      },
    ],
    errand: {
      goal: { to: 'npc', id: 'valour-cap' },
      ask: ['If you’re heading down Sports Drive, drop by the new Valour House courtyard and say hi to Valour Captain for me.'],
      waiting: ['Valour House is the big 19-storey red-and-white twin tower right next to USC. You can teleport there from the top-left menu too.'],
      there: ['UTown Guide sent you? Nice—welcome to Valour House! Check out the courtyard, or race the Valour Vault circuit right here.'],
      done: ['You made it to Valour House! Word gets around fast on Kent Ridge.'],
    },
    bark: { notice: 'Hey! Need a campus tip?', bike: 'Nice wheels—watch the Town Green ramp!', bell: 'Clear road ahead!', fly: 'Best view in UTown up there!' },
  },
  {
    id: 'valour-cap',
    name: 'Valour Captain',
    spot: 'Valour House',
    x: -158.5,
    z: -437.5,
    yaw: -1.55,
    reach: 4.0,
    look: { skin: '#c89166', hair: '#1d1a19', top: '#b64432', accent: '#f5f2eb', pants: '#1f2937', shoes: '#f4f4f0', extra: '#1f2937', wear: W.human | W.trousers | W.headband },
    idle: 'jacks',
    visits: [
      ['Welcome to Valour House—10 Sports Drive! Nineteen storeys, two wings, and fifty metres from the Olympic pool.'],
      ['Back for another session? The courtyard mini-goal is open if you want to take a few shots.'],
      ['Between the jump ramp outside and the USC diving board next door, nobody here takes the stairs quietly.'],
    ],
    choices: [
      {
        label: 'Tell me about Valour House',
        reply: [
          'NUS’s first sports-themed residence. Two interconnected towers, performance lab downstairs, recovery lounge, and sky terraces every four floors.',
          'Step outside and you’re literally at USC’s front door.',
        ],
        reaction: 'cheer',
      },
      {
        label: 'Give me a challenge',
        reply: [
          'Easy: walk right next door to the USC 50m Olympic pool, hit the springboard, and land a Cannonball. Or kick the soccer ball into our courtyard goal.',
          'If you want a timed run, press E on the gold beacon right here for Valour Vault!',
        ],
        reaction: 'hop',
      },
      {
        label: 'See you around',
        reply: ['Stay fast out there.'],
        reaction: 'wave',
      },
    ],
    bark: { notice: 'Welcome to Valour House!', bike: 'Good cadence! Keep pushing!', bell: 'On your left!', fly: 'Clearing all nineteen storeys?!', jump: 'Big vertical!' },
  },
  {
    id: 'bro',
    name: 'Bro',
    spot: 'Cool Spot, COM2',
    ...BRO_AT,
    look: { skin: '#c99a6b', hair: '#26211f', top: '#2f8fb8', accent: '#ffffff', pants: '#30343d', shoes: '#3b3f47', extra: '#8a5a33', wear: W.human | W.trousers | W.cup },
    idle: 'serve',
    visits: [
      ['Eh, welcome to Cool Spot! Kopi peng, less sweet, right?', 'You never order yet? Ya, I know. Drink first, order later.'],
      ['Kopi peng, less sweet, no straw. And one curry puff, because today got tutorial.'],
      ['Kopi peng, less sweet, no straw, six ice cubes. Seven if the quiz was bad.', '...Okay. Seven.'],
      ['Yours is ready. I started making it when you were still at the bus stop.'],
    ],
    errand: {
      goal: { to: 'npc', id: 'fyp' },
      ask: ['Help me with one thing? Bring this one to FYP Senior at Engineering. Kopi gao, extra gao. Say it’s on me.'],
      waiting: ['FYP Senior is at Engineering, near E3. Look for someone sleeping standing up.'],
      there: ['Kopi? From Bro? I only thought about it. I didn’t even message him.', 'Wah. I can see colours again.'],
    },
    bark: { notice: 'Eh, the usual?', bike: 'Slowly, slowly! The drink will still be cold!', bell: 'Coming, coming!', fly: 'Flying also can. Ice still will melt!' },
  },
  {
    id: 'freshie',
    name: 'Blur Freshie',
    spot: 'Kent Ridge MRT',
    x: 893,
    z: 201,
    yaw: 2.4,
    look: { skin: '#e8b98f', hair: '#1f1a18', top: '#f2b632', accent: '#1f3557', pants: '#5a6d8c', shoes: '#ede9e0', extra: '#c8463c', wear: W.human | W.backpack | W.clipboard },
    idle: 'lookAround',
    followsAfter: 1,
    visits: [
      ['Hello, sorry, is this LT 27? I’ve been looking since orientation.', 'Orientation was in August.'],
      ['I downloaded the campus map already. Very detailed!', 'It’s for NTU.', 'Never mind, I follow you.'],
      ['People ask me for directions now. I send everyone to the MRT. At least it’s somewhere.'],
    ],
    errand: {
      goal: { to: 'place', name: 'LT 27', x: 505.5, z: -84, within: 22 },
      ask: ['Can you check whether LT 27 is real? I’ll wait here. If I move, I’ll be lost in a new place.'],
      waiting: ['LT 27 is at Science, they say. They also say “just follow the signs”.'],
      done: ['It’s real? You saw it? Thank you! Let me check my timetable...', '...LT 17.'],
    },
    bark: { notice: 'Excuse me! Sorry! Hello!', bike: 'Wait, which way is Science?', bell: 'Is that for class?', fly: 'From up there can see LT 27 or not?', bye: 'Okay, I recognise this tree! Bye!' },
  },
  {
    id: 'chope',
    name: 'Chope Champion',
    spot: 'The Deck',
    x: -436,
    z: 211,
    yaw: 0.6,
    look: { skin: '#d9a57a', hair: '#2a1d18', top: '#e4688a', accent: '#fff3e6', pants: '#e9e2d4', shoes: '#c8463c', extra: '#4d7ea8', wear: W.human | W.longHair | W.skirt },
    idle: 'stand',
    visits: [
      ['Sorry, seat taken. You see the tissue packet?', 'Three days already. Nobody dares to touch.'],
      ['Yesterday someone put an umbrella on my table. An umbrella! We are in talks.'],
      ['Day five. I can’t remember what I wanted to eat.'],
    ],
    errand: {
      goal: { to: 'npc', id: 'auntie' },
      ask: ['But the packet looks tired. Can you get a fresh one from Drinks Auntie at Frontier? I’d go myself, but, you know. The seat.'],
      waiting: ['Drinks Auntie is at Frontier, Science side. Go, go. I’m guarding.'],
      there: ['Tissue for the girl at The Deck? My best customer. Never seen her stand up.', 'Take two. One for the table, one for the chair.'],
      done: ['Two packets? Now I can chope the next table also.', 'This is how empires start.'],
    },
    bark: { notice: 'Got people! This seat got people!', bike: 'Don’t blow away my tissue!', bell: 'Ring also no use, seat taken!', fly: 'Up there also cannot chope!' },
  },
  {
    id: 'runner',
    name: 'Bus Runner',
    spot: 'Yusof Ishak House bus stop',
    x: -226,
    z: -251,
    yaw: 1.2,
    look: { skin: '#b57d52', hair: '#1b1716', top: '#3f9c6b', accent: '#f7ebd9', pants: '#2e343f', shoes: '#ff6b35', extra: '#2c3037', wear: W.human | W.backpack },
    idle: 'phone',
    moves: 'dash',
    visits: [
      ['Cannot talk! Bus coming in one minute!', 'Last minute it also said one minute.'],
      ['I’ve chased this bus so many times, the driver knows my shoes.'],
      ['Big discovery today. I walked. I reached before the bus.', 'Don’t tell people. Later the footpath also full.'],
    ],
    bark: { notice: 'Is that the D2? IS THAT THE D2?', idle: 'WAIT! WAIT FOR ME!', bike: 'Can tompang or not?', bell: 'That’s not even a bus...', fly: 'Now THAT is a shortcut!' },
  },
  {
    id: 'auntie',
    name: 'Drinks Auntie',
    spot: 'Frontier',
    x: 438,
    z: 27,
    yaw: 1.2,
    look: { skin: '#dcae84', hair: '#4a4543', top: '#8c5fa8', accent: '#f7ebd9', pants: '#3c3a45', shoes: '#30333a', extra: '#e9d9b8', wear: W.human | W.trousers | W.bun | W.apron | W.cup, scale: 0.94 },
    idle: 'serve',
    visits: [
      ['You eaten or not? No? Stand there. Don’t move.', 'Drink this first, then we talk.'],
      ['You again! Eaten? Ten minutes ago doesn’t count. Eat again.'],
      ['I gave you extra. Don’t tell the queue.', 'The queue is looking at me. Smile and walk away.'],
    ],
    bark: { notice: 'Eaten already or not?', bike: 'Aiyo, slow down! Later the soup spill!', bell: 'Ya ya, next customer!', fly: 'Come down and eat first!' },
  },
  {
    id: 'caipng',
    name: 'Cai Png Uncle',
    spot: 'Techno Edge',
    x: -523,
    z: -161,
    yaw: 0,
    look: { skin: '#c68e60', hair: '#8f8b86', top: '#f0ede4', accent: '#3f6fa8', pants: '#454a55', shoes: '#30333a', extra: '#3f6fa8', wear: W.human | W.trousers | W.apron },
    idle: 'serve',
    visits: [
      ['One meat two veg, $3.80. Wait, let me see your face.', '...Exam ah? $3.'],
      ['Don’t point and say “this one”. Everything here is “this one”.'],
      ['Curry on the rice or at the side?', 'Trick question. Curry everywhere.'],
    ],
    bark: { notice: 'Boss, eat here or takeaway?', bike: 'Wah, delivery so fast!', bell: 'Order number seven!', fly: 'Boss, the queue starts down here!' },
  },
  {
    id: 'fyp',
    name: 'FYP Senior',
    spot: 'Engineering, near E3',
    x: -552,
    z: -341,
    yaw: 2.9,
    look: { skin: '#e0b088', hair: '#231d1b', top: '#6c7078', accent: '#8a8f98', pants: '#3b4a63', shoes: '#ede9e0', extra: '#2c3037', wear: W.human | W.trousers | W.glasses | W.backpack },
    idle: 'sleep',
    visits: [
      ['Shh, it’s still running. Don’t look at the progress bar, it gets shy.', 'I’m okay. I slept in March.'],
      ['My report is called final_FINAL_v9_really. The good one is v6.'],
      ['My supervisor said “interesting”. Is that good? It’s been two weeks.'],
    ],
    bark: { idle: 'zzz... let x be... zzz...', notice: 'zzz... is it Friday...', bike: 'Huh! I’m awake! Chapter three!', bell: 'I SUBMITTED ALREADY! ...oh, a bicycle.', fly: 'Someone is flying. Okay. I should sleep.' },
  },
  {
    id: 'jock',
    name: 'Hall Jock',
    spot: 'Eusoff and Temasek Halls',
    x: -600,
    z: 352,
    yaw: -0.8,
    look: { skin: '#a8703f', hair: '#1a1615', top: '#d8432f', accent: '#ffd84a', pants: '#1f2530', shoes: '#ffd84a', extra: '#ffd84a', wear: W.human | W.headband, scale: 1.06 },
    idle: 'jacks',
    followsAfter: 1,
    visits: [
      ['Eh! You play any sport? Doesn’t matter. You’re in the team.', 'Which team? All. We’re short of people.'],
      ['Race! Winner gets nothing. Ready? Go go go!'],
      ['Monday train, Tuesday train, Wednesday class. Must have rest day.'],
    ],
    bark: { notice: 'New player! NEW PLAYER!', bike: 'Knees up! KNEES UP!', bell: 'That’s the final lap bell! GO!', fly: 'Can you play badminton from there?', jump: 'Good height! Volleyball, Thursday!', bye: 'Good game, good game. Same time tomorrow!' },
  },
  {
    id: 'feeder',
    name: 'Cat Feeder',
    spot: 'Prince George’s Park',
    x: 459,
    z: 571,
    yaw: -0.8,
    look: { skin: '#e3b691', hair: '#59463a', top: '#5f8f7b', accent: '#f3dfc1', pants: '#6b5a4b', shoes: '#ede9e0', extra: '#e8a13c', wear: W.human | W.trousers | W.tudung | W.scoop },
    idle: 'stand',
    visits: [
      ['Shh, Bast is having second breakfast. Bast says there was no first one.'],
      ['I came to drop off one scoop of kibble. That was two years ago.'],
      ['A cat sat on my notes before the final. Best revision I ever did.'],
    ],
    errand: {
      goal: { to: 'cat', id: 'cat-micha' },
      ask: ['Everyone here is fed, but I haven’t seen Micha at Sheares Hall today. Can you go and say hello for me?'],
      waiting: ['Micha is at Sheares Hall. Walk slowly. Cats can tell when you have an agenda.'],
      done: ['Micha purred? Good. Report received.', 'They run this place, you know. We only pay the fees.'],
    },
    bark: { notice: 'Softly, softly! Cat eating!', bike: 'Please brake for cats!', bell: 'Shh! You’ll wake Bast!', fly: 'The pigeons have questions for you!' },
  },
  {
    id: 'guide',
    name: 'Tour Guide',
    spot: 'Town Green',
    x: -330,
    z: -905,
    yaw: 0.4,
    look: { skin: '#8f5b38', hair: '#1c1614', top: '#ef7c00', accent: '#003d7c', pants: '#e2d6bd', shoes: '#7a4a2b', extra: '#ff3d3d', wear: W.human | W.trousers | W.flag | W.cap },
    idle: 'present',
    visits: [
      ['Welcome to UTown! On your left, grass. Planted by the founders, one blade each.', 'On your right, more grass. They had friends.'],
      ['The tall tower has 36 floors, and all of them are Level 1.'],
      ['The shuttle bus is free because the bus thinks it’s a volunteer. Please don’t tell the bus.'],
    ],
    errand: {
      goal: { to: 'npc', id: 'alumni' },
      ask: ['Actually, someone in my group asked for a true fact. I’ve never needed one before. Alumni Uncle at University Hall might have a spare?'],
      waiting: ['Alumni Uncle, University Hall. One true fact. A small one is fine.'],
      there: ['A true fact? Can. This campus is built on a ridge. That’s why it’s called Kent Ridge.', 'Also why my knees are like that.'],
      done: ['“Built on a ridge.” Wonderful. Everybody, gather round!', 'This campus was built on a fridge.'],
    },
    bark: { notice: 'Stay with the group, please!', idle: 'And here we have... a tree!', bike: 'And there goes our founder!', bell: 'That bell is 900 years old!', fly: 'Above us, the Faculty of Birds!' },
  },
  {
    id: 'alumni',
    name: 'Alumni Uncle',
    spot: 'University Hall',
    x: 184,
    z: -106,
    yaw: 0.9,
    look: { skin: '#cf9d72', hair: '#b9b5ae', top: '#7a9cc6', accent: '#ffffff', pants: '#8a7a5f', shoes: '#5b3a24', extra: '#8a5a33', wear: W.human | W.trousers | W.glasses },
    idle: 'stand',
    visits: [
      ['Class of ’98. I just came back to return one library book.', 'The fine is bigger than my first pay.'],
      ['Last time where got bus app? We stood there and we believed.'],
      ['I could go home any time. But the chicken rice is right there, you see.'],
    ],
    bark: { notice: 'Last time this whole place was hill!', bike: 'I had the same bicycle! Only heavier!', bell: 'Last time we just shouted!', fly: 'Last time we took the stairs!' },
  },
  {
    id: 'oops',
    name: 'Dr Oops',
    spot: 'Block S16, Science',
    x: 424,
    z: -47,
    yaw: 0.3,
    look: { skin: '#e6bd98', hair: '#6b4a34', top: '#7fb7a5', accent: '#334', pants: '#454a55', shoes: '#30333a', extra: '#f4f4f0', wear: W.human | W.trousers | W.coat | W.glasses | W.bun },
    idle: 'lookAround',
    visits: [
      ['You didn’t see anything. But if you did, was it green? This tall? Walking?', 'I gave a plant some coffee. For science.'],
      ['We have agreed on decaf.'],
      ['It applied for exchange. Its grades are better than mine.'],
    ],
    errand: {
      goal: { to: 'npc', id: 'plant' },
      ask: ['It likes quiet places and very old things. Could you look outside the natural history museum? Be nice to it, it’s only nine days old.'],
      waiting: ['Try the natural history museum. Look for a plant that’s trying too hard.'],
      there: ['*It was pretending to be an exhibit. It was doing quite well.*', '*You tell it Dr Oops misses it. It droops, then packs up its leaves.*'],
      done: ['You found it! And it bought me something from the museum shop!', 'The paper will be called “Coffee Makes Plants Leave”. You’re second author. It’s first.'],
    },
    bark: { notice: 'Did it come this way?', bike: 'Don’t step on anything leafy!', bell: 'Is that the lab alarm?', fly: 'Can you see something green? Greener than that?' },
  },
  {
    id: 'plant',
    name: 'The Experiment',
    spot: 'Natural history museum',
    x: -292,
    z: -497,
    yaw: 0.2,
    look: { skin: '#5d9c45', hair: '#7cc257', top: '#b5623c', accent: '#8d4527', pants: '#4a3a2c', shoes: '#4a3a2c', extra: '#ffd84a', wear: W.plant, scale: 0.62 },
    idle: 'plant',
    moves: 'flee',
    visits: [
      ['*It stands very still. It is a plant. Plants don’t have knees.*', '*This one has knees.*'],
      ['*It gives you a leaf. You feel you should have brought something.*'],
      ['*It smells of kopi and ambition.*'],
    ],
    bark: { notice: '*rustle*', bike: '*panicked rustle*', bell: '*ding?*', fly: '*points at you with a leaf*' },
  },
  {
    id: 'shush',
    name: 'Quiet Floor Captain',
    spot: 'Central Library',
    x: -409,
    z: -12,
    yaw: -1.2,
    look: { skin: '#d6a27a', hair: '#2c2422', top: '#39415a', accent: '#c9b27a', pants: '#2c3037', shoes: '#30333a', extra: '#4d5a7a', wear: W.human | W.trousers | W.glasses | W.longHair | W.clipboard },
    idle: 'stand',
    visits: [
      ['Shhh.', 'Yes, we’re outdoors. I’m warming up.'],
      ['Yesterday someone ate chips on the quiet floor. One chip at a time. Forty minutes.', 'I respect the discipline.'],
      ['You’ve been very quiet today. I’m proud of you. Don’t reply, you’ll spoil it.'],
    ],
    bark: { notice: 'Shhh.', bike: 'Your wheels. Too loud.', bell: 'SHHHHHHH!', fly: 'Lovely. No footsteps.', jump: 'Land softly, please.' },
  },
  {
    id: 'dancer',
    name: 'Dance Captain',
    spot: 'University Cultural Centre',
    x: -500,
    z: -512,
    yaw: 0.8,
    look: { skin: '#b98258', hair: '#241a26', top: '#20242e', accent: '#e84393', pants: '#5b4b8a', shoes: '#ffffff', extra: '#e84393', wear: W.human | W.trousers | W.longHair | W.cap },
    idle: 'dance',
    visits: [
      ['Five, six, seven, eight! You’re breathing on beat. Stand here, you’re centre.'],
      ['We practise in front of the glass doors. When people walk out, we just add them in.'],
      ['Showcase is tonight! No, tomorrow! No, we changed the song. Again from the top!'],
    ],
    bark: { notice: 'You! Join! Back row!', bike: 'Hold that line! Beautiful!', bell: 'Yes! Keep that tempo!', fly: 'Who taught you that jump?', jump: 'YES! Again! With feeling!' },
  },
  {
    id: 'model',
    name: 'Model Maker',
    spot: 'SDE4',
    x: -640,
    z: -140,
    yaw: -0.4,
    look: { skin: '#efc6a2', hair: '#3a2b24', top: '#d9d5cb', accent: '#ff6b35', pants: '#2c3037', shoes: '#ede9e0', extra: '#dfc79a', wear: W.human | W.trousers | W.model | W.bun },
    idle: 'carry',
    visits: [
      ['Stop there. Breathe the other way. This is fourteen hours of balsa wood.', 'It’s a pavilion. From behind it’s a shoe rack.'],
      ['The crit went well! They asked “is this finished?” in a very kind voice.'],
      ['I sneezed. We don’t have a second floor any more. Honestly, better.'],
    ],
    errand: {
      goal: { to: 'npc', id: 'shush' },
      ask: ['One tree fell off. The Quiet Floor Captain at Central Library has glue. Can you ask? Quietly?'],
      waiting: ['Glue, from Central Library. I’d go, but I haven’t put this down since Sunday.'],
      there: ['*whispers* Glue for a very small tree? Take it. It’s the silent kind.'],
      done: ['Perfect. See the tiny person at the door? That’s you. Scale 1 to 200.', 'I gave you good hair.'],
    },
    bark: { notice: 'Careful! Fragile! Me also!', bike: 'WIND! WIND! WIND!', bell: 'Don’t! It resonates!', fly: 'NO DOWNDRAFT PLEASE!', jump: 'Please don’t shake the floor!' },
  },
];

/** Default interactive reply choices appended for residents without custom choices. */
export const DEFAULT_RESIDENT_CHOICES: readonly DialogueChoice[] = [
  {
    label: 'Any campus tips?',
    reply: [
      'Try diving into the USC 50m pool or the UTown SRC rooftop infinity pool—you can swim laps and leap right back onto the deck.',
      'And press X anytime to morph into a campus cat or chicken.',
    ],
    reaction: 'wave',
  },
  {
    label: 'How’s the semester going?',
    reply: ['Honestly? Surviving on iced coffee, shuttle buses, and pure optimism.'],
    reaction: 'hop',
  },
  {
    label: 'Catch you later',
    reply: ['Take it easy out there.'],
    reaction: 'wave',
  },
];

/** Interactive multi-choice conversations when chatting with any passing student on campus. */
export const PASSER_CHATS: readonly PasserChat[] = [
  {
    opener: ['Tell me honestly—is an 8am lecture legally enforceable if it’s recorded?'],
    choices: [
      { label: 'Skip it and hit the pool', reply: ['That is the exact peer pressure I needed. USC Olympic pool it is.'], reaction: 'cheer' },
      { label: 'Only if there’s attendance', reply: ['Fair point. I’ll walk slowly and hope the projector breaks.'], reaction: 'wave' },
      { label: 'Any tips around here?', reply: ['Keep an eye out for spinning Gold Stars—some are floating right above the yellow jump ramps.'], reaction: 'hop' },
    ],
  },
  {
    opener: ['I’ve been waiting for the D1 so long I think I aged a full semester.'],
    choices: [
      { label: 'Just drive the next bus (F)', reply: ['Bold strategy. Campus Security is going to have thoughts about that.'], reaction: 'hop' },
      { label: 'Faster to bike (B)', reply: ['Until you hit the hill up to Central Library. Respect the calves though.'], reaction: 'wave' },
      { label: 'Got any shortcuts?', reply: ['Grab an energy drink from a campus vending machine—instant sprint boost across the quad.'], reaction: 'cheer' },
    ],
  },
  {
    opener: ['Have you walked past Valour House yet? Nineteen storeys right next to USC.'],
    choices: [
      { label: 'Checked it out already', reply: ['Right? The twin wings look huge from Kent Ridge roundabout.'], reaction: 'cheer' },
      { label: 'Heading there now', reply: ['Say hi to Valour Captain in the courtyard—and try scoring a goal with the soccer ball there.'], reaction: 'wave' },
    ],
  },
  {
    opener: ['Quick question: best lunch spot on campus right now—UTown, The Deck, or Frontier?'],
    choices: [
      { label: 'UTown food court', reply: ['Classic choice. Just watch out for the noon crowd rush.'], reaction: 'wave' },
      { label: 'The Deck at FASS', reply: ['Solid. Plus you can say hi to the tissue-packet chope champion over there.'], reaction: 'cheer' },
      { label: 'Vending machine energy drink', reply: ['Peak finals-week nutrition. At least it gives you a speed boost.'], reaction: 'hop' },
    ],
  },
  {
    opener: ['Did you know you can actually swim in the SRC rooftop infinity pool over at UTown?'],
    choices: [
      { label: 'No way, going now', reply: ['There’s even a springboard right on the deck edge. Press Space to leap back out!'], reaction: 'cheer' },
      { label: 'I prefer the 50m at USC', reply: ['Respect. Try doing a full lap—there’s a beach ball floating in the lanes too.'], reaction: 'wave' },
    ],
  },
  {
    opener: ['I just saw someone morph into a chicken and glide off a roof. Nobody even blinked.'],
    choices: [
      { label: 'Totally normal Tuesday', reply: ['Kent Ridge wildlife really runs this place.'], reaction: 'wave' },
      { label: 'Watch this (press X)', reply: ['Wait—don’t tell me you can do it too?!'], reaction: 'hop' },
    ],
  },
  {
    opener: ['Careful by the plaza hydrants—someone popped one earlier and launched ten metres straight up.'],
    choices: [
      { label: 'Sounds like a feature', reply: ['Free vertical transit. Just stick the landing.'], reaction: 'cheer' },
      { label: 'I’ll steer clear', reply: ['Smart. Stick to the yellow jump ramps—way more predictable.'], reaction: 'wave' },
    ],
  },
  {
    opener: ['Have you met Puffin over at UTown Plaza? Best resident on campus, zero debate.'],
    choices: [
      { label: 'Petted Puffin already', reply: ['Instant mood boost. Now you just need the other seventeen campus cats!'], reaction: 'cheer' },
      { label: 'Going to find Puffin', reply: ['Right outside the UTown bus bay. You literally can’t miss the wagging tail.'], reaction: 'wave' },
    ],
  },
  {
    opener: ['Every time I plan a quiet study walk, I end up kicking a beach ball across Town Green.'],
    choices: [
      { label: 'Score a goal on the green', reply: ['There’s a mini-goal set up right on the lawn. Top corner for extra points!'], reaction: 'hop' },
      { label: 'Take a bench break', reply: ['Honestly, sitting on a bench overlooking the plaza is undefeated.'], reaction: 'wave' },
    ],
  },
  {
    opener: ['Rumour has it there’s a plant with knees wandering around the Natural History Museum.'],
    choices: [
      { label: 'Sounds like Dr Oops', reply: ['Always Science faculty. Go ask Dr Oops at Block S16 if you want the full story.'], reaction: 'wave' },
      { label: 'I’ll go check it out', reply: ['If it rustles and runs away from you, that’s definitely the one.'], reaction: 'cheer' },
    ],
  },
];

/** Reactive interactive chats when talking to a student while morphed as a Cat or Chicken! */
export const ANIMAL_CHATS: Record<'cat' | 'chicken', readonly PasserChat[]> = {
  cat: [
    {
      opener: ['Hold on—are you one of the UTown cats? You look way too confident.'],
      choices: [
        { label: '*Meow politely*', reply: ['Okay fine, you win. Best cat on Kent Ridge.'], reaction: 'cheer' },
        { label: '*Demand treats*', reply: ['I only have half a granola bar, please don’t judge me.'], reaction: 'wave' },
      ],
    },
    {
      opener: ['Wait a second... did this orange cat just walk up and start a conversation?'],
      choices: [
        { label: '*Purr loudly*', reply: ['Honestly, still makes more sense than my group project chat.'], reaction: 'cheer' },
        { label: '*Sprint away*', reply: ['Whoa—look at those zoomies!'], reaction: 'hop' },
      ],
    },
  ],
  chicken: [
    {
      opener: ['Excuse me, Mr. Junglefowl—do you have a student ID for this walkway?'],
      choices: [
        { label: '*Confident cluck*', reply: ['Fair enough. You’ve been on this campus longer than any of us.'], reaction: 'wave' },
        { label: '*Flap wings proudly*', reply: ['Alright, alright—the plaza is all yours!'], reaction: 'hop' },
      ],
    },
    {
      opener: ['The UTown rooster is making direct eye contact with me. Should I be worried?'],
      choices: [
        { label: '*Friendly bob*', reply: ['Whew. Thought I was about to lose my lunch.'], reaction: 'cheer' },
        { label: '*Assert campus dominance*', reply: ['Message received. Yielding the right of way!'], reaction: 'wave' },
      ],
    },
  ],
};

/** What passers-by call out. */
export const CROWD_BARKS = {
  bike: ['Whoa, fast!', 'Watch the corner!', 'Nice bike!'],
  bell: ['Ring ring!', 'Coming through!', 'All yours!'],
  fly: ['Is that person flying?!', 'Look up!', 'Must be an Engineering project.'],
  bump: ['Oops, my bad!', 'Excuse me!', 'You first.'],
} as const;
