/**
 * NUS game content: named characters, their dialogue trees, and quests.
 * Coordinates are world metres from public/data/world.json (x east, z south),
 * picked to stand just outside real building footprints.
 */
import type { PlayerAppearance } from '../types';
import type { DialogueTree } from './dialogue';
import type { QuestDef } from './quests';

export type NpcProp = 'cap' | 'apron' | 'glasses' | 'camera' | 'lanyard' | 'tote';

export interface NamedNpcDef {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  /** Facing yaw in radians when idle */
  yaw: number;
  /** Default chat node */
  root: string;
  look: Partial<PlayerAppearance>;
  props?: { kind: NpcProp; color?: string }[];
  noBackpack?: boolean;
  /** Where this NPC stands once a quest is done (e.g. escorted somewhere) */
  movesAfter?: { quest: string; x: number; z: number; yaw: number };
}

export const NAMED_NPCS: NamedNpcDef[] = [
  {
    id: 'mei',
    name: 'Auntie Mei',
    role: 'Chicken Rice Stall · Techno Edge',
    x: -519,
    z: -158,
    yaw: 1.2,
    root: 'mei.root',
    look: { skin: '#e8be9e', hair: '#2b2622', hairStyle: 2, top: '#c8553d', topStyle: 'polo', pants: '#232833', shoes: '#1c1e24' },
    props: [{ kind: 'apron', color: '#f3efe6' }],
    noBackpack: true,
  },
  {
    id: 'rosie',
    name: 'Auntie Rosie',
    role: 'Drinks Stall · The Deck',
    x: -412,
    z: 212,
    yaw: -1.6,
    root: 'rosie.root',
    look: { skin: '#d4a076', hair: '#3a3a3a', hairStyle: 3, top: '#2f6f8f', topStyle: 'tee', pants: '#37455e' },
    props: [{ kind: 'apron', color: '#8a3324' }],
    noBackpack: true,
  },
  {
    id: 'seng',
    name: 'Uncle Seng',
    role: 'Mala Stall · Frontier',
    x: 437.5,
    z: 15.4,
    yaw: 0.6,
    root: 'seng.root',
    look: { skin: '#d4a076', hair: '#4a4a4a', hairStyle: 4, top: '#f3efe6', topStyle: 'tee', pants: '#6b5e4c' },
    props: [{ kind: 'apron', color: '#b83a2d' }],
    noBackpack: true,
  },
  {
    id: 'ravi',
    name: 'Uncle Ravi',
    role: 'Campus Security · UTown',
    x: -210.5,
    z: -775.4,
    yaw: 2.4,
    root: 'ravi.root',
    look: { skin: '#8d5a3b', hair: '#191614', hairStyle: 4, top: '#e9e4d8', topStyle: 'polo', pants: '#232833', shoes: '#1c1e24' },
    props: [{ kind: 'cap', color: '#1d2a44' }, { kind: 'lanyard' }],
    noBackpack: true,
  },
  {
    id: 'tan',
    name: 'Prof Tan',
    role: 'Lecturer · School of Computing',
    x: -267.7,
    z: 164.9,
    yaw: 2.2,
    root: 'tan.root',
    look: { skin: '#e8be9e', hair: '#5a5a5a', hairStyle: 1, top: '#9fb3c8', topStyle: 'polo', pants: '#3b3f48', shoes: '#4a3526' },
    props: [{ kind: 'glasses' }],
    noBackpack: true,
  },
  {
    id: 'sarah',
    name: 'Sarah',
    role: 'Year 4 Senior · Central Library',
    x: -343.4,
    z: 8.9,
    yaw: 0.3,
    root: 'sarah.root',
    look: { skin: '#f6d7c3', hair: '#31231b', hairStyle: 3, top: '#003D7C', topStyle: 'hoodie', pants: '#37455e' },
    props: [{ kind: 'tote', color: '#EF7C00' }],
  },
  {
    id: 'lim',
    name: 'Uncle Lim',
    role: 'ISB Bus Captain · Kent Ridge MRT',
    x: 879.8,
    z: 199.5,
    yaw: -1.8,
    root: 'lim.root',
    look: { skin: '#d4a076', hair: '#4a4a4a', hairStyle: 0, top: '#dfe7f0', topStyle: 'polo', pants: '#232833', shoes: '#1c1e24' },
    props: [{ kind: 'cap', color: '#003D7C' }],
    noBackpack: true,
  },
  {
    id: 'lukas',
    name: 'Lukas',
    role: 'Exchange Student · TU Munich',
    x: -350,
    z: -905,
    yaw: 0.9,
    root: 'lukas.root',
    look: { skin: '#f6d7c3', hair: '#b08d57', hairStyle: 1, top: '#2e7d5b', topStyle: 'tee', pants: '#6b5e4c', backpack: '#c85a17' },
    movesAfter: { quest: 'lost-exchange', x: 503, z: -24, yaw: 3.1 },
  },
  {
    id: 'junhao',
    name: 'Jun Hao',
    role: 'Freshie · Year 1 Computing',
    x: -362.7,
    z: -1011.9,
    yaw: 2.8,
    root: 'junhao.root',
    look: { skin: '#e8be9e', hair: '#191614', hairStyle: 0, top: '#EF7C00', topStyle: 'tee', pants: '#232833', backpack: '#1f2430' },
  },
  {
    id: 'priya',
    name: 'Priya',
    role: 'Resident · Tembusu College',
    x: -300,
    z: -1025,
    yaw: 0.2,
    root: 'priya.root',
    look: { skin: '#8d5a3b', hair: '#191614', hairStyle: 3, top: '#2a7a6f', topStyle: 'hoodie', pants: '#37455e' },
  },
  {
    id: 'marcus',
    name: 'Marcus',
    role: 'Hall Senior · Kent Ridge Hall',
    x: -200,
    z: 560,
    yaw: 1.0,
    root: 'marcus.root',
    look: { skin: '#d4a076', hair: '#191614', hairStyle: 4, top: '#7a1f2b', topStyle: 'tee', pants: '#232833', shoes: '#f2f0eb' },
    noBackpack: true,
  },
  {
    id: 'farah',
    name: 'Ms Farah',
    role: 'Guide · NUS Museum, UCC',
    x: -470,
    z: -533,
    yaw: -0.4,
    root: 'farah.root',
    look: { skin: '#d4a076', hair: '#3b2a22', hairStyle: 2, top: '#5b4b8a', topStyle: 'polo', pants: '#232833' },
    props: [{ kind: 'lanyard' }, { kind: 'glasses' }],
    noBackpack: true,
  },
  {
    id: 'daniel',
    name: 'Daniel',
    role: 'Photographer · Kent Ridge',
    x: 31,
    z: 95,
    yaw: 2.6,
    root: 'daniel.root',
    look: { skin: '#e8be9e', hair: '#31231b', hairStyle: 1, top: '#1f2430', topStyle: 'tee', pants: '#6b5e4c' },
    props: [{ kind: 'camera' }],
  },
  {
    id: 'hafiz',
    name: 'Coach Hafiz',
    role: 'University Sports Centre',
    x: -67,
    z: -378,
    yaw: 0,
    root: 'hafiz.root',
    look: { skin: '#a8714c', hair: '#191614', hairStyle: 4, top: '#EF7C00', topStyle: 'polo', pants: '#1f2430', shoes: '#f2f0eb' },
    props: [{ kind: 'cap', color: '#1f2430' }],
    noBackpack: true,
  },
  {
    id: 'wenxin',
    name: 'Wen Xin',
    role: 'NUSSU Volunteer · Yusof Ishak House',
    x: -163.5,
    z: -243.2,
    yaw: -2.6,
    root: 'wenxin.root',
    look: { skin: '#f6d7c3', hair: '#191614', hairStyle: 2, top: '#f3efe6', topStyle: 'tee', pants: '#37455e' },
    props: [{ kind: 'lanyard' }],
  },
];

// -----------------------------------------------------------------------------
// Quests
// -----------------------------------------------------------------------------
export const QUESTS: QuestDef[] = [
  {
    id: 'lost-exchange',
    title: 'Lost Exchange Student',
    giver: 'lukas',
    giverPlace: 'UTown Town Green',
    blurb: 'Lukas from Munich has a lecture at LT27 and no idea where Science is. Lead the way — he will follow you, bus rides included.',
    reward: 'One kopi, owed in German',
    offer: 'lukas.offer',
    remind: 'lukas.remind',
    objectives: [
      { kind: 'escort', label: 'Guide Lukas to LT27 (Science)', npc: 'lukas', place: 'LT27', x: 500, z: -28, radius: 24 },
    ],
    finale: { npc: 'lukas', node: 'lukas.arrived' },
  },
  {
    id: 'cs2040-lab',
    title: 'Find COM1 for CS2040S',
    giver: 'junhao',
    giverPlace: 'UTown, by the ERC',
    blurb: 'Jun Hao is a Year 1 with a CS2040S lab in fifteen minutes. He thought UTown was near COM1. It is not.',
    reward: 'A freshie who owes you forever',
    offer: 'junhao.offer',
    remind: 'junhao.remind',
    objectives: [
      { kind: 'goto', label: 'Head to COM1, School of Computing', place: 'COM1', x: -286, z: 178, radius: 28 },
      { kind: 'talk', label: 'Ask Prof Tan where the lab is', npc: 'tan', node: 'tan.lab' },
    ],
  },
  {
    id: 'chope-clb',
    title: 'Chope a Seat at CLB',
    giver: 'sarah',
    giverPlace: 'Central Library',
    blurb: 'Group project at 3pm and Central Library is filling up. Get a tissue packet from Auntie Rosie, then chope a table.',
    reward: 'Bubble tea, full sugar',
    offer: 'sarah.offer',
    remind: 'sarah.remind',
    objectives: [
      { kind: 'talk', label: 'Get a tissue packet from Auntie Rosie at The Deck', npc: 'rosie', node: 'rosie.tissue' },
      { kind: 'goto', label: 'Chope a table at Central Library', place: 'Central Library', x: -367, z: -11, radius: 26 },
      { kind: 'talk', label: 'Tell Sarah the table is choped', npc: 'sarah', node: 'sarah.chope_done' },
    ],
  },
  {
    id: 'supper-run',
    title: 'Supper Run to Techno Edge',
    giver: 'marcus',
    giverPlace: 'Kent Ridge Hall',
    blurb: 'Block meeting just ended and the whole floor is starving. Auntie Mei already knows the order: ten chicken rice.',
    reward: 'Honorary Kent Ridge Hall resident',
    offer: 'marcus.offer',
    remind: 'marcus.remind',
    objectives: [
      { kind: 'talk', label: 'Collect the order from Auntie Mei at Techno Edge', npc: 'mei', node: 'mei.supper' },
      { kind: 'talk', label: 'Bring supper back to Marcus at Kent Ridge Hall', npc: 'marcus', node: 'marcus.supper_done' },
    ],
  },
  {
    id: 'catch-d2',
    title: 'Catch the D2',
    giver: 'lim',
    giverPlace: 'Kent Ridge MRT bus stop',
    blurb: 'Uncle Lim says every NUS student must master the ISB. Board a D2, ride it properly, and get off at University Town.',
    reward: 'ISB rider certified',
    offer: 'lim.offer',
    remind: 'lim.remind',
    objectives: [
      { kind: 'ride', label: 'Board a D2 and ride it', routes: ['D2'], meters: 300 },
      { kind: 'goto', label: 'Alight at University Town', place: 'UTown bus stop', x: -206, z: -783, radius: 45, onFoot: true },
    ],
  },
  {
    id: 'kr-sunset',
    title: 'Kent Ridge Sunset',
    giver: 'priya',
    giverPlace: 'Tembusu College',
    blurb: 'The RC photo competition theme is "Kent Ridge Sunset". Climb to the top of the ridge and find Daniel with his camera.',
    reward: 'RC-famous (in the background of a photo)',
    offer: 'priya.offer',
    remind: 'priya.remind',
    objectives: [
      { kind: 'goto', label: 'Climb to the top of Kent Ridge', place: 'Kent Ridge summit', x: 27, z: 98, radius: 22 },
      { kind: 'talk', label: 'Find Daniel and his camera', npc: 'daniel', node: 'daniel.sunset' },
    ],
  },
  {
    id: 'prof-thumbdrive',
    title: "Return the Prof's Thumbdrive",
    giver: 'tan',
    giverPlace: 'outside COM1',
    blurb: 'Prof Tan left a thumbdrive labelled CS2040S FINAL somewhere in UTown. Uncle Ravi runs the lost and found. Do not peek.',
    reward: 'Prof Tan remembers your name (in a good way)',
    requires: ['cs2040-lab'],
    offer: 'tan.offer',
    remind: 'tan.thumb_remind',
    objectives: [
      { kind: 'talk', label: 'Ask Uncle Ravi at UTown security', npc: 'ravi', node: 'ravi.thumbdrive' },
      { kind: 'talk', label: 'Return the thumbdrive to Prof Tan at COM1', npc: 'tan', node: 'tan.thumb_done' },
    ],
  },
  {
    id: 'museum-trail',
    title: 'Museum Trail',
    giver: 'farah',
    giverPlace: 'NUS Museum, UCC',
    blurb: 'Ms Farah has a short heritage walk: the dinosaurs at the natural history museum, then Yusof Ishak House, then back to her.',
    reward: 'One fun fact, guaranteed',
    offer: 'farah.offer',
    remind: 'farah.remind',
    objectives: [
      { kind: 'goto', label: 'Visit the Lee Kong Chian Natural History Museum', place: 'LKC Natural History Museum', x: -317, z: -544, radius: 28 },
      { kind: 'goto', label: 'Visit Yusof Ishak House', place: 'Yusof Ishak House', x: -170, z: -211, radius: 26 },
      { kind: 'talk', label: 'Report back to Ms Farah at UCC', npc: 'farah', node: 'farah.trail_done' },
    ],
  },
  {
    id: 'makan-tour',
    title: 'Makan Tour',
    giver: 'mei',
    giverPlace: 'Techno Edge',
    blurb: 'Auntie Mei thinks you only ever eat at one canteen. Try three different ones, then come back and tell her which is best.',
    reward: 'Extra egg, forever',
    offer: 'mei.offer',
    remind: 'mei.remind',
    objectives: [
      { kind: 'canteens', label: 'Eat at three other canteens', count: 3, exclude: ['techno-edge'] },
      { kind: 'talk', label: 'Report back to Auntie Mei at Techno Edge', npc: 'mei', node: 'mei.tour_done' },
    ],
  },
];

// -----------------------------------------------------------------------------
// Dialogue
// -----------------------------------------------------------------------------
export const DIALOGUE: DialogueTree = {
  // ---------------- Auntie Mei · Techno Edge ----------------
  'mei.root': {
    text: 'Eh {player}! Chicken rice? Roasted or steamed? Auntie give you extra cucumber, don\'t tell people ah.',
    choices: [
      { text: 'Roasted, extra chilli!', next: 'mei.chilli' },
      { text: "What's good at Techno Edge?", next: 'mei.te' },
      { text: 'Just looking, Auntie.' },
    ],
  },
  'mei.chilli': {
    text: 'Wah, can take spicy ah? Last week one engineering boy take three scoop, then cry in front of the drink stall. Here, four-twenty. PayNow or cash?',
    choices: [
      { text: 'PayNow can?', next: 'mei.paynow' },
      { text: 'Cash, Auntie. Exact change.' },
    ],
  },
  'mei.paynow': {
    text: "Can can. Scan the QR, show Auntie the screen. Don't show me your GPA ah, Auntie don't need to know.",
    choices: [{ text: 'Thanks Auntie!' }, { text: "Haha, I don't want to know either." }],
  },
  'mei.te': {
    text: 'Techno Edge got everything — chicken rice, mala, Western, Indian. Open late some more, that\'s why the engineering students camp here until the cleaner chase them out.',
    choices: [
      { text: 'Any tips for a newbie?', next: 'mei.tip' },
      { text: 'Shiok. See you later!' },
    ],
  },
  'mei.tip': {
    text: "Lunch time twelve to one is war zone. Come eleven-thirty or after one-thirty. And if you see tissue packet on the table, that one choped already. Don't sit, later kena stare.",
    choices: [
      { text: 'Noted, Auntie.' },
      { text: "What if it's a lanyard?", next: 'mei.lanyard' },
    ],
  },
  'mei.lanyard': {
    text: 'Lanyard is even more serious. Lanyard means confirm coming back. Umbrella also can. Laptop... aiyo, please don\'t leave laptop. That one Auntie worry for you.',
    choices: [{ text: 'Okay Auntie, take care!' }, { text: 'Auntie, you are very wise.' }],
  },
  'mei.offer': {
    text: 'Eh, you look like you only eat at one canteen ah? NUS got so many! Go try three different canteens, then come tell Auntie which one is best. Must say Techno Edge hor.',
    choices: [
      { text: 'Makan tour? Can!', start: 'makan-tour', next: 'mei.offer_yes' },
      { text: 'Later lah, Auntie.', next: 'mei.root' },
    ],
  },
  'mei.offer_yes': {
    text: "Good! The Deck, Frontier, Fine Food, Flavours, The Terrace... any three. Walk, take ISB, up to you. But don't fly over the AYE ah, dangerous.",
    choices: [
      { text: 'Okay bye Auntie!' },
      { text: 'Got discount after?', next: 'mei.discount' },
    ],
  },
  'mei.discount': {
    text: 'Discount no have. Auntie give you extra egg. Same thing.',
    choices: [{ text: 'Deal.' }, { text: 'Shiok.' }],
  },
  'mei.remind': {
    text: 'How many canteen already? Three only! Not thirty. Go go go.',
    choices: [
      { text: 'On the way!' },
      { text: 'Which ones are near?', next: 'mei.near' },
    ],
  },
  'mei.near': {
    text: 'From here, The Deck at FASS lor. Or go UTown for Fine Food and Flavours. Frontier at Science quite far — take the A2 or D2.',
    choices: [{ text: 'Thanks Auntie!' }, { text: "I'll just run." }],
  },
  'mei.tour_done': {
    text: 'So? Three canteens already? Tell Auntie honestly — which one is the best?',
    choices: [
      { text: 'Techno Edge, obviously.', next: 'mei.tour_best' },
      { text: 'Honestly... the mala at Flavours.', next: 'mei.tour_honest' },
    ],
  },
  'mei.tour_best': {
    text: 'Correct answer! Smart student, sure get good grade. From today, your chicken rice got extra egg. Permanent.',
    choices: [{ text: 'Shiok!' }, { text: 'Thank you Auntie!' }],
  },
  'mei.tour_honest': {
    text: 'Aiyo, honest some more. Okay lah, Auntie respect. Mala is nice. But tomorrow you come back eat chicken rice, okay? Extra egg still can.',
    choices: [{ text: 'Promise, Auntie.' }, { text: 'Extra egg, deal.' }],
  },
  'mei.supper': {
    text: 'Supper for Kent Ridge Hall again ah? Ten packet chicken rice. Three no chilli, one no rice — no rice means what, just chicken ah? Okay lah. Here, all packed already.',
    choices: [
      { text: "Thank you Auntie, you're a lifesaver!" },
      { text: "The no-rice one is for the guy who's cutting.", next: 'mei.cut' },
    ],
  },
  'mei.cut': {
    text: 'Cutting? Go gym at USC, then come eat chicken. Very smart. Go, go, before the rice cold.',
    choices: [{ text: 'Bye Auntie!' }, { text: "I'll tell him you said so." }],
  },

  // ---------------- Auntie Rosie · The Deck ----------------
  'rosie.root': {
    text: 'Kopi, teh, Milo dinosaur? Aiya, you look like you need kopi. Got nine a.m. lecture ah?',
    choices: [
      { text: 'Kopi-O siew dai, please.', next: 'rosie.kopi' },
      { text: 'How do you remember everyone\'s order?', next: 'rosie.memory' },
      { text: 'Just passing by!' },
    ],
  },
  'rosie.kopi': {
    text: 'Kopi-O siew dai, coming. Less sugar, very healthy. Then you go eat three kaya toast — cancel out already.',
    choices: [
      { text: 'Haha, balance.' },
      { text: "Auntie, what's a Milo dinosaur?", next: 'rosie.milo' },
    ],
  },
  'rosie.milo': {
    text: 'Iced Milo with one whole mountain of Milo powder on top. Exam period I sell until no more powder. Dinosaur because very big lah, not real dinosaur. Real one go museum see.',
    choices: [
      { text: 'Next time!' },
      { text: 'The museum got dinosaurs?', next: 'rosie.museum' },
    ],
  },
  'rosie.museum': {
    text: 'Lee Kong Chian Natural History Museum, near UCC. Three big long-neck dinosaur bones. My grandson say very nice.',
    choices: [{ text: "I'll go see!" }, { text: 'Thanks Auntie.' }],
  },
  'rosie.memory': {
    text: 'Twenty years at The Deck already. FASS students same face every day, only the hair colour change. You also I remember — iced lemon tea, right?',
    choices: [
      { text: '...How did you know?', next: 'rosie.know' },
      { text: "Wrong, but I'll take one." },
    ],
  },
  'rosie.know': {
    text: "Auntie know everything. Also know you haven't started your essay.",
    choices: [{ text: 'Bye Auntie!' }, { text: "That's a personal attack." }],
  },
  'rosie.tissue': {
    text: 'Sarah send you ah? Want tissue to chope. Here, one packet, Auntie\'s own. Remember: tissue on the table, chair push in, then nobody dare to sit. Library same rule.',
    choices: [
      { text: 'Thanks Auntie!' },
      { text: 'Is this legally binding?', next: 'rosie.legal' },
    ],
  },
  'rosie.legal': {
    text: 'More binding than your tutorial attendance. Go lah.',
    choices: [{ text: 'Going!' }, { text: 'Okay okay.' }],
  },

  // ---------------- Uncle Seng · Frontier ----------------
  'seng.root': {
    text: "Mala xiang guo! Choose ingredients, weigh, then tell me spicy level. Small, medium, or 'I got finals tomorrow'?",
    choices: [
      { text: 'Medium can already.', next: 'seng.medium' },
      { text: "What's the most popular?", next: 'seng.pop' },
      { text: 'Just looking, Uncle.' },
    ],
  },
  'seng.medium': {
    text: "Medium for you, tissue for later. Science students always say 'can take, can take', then drink three bottles of water. Twelve-fifty.",
    choices: [
      { text: 'Ouch, my wallet.', next: 'seng.wallet' },
      { text: 'Worth it.' },
    ],
  },
  'seng.wallet': {
    text: 'Next time take less luncheon meat. Luncheon meat very heavy one, that\'s why expensive. Uncle never scam you.',
    choices: [{ text: 'Fair enough.' }, { text: 'Luncheon meat is life.' }],
  },
  'seng.pop': {
    text: 'Lotus root, enoki, fishball, instant noodle. Instant noodle is cheat code — cheap but very filling. Science, Medicine, even PGPR people walk down for this.',
    choices: [
      { text: 'Shiok tip, thanks.' },
      { text: 'Uncle, you eat mala every day?', next: 'seng.everyday' },
    ],
  },
  'seng.everyday': {
    text: "Every day smell already full. Uncle actually eat chicken rice from Techno Edge. Don't tell Auntie Mei — later she too proud.",
    choices: [{ text: 'Your secret is safe.' }, { text: 'Haha, okay.' }],
  },

  // ---------------- Uncle Ravi · UTown Security ----------------
  'ravi.root': {
    text: 'Evening! UTown security. Lost something, looking for something, or just want to chat with Uncle? UTown very peaceful one — except when the RCs rehearse for Rag.',
    choices: [
      { text: 'Anything interesting happen today?', next: 'ravi.today' },
      { text: "Where's the lost and found?", next: 'ravi.lf' },
      { text: 'Just saying hi, Uncle!' },
    ],
  },
  'ravi.today': {
    text: "Today ah? One student try to bring a whole durian into the ERC. Another one sleep at Starbucks until closing. And the cat Milo steal somebody's curry puff.",
    choices: [
      { text: 'Classic UTown.' },
      { text: 'Is durian allowed?', next: 'ravi.allowed' },
    ],
  },
  'ravi.allowed': {
    text: 'Durian in the ERC? Cannot! Whole building will smell for one week. Cat stealing curry puff — Uncle cannot control. Cat is above the law.',
    choices: [{ text: 'Cat is above the law. Noted.' }, { text: 'Fair.' }],
  },
  'ravi.lf': {
    text: 'Lost and found is with me. So far today: one water bottle, two umbrella, one student card, and a thumbdrive with SoC sticker. Everybody lose umbrella in Singapore, very normal.',
    choices: [
      { text: 'A SoC thumbdrive?', next: 'ravi.thumb_hint' },
      { text: 'Thanks Uncle.' },
    ],
  },
  'ravi.thumb_hint': {
    text: "Ya, got 'PROF TAN' written in marker. If you know him, tell him come collect. Or you bring to him lah, save him the walk.",
    choices: [{ text: "I'll tell him!" }, { text: 'Okay, Uncle.' }],
  },
  'ravi.thumbdrive': {
    text: "Prof Tan's thumbdrive? Ah ya, this one! 'CS2040S FINAL — DO NOT LOSE'. Aiyo, Prof. Here, take. Uncle trust you, you got honest face.",
    choices: [
      { text: "I'll bring it straight to him." },
      { text: 'Should I peek at the finals?', next: 'ravi.peek' },
    ],
  },
  'ravi.peek': {
    text: 'Eh! Uncle see everything one. CCTV also see. Straight to Prof, okay?',
    choices: [{ text: 'Kidding, kidding!' }, { text: 'Straight to Prof, Uncle.' }],
  },

  // ---------------- Prof Tan · COM1 ----------------
  'tan.root': {
    text: 'Ah, hello. Are you in my CS2040S class? You look familiar. Then again, with six hundred students a semester, everyone looks familiar.',
    choices: [
      { text: 'Any tips for CS2040S?', next: 'tan.tips' },
      { text: "What's the deal with S/U?", next: 'tan.su' },
      { text: 'Just passing, Prof.' },
    ],
  },
  'tan.tips': {
    text: "Do the VisuAlgo exercises, start problem sets early, and please do not name your variables a, aa and aaa. Also, office hours exist. Nobody comes. It is very lonely.",
    choices: [
      { text: "I'll come to office hours!", next: 'tan.office' },
      { text: "What's VisuAlgo?", next: 'tan.visualgo' },
    ],
  },
  'tan.office': {
    text: 'Excellent. Bring questions. Or snacks. Ideally both.',
    choices: [
      { text: 'Deal, Prof.' },
      { text: 'Bubble tea okay?', next: 'tan.bbt' },
    ],
  },
  'tan.bbt': {
    text: 'Less sugar. I am watching my GPA. Sorry — my cholesterol.',
    choices: [{ text: 'Haha, noted.' }, { text: 'Bye Prof!' }],
  },
  'tan.visualgo': {
    text: 'Animations of every data structure you will ever cry over. Built right here in SoC. Watching a red-black tree rebalance is very calming. Trust me.',
    choices: [{ text: 'Calming. Sure, Prof.' }, { text: "I'll check it out." }],
  },
  'tan.su': {
    text: "S/U turns a grade into Satisfactory or Unsatisfactory, so it does not touch your CAP — sorry, GPA now. Use it wisely. Do not S/U my module just because the bell curve scared you.",
    choices: [
      { text: 'What if the bell curve scares me?', next: 'tan.curve' },
      { text: 'Wise words, Prof.' },
    ],
  },
  'tan.curve': {
    text: 'Then come to office hours. Bell curves are less scary in person.',
    choices: [{ text: 'Okay Prof.' }, { text: "That's not how bell curves work." }],
  },
  'tan.lab': {
    text: "Looking for the CS2040S lab? Right building — but this week it moved to the COM1 basement. Everyone goes to COM3 first. You're only twelve minutes late. Very respectable for Week 3.",
    choices: [
      { text: "Phew. I'll tell Jun Hao. Thanks, Prof!" },
      { text: 'Why is everything in the basement?', next: 'tan.basement' },
    ],
  },
  'tan.basement': {
    text: 'Computer scientists like dark rooms with strong air-con. It is an ecosystem.',
    choices: [{ text: 'Makes sense.' }, { text: 'Going now!' }],
  },
  'tan.offer': {
    text: 'Oh no. Oh no no no. I think I left my thumbdrive somewhere in UTown. It has... important files. Final exam files. Could you check with security? Uncle Ravi runs the lost and found.',
    choices: [
      { text: "I'll go get it, Prof.", start: 'prof-thumbdrive', next: 'tan.offer_yes' },
      { text: 'Have you tried cloud storage?', next: 'tan.cloud' },
      { text: 'Sorry Prof, busy.', next: 'tan.root' },
    ],
  },
  'tan.cloud': {
    text: 'I teach data structures, not data backup. Please. I will owe you one.',
    choices: [
      { text: "Okay okay, I'll go.", start: 'prof-thumbdrive', next: 'tan.offer_yes' },
      { text: 'Good luck, Prof.' },
    ],
  },
  'tan.offer_yes': {
    text: "Thank you! Uncle Ravi is usually near the UTown bus stop. And please don't open the files. I will know. Somehow.",
    choices: [{ text: "Won't peek!" }, { text: 'Somehow?', next: 'tan.somehow' }],
  },
  'tan.somehow': {
    text: 'Every student thinks they are the first to try. You are not.',
    choices: [{ text: 'Noted.' }, { text: 'Going!' }],
  },
  'tan.thumb_remind': {
    text: 'Any luck with the thumbdrive? Uncle Ravi, UTown security, near the bus stop. Please hurry, I am sweating more than usual.',
    choices: [{ text: 'On it, Prof.' }, { text: 'Relax, Prof.' }],
  },
  'tan.thumb_done': {
    text: 'My thumbdrive! You are a hero. I will remember this when I see your name on the class list. Only the good things.',
    choices: [
      { text: 'Happy to help, Prof!' },
      { text: 'Does this count as participation marks?', next: 'tan.marks' },
    ],
  },
  'tan.marks': {
    text: 'Nice try.',
    choices: [{ text: 'Worth a shot.' }, { text: 'Bye Prof!' }],
  },

  // ---------------- Sarah · Central Library ----------------
  'sarah.root': {
    text: "Hey! First sem? You have that 'where is my LT' look. CLB is where dreams go to camp. Upper levels are silent, the good plugs go by 9am, and the Chinese Library is a hidden gem.",
    choices: [
      { text: 'How early do people come to camp?', next: 'sarah.camp' },
      { text: 'Any advice for surviving NUS?', next: 'sarah.advice' },
      { text: 'Thanks, see you!' },
    ],
  },
  'sarah.camp': {
    text: 'Reading week? People chope at 8am with tissue packets, notebooks, sometimes a whole thermos. I once saw someone chope with a single sock. Respect.',
    choices: [
      { text: 'A sock?!', next: 'sarah.sock' },
      { text: "That's dedication." },
    ],
  },
  'sarah.sock': {
    text: 'Clean one, I hope. Nobody checked. Nobody dared.',
    choices: [{ text: 'Haha.' }, { text: "I'm stealing that idea." }],
  },
  'sarah.advice': {
    text: "Plan your mods on NUSMods early, have backups for ModReg, actually rest during recess week, and S/U strategically. Oh, and join a CCA. Or three. Then quit two.",
    choices: [
      { text: 'Very realistic advice.' },
      { text: 'Which CCA?', next: 'sarah.cca' },
    ],
  },
  'sarah.cca': {
    text: 'Climbing, canoeing, Rag and Flag, hackathon teams... try a few at the Student Life Fair and see where your people are.',
    choices: [{ text: 'Will try!' }, { text: 'Thanks Sarah.' }],
  },
  'sarah.offer': {
    text: "Okay, I need a favour. Group project meeting at 3 and CLB is filling up. Could you chope a table for us? Get a tissue packet from Auntie Rosie at The Deck first — she never says no.",
    choices: [
      { text: 'Chope mission accepted.', start: 'chope-clb', next: 'sarah.offer_yes' },
      { text: "Can't you chope with your bag?", next: 'sarah.bag' },
      { text: 'Not now, sorry.', next: 'sarah.root' },
    ],
  },
  'sarah.bag': {
    text: "My bag has my laptop. I'm not leaving it alone in CLB during finals season. Tissue packet is the national standard.",
    choices: [
      { text: 'Fine, tissue it is.', start: 'chope-clb', next: 'sarah.offer_yes' },
      { text: 'Good luck, Sarah.' },
    ],
  },
  'sarah.offer_yes': {
    text: "Legend! The Deck is at FASS, just down the road. Then come back to CLB. Take the covered walkway unless it's raining sideways again.",
    choices: [{ text: 'On it!' }, { text: 'Sideways rain?', next: 'sarah.rain' }],
  },
  'sarah.rain': {
    text: 'Monsoon season. Umbrellas become decorative.',
    choices: [{ text: 'Haha, going now.' }, { text: 'Noted.' }],
  },
  'sarah.remind': {
    text: 'Got the tissue? Auntie Rosie at The Deck, then a table here at CLB. Hurry, the Year 1s are coming.',
    choices: [{ text: 'On my way.' }, { text: 'Year 1s are scary?', next: 'sarah.y1' }],
  },
  'sarah.y1': {
    text: "They have energy. We don't.",
    choices: [{ text: 'Fair.' }, { text: 'Going!' }],
  },
  'sarah.chope_done': {
    text: "You choped a table with Auntie Rosie's tissue? Legendary. My group owes you bubble tea. One day you'll pass this tradition on to a freshie too.",
    choices: [
      { text: 'Glad to help!' },
      { text: 'I expect boba, Sarah.', next: 'sarah.boba' },
    ],
  },
  'sarah.boba': {
    text: 'Less ice, full sugar. You earned it.',
    choices: [{ text: 'Shiok.' }, { text: 'Bye!' }],
  },

  // ---------------- Uncle Lim · ISB Captain ----------------
  'lim.root': {
    text: "Eh hello! Going campus? Take the A1, A2, D2 or K from here. Don't stand at the door ah, move to the back — got space one!",
    choices: [
      { text: 'Which bus goes to UTown?', next: 'lim.utown' },
      { text: 'How long have you driven the ISB?', next: 'lim.years' },
      { text: 'Thanks Uncle!' },
    ],
  },
  'lim.utown': {
    text: 'D2 lah! From Kent Ridge MRT go up past LT27 and Science, UHC, Museum, then all the way to UTown. Peak hour very packed, like sardine. Sardine also got more space.',
    choices: [
      { text: 'Haha, thanks Uncle.' },
      { text: 'Why is the D2 always full?', next: 'lim.full' },
    ],
  },
  'lim.full': {
    text: 'Because everybody want to go UTown to eat, study, sleep. UTown got everything except free time.',
    choices: [{ text: 'So true.' }, { text: 'Bye Uncle!' }],
  },
  'lim.years': {
    text: 'Fifteen years! Students now complain if the bus two minutes late. Uncle not late, Uncle fashionably on time.',
    choices: [
      { text: 'Fashionably on time. Love it.' },
      { text: 'Got a favourite route?', next: 'lim.fav' },
    ],
  },
  'lim.fav': {
    text: 'A2 lor. Go round Kent Ridge, see trees, see wild boar, very relaxing. Sometimes see student running for the bus — same speed as the boar.',
    choices: [{ text: 'Haha!' }, { text: "I've been that student." }],
  },
  'lim.offer': {
    text: "First time taking ISB? Come, Uncle teach you. Catch the D2 — free one, no need tap card. Ride a few stops, then get down at UTown. Can or not?",
    choices: [
      { text: 'Can! Catch the D2.', start: 'catch-d2', next: 'lim.offer_yes' },
      { text: 'Can I just walk?', next: 'lim.walk' },
      { text: 'Next time, Uncle.', next: 'lim.root' },
    ],
  },
  'lim.walk': {
    text: 'Walk to UTown from here? In this weather? You reach there as a puddle. Take bus lah.',
    choices: [
      { text: 'Okay, bus it is.', start: 'catch-d2', next: 'lim.offer_yes' },
      { text: 'I like puddles.' },
    ],
  },
  'lim.offer_yes': {
    text: "Good! Wait at the stop, look for D2 in front. Press E to board, E again to get down. And give up your seat for people who need, okay?",
    choices: [{ text: 'Will do, Uncle!' }, { text: 'What if I miss it?', next: 'lim.miss' }],
  },
  'lim.miss': {
    text: 'Another one coming. ISB is like exams — always got the next one.',
    choices: [{ text: 'Haha, okay.' }, { text: 'Very comforting.' }],
  },
  'lim.remind': {
    text: "Haven't take D2 yet? Wait at the stop, look for 'D2' in front, board with E. Ride a while, then get down at UTown.",
    choices: [{ text: 'Okay Uncle.' }, { text: 'Thanks!' }],
  },

  // ---------------- Lukas · Exchange Student ----------------
  'lukas.offer': {
    text: "Excuse me — hallo! I'm Lukas, exchange student from Munich. My lecture is in 'LT27', but my map says it's very far and the bus letters confuse me. Are you local? Can you show me?",
    choices: [
      { text: 'Sure, follow me!', start: 'lost-exchange', next: 'lukas.offer_yes' },
      { text: 'Take the D2, it goes there.', next: 'lukas.d2' },
      { text: "Sorry, I'm late too." },
    ],
  },
  'lukas.d2': {
    text: 'D2... A1... A2... D1... In Munich the buses are just numbers. Can I simply follow you? I walk fast, I promise.',
    choices: [
      { text: 'Okay, come with me.', start: 'lost-exchange', next: 'lukas.offer_yes' },
      { text: 'Good luck, Lukas!' },
    ],
  },
  'lukas.offer_yes': {
    text: "Wunderbar! I follow you. If you take a bus, I take the bus too. Also — what does 'can or not' mean? Someone asked me, I said yes, and now I'm in a group project.",
    choices: [
      { text: "It means 'is it possible?'", next: 'lukas.canornot' },
      { text: 'Welcome to NUS.' },
    ],
  },
  'lukas.canornot': {
    text: 'Ahh. So I agreed to be possible. Okay. Let\'s go, LT27!',
    choices: [{ text: "Let's go!" }, { text: 'Lah.' }],
  },
  'lukas.remind': {
    text: 'I am following you! LT27, Faculty of Science. I trust your local instincts.',
    choices: [{ text: 'Almost there.' }, { text: 'This way!' }],
  },
  'lukas.arrived': {
    text: "LT27! We made it, and only fifteen minutes late — my classmate says that is 'NUS on time'. Danke, {player}. I owe you a kopi. Is that how you say it?",
    choices: [
      { text: 'Kopi is perfect.' },
      { text: "Say 'paiseh' when you walk in late.", next: 'lukas.paiseh' },
    ],
  },
  'lukas.paiseh': {
    text: 'Paiseh. Paiseh! I love it. Tschüss!',
    choices: [{ text: 'Bye Lukas!' }, { text: 'Enjoy NUS!' }],
  },
  'lukas.root': {
    text: "Hallo again! I have now learned 'shiok', 'chope', and 'die liao'. My friends in Munich are very confused by my messages.",
    choices: [{ text: 'Shiok!' }, { text: "How's NUS so far?", next: 'lukas.sofar' }],
  },
  'lukas.sofar': {
    text: 'The food is cheap, the air-con is freezing, and the rain is like a shower someone forgot to turn off. I love it.',
    choices: [{ text: 'Welcome to Singapore.' }, { text: 'Wait till exam season.' }],
  },

  // ---------------- Jun Hao · Freshie ----------------
  'junhao.offer': {
    text: "Um, hi... sorry. I'm Year 1, Computing. My CS2040S lab is at COM1 in fifteen minutes and I just realised UTown is NOT near COM1. Can you help me?",
    choices: [
      { text: "Sure — COM1, let's go.", start: 'cs2040-lab', next: 'junhao.offer_yes' },
      { text: 'Take the D2 to COM3!', next: 'junhao.d2' },
      { text: "Sorry, can't." },
    ],
  },
  'junhao.d2': {
    text: 'COM3?? But my lab is COM1! Are they near? Is there a COM2? Why are there so many COMs??',
    choices: [
      { text: "Okay okay, I'll find it for you.", start: 'cs2040-lab', next: 'junhao.offer_yes' },
      { text: 'Breathe. Good luck!' },
    ],
  },
  'junhao.offer_yes': {
    text: "Thank you!! Go to COM1 and check with Prof Tan — he's usually standing outside staring at the sky.",
    choices: [{ text: 'Leave it to me.' }, { text: 'Why the sky?', next: 'junhao.sky' }],
  },
  'junhao.sky': {
    text: 'Thinking about recursion, I think.',
    choices: [{ text: 'Makes sense.' }, { text: 'Going!' }],
  },
  'junhao.remind': {
    text: 'Did you find COM1? Prof Tan will know where the lab is!',
    choices: [{ text: 'Working on it.' }, { text: 'Almost there.' }],
  },
  'junhao.root': {
    text: "I survived my first lab! I got a segfault in Java somehow. My TA said it was 'impressive in a bad way'.",
    choices: [
      { text: 'Character development.' },
      { text: "How's NUS so far?", next: 'junhao.sofar' },
    ],
  },
  'junhao.sofar': {
    text: 'Lectures at 8am, CCA at 8pm, supper at midnight. I love it but I am so tired.',
    choices: [{ text: "That's the NUS life." }, { text: 'Sleep, Jun Hao.' }],
  },

  // ---------------- Priya · Tembusu ----------------
  'priya.root': {
    text: "Hey! Tembusu College — best RC, I'm legally obligated to say that. We've got the super tall tower, the dining hall, and house events every other night.",
    choices: [
      { text: "What's RC life like?", next: 'priya.rc' },
      { text: 'Why is it called Tembusu?', next: 'priya.tree' },
      { text: 'See you!' },
    ],
  },
  'priya.rc': {
    text: 'Mods with your housemates, house comm events, inter-college games where everyone suddenly cares deeply about frisbee. And supper. So much supper.',
    choices: [
      { text: 'Sounds fun!' },
      { text: 'Is the dining hall food good?', next: 'priya.dh' },
    ],
  },
  'priya.dh': {
    text: "Breakfast — yes. Dinner — depends whether it's curry chicken day. On curry chicken day, people run.",
    choices: [{ text: 'Noted.' }, { text: "I'd run too." }],
  },
  'priya.tree': {
    text: 'The tembusu tree! The famous one at the Botanic Gardens is on the five-dollar note. We are very proud of our tree.',
    choices: [{ text: 'Cute.' }, { text: 'So the college is named after money?', next: 'priya.money' }],
  },
  'priya.money': {
    text: "It's ON the money, not MADE of money. Sadly.",
    choices: [{ text: 'Haha.' }, { text: 'Shame.' }],
  },
  'priya.offer': {
    text: "Okay, our RC photo competition theme is 'Kent Ridge Sunset' and I'm stuck with an essay. Could you climb to the top of the ridge and find Daniel? He's shooting up there.",
    choices: [
      { text: "Sunset hike? I'm in.", start: 'kr-sunset', next: 'priya.offer_yes' },
      { text: 'Kent Ridge has a hill?', next: 'priya.hill' },
      { text: 'Maybe later.', next: 'priya.root' },
    ],
  },
  'priya.hill': {
    text: "The whole campus sits on a ridge! The top is about 75 metres up, in the forest past Ridge View. Bring water.",
    choices: [
      { text: "Okay, I'll head up.", start: 'kr-sunset', next: 'priya.offer_yes' },
      { text: "75 metres? I'll pass." },
    ],
  },
  'priya.offer_yes': {
    text: "Thank you! Follow the marker up through the trees. If you see wild boars, give them space — they're residents too.",
    choices: [{ text: 'Will do!' }, { text: 'Boars?!', next: 'priya.boar' }],
  },
  'priya.boar': {
    text: 'Wild boars. Mostly shy. Mostly.',
    choices: [{ text: 'Mostly?!' }, { text: 'Going...' }],
  },
  'priya.remind': {
    text: "Found Daniel yet? He's at the top of the ridge, in the forest. Follow the beam.",
    choices: [{ text: 'On my way.' }, { text: 'Uphill is hard.' }],
  },

  // ---------------- Daniel · Kent Ridge summit ----------------
  'daniel.root': {
    text: 'Hey — golden hour soon. Best view on campus. On a clear day you can see the port cranes and all the way to the Southern Islands.',
    choices: [
      { text: 'What camera are you using?', next: 'daniel.cam' },
      { text: 'Nice view!' },
    ],
  },
  'daniel.cam': {
    text: "Old mirrorless, kit lens. The camera doesn't matter. The hill does the work.",
    choices: [{ text: 'Wise.' }, { text: 'Bye!' }],
  },
  'daniel.sunset': {
    text: 'You climbed all the way up? Respect. Look — the whole campus, the cranes at Pasir Panjang, the sky going orange. Tell Priya I got the shot. Actually, stand there... perfect, you\'re in it now.',
    choices: [
      { text: 'Am I famous now?', next: 'daniel.famous' },
      { text: "It's beautiful up here." },
    ],
  },
  'daniel.famous': {
    text: 'RC-famous. Which is the best kind.',
    choices: [{ text: 'Haha, shiok.' }, { text: 'Bye Daniel!' }],
  },

  // ---------------- Marcus · Kent Ridge Hall ----------------
  'marcus.root': {
    text: 'Yo! Kent Ridge Hall. You staying in hall? Hall life is CCAs, IHG, supper, repeat. Hall points are real, sleep is optional.',
    choices: [
      { text: "What's IHG?", next: 'marcus.ihg' },
      { text: 'What are hall points?', next: 'marcus.points' },
      { text: 'Later!' },
    ],
  },
  'marcus.ihg': {
    text: 'Inter-Hall Games. Halls compete in everything — basketball, floorball, road relay. Cheering is basically an extra sport.',
    choices: [{ text: 'Sounds intense.' }, { text: 'Which hall wins?', next: 'marcus.win' }],
  },
  'marcus.win': {
    text: "Kent Ridge, obviously. Don't check the actual results.",
    choices: [{ text: 'Haha.' }, { text: 'Checking now.' }],
  },
  'marcus.points': {
    text: 'Do CCAs, earn points, keep your room next year. Some people do six CCAs and sleep through lectures. Not me. Okay, maybe me.',
    choices: [{ text: 'Respect.' }, { text: 'Six?!' }],
  },
  'marcus.offer': {
    text: "Bro, urgent. Block meeting just ended and everyone's starving. Can you do a supper run to Techno Edge? Auntie Mei already knows our order — ten chicken rice.",
    choices: [
      { text: "Supper run, let's go.", start: 'supper-run', next: 'marcus.offer_yes' },
      { text: 'Why not order delivery?', next: 'marcus.grab' },
      { text: "Can't, sorry.", next: 'marcus.root' },
    ],
  },
  'marcus.grab': {
    text: "Delivery fee for ten packets? We're students, not CEOs. Please. I'll owe you one supper.",
    choices: [
      { text: "Fine, I'll go.", start: 'supper-run', next: 'marcus.offer_yes' },
      { text: 'Not today.' },
    ],
  },
  'marcus.offer_yes': {
    text: "Hero. Techno Edge is over at Engineering. Bring it back to the hall — we'll be in the lounge pretending to study.",
    choices: [{ text: 'On it.' }, { text: 'Pretending?', next: 'marcus.pretend' }],
  },
  'marcus.pretend': {
    text: 'Laptops open. Lecture webcast on 2x. Snacks out. Classic.',
    choices: [{ text: 'Haha.' }, { text: 'Going!' }],
  },
  'marcus.remind': {
    text: "Supper status? Auntie Mei at Techno Edge. We're dying here.",
    choices: [{ text: 'Coming!' }, { text: 'Patience.' }],
  },
  'marcus.supper_done': {
    text: "SUPPER IS HERE! Bro, you're officially an honorary Kent Ridge Hall resident. The whole block owes you.",
    choices: [{ text: 'Enjoy, guys!' }, { text: 'Can I have one?', next: 'marcus.one' }],
  },
  'marcus.one': {
    text: 'Obviously. The one with extra chilli.',
    choices: [{ text: 'Shiok.' }, { text: 'Thanks Marcus!' }],
  },

  // ---------------- Ms Farah · NUS Museum ----------------
  'farah.root': {
    text: 'Welcome to the NUS Museum at UCC! We hold thousands of artefacts — Chinese ceramics, Southeast Asian art, and sculptures by Ng Eng Teng. Entry is free, and the air-con is excellent.',
    choices: [
      { text: "Who's Ng Eng Teng?", next: 'farah.ng' },
      { text: 'What else is around here?', next: 'farah.around' },
      { text: 'Thanks!' },
    ],
  },
  'farah.ng': {
    text: "One of Singapore's pioneer sculptors. His figures are chunky, emotional and very human. Come see them — they look back at you.",
    choices: [{ text: 'Slightly creepy, but okay.' }, { text: "I'll visit." }],
  },
  'farah.around': {
    text: 'The University Cultural Centre hosts concerts and commencement, and nearby is the Lee Kong Chian Natural History Museum with real dinosaur skeletons.',
    choices: [{ text: 'Real dinosaurs?', next: 'farah.dino' }, { text: 'Cool.' }],
  },
  'farah.dino': {
    text: 'Three sauropods — Prince, Apollonia and Twinky. Yes, Twinky. Science has a sense of humour.',
    choices: [{ text: 'Twinky!' }, { text: 'Amazing.' }],
  },
  'farah.offer': {
    text: 'Fancy a museum trail? See the dinosaurs at the natural history museum, then Yusof Ishak House — named after Singapore\'s first President — then come back and tell me what you saw.',
    choices: [
      { text: 'Trail accepted!', start: 'museum-trail', next: 'farah.offer_yes' },
      { text: 'Is there a quiz?', next: 'farah.quiz' },
      { text: 'Maybe next time.', next: 'farah.root' },
    ],
  },
  'farah.quiz': {
    text: 'No quiz. Only vibes. And maybe one fun fact.',
    choices: [
      { text: "Okay, I'll do it.", start: 'museum-trail', next: 'farah.offer_yes' },
      { text: 'Vibes later.' },
    ],
  },
  'farah.offer_yes': {
    text: 'Wonderful. Follow the markers. Fun fact: Yusof Ishak House was the old student union building — a lot of campus history happened there.',
    choices: [{ text: 'Off I go!' }, { text: 'Cool history.' }],
  },
  'farah.remind': {
    text: "How's the trail? Dinosaurs first, then Yusof Ishak House, then back to me.",
    choices: [{ text: 'Working on it.' }, { text: 'Thanks!' }],
  },
  'farah.trail_done': {
    text: "You're back! So — favourite stop? Most people say Twinky. It's always Twinky.",
    choices: [
      { text: 'Twinky, obviously.', next: 'farah.twinky' },
      { text: 'Yusof Ishak House, actually.', next: 'farah.yih' },
    ],
  },
  'farah.twinky': {
    text: 'Of course. Thank you for walking the trail — come back for our next exhibition.',
    choices: [{ text: 'Will do!' }, { text: 'Bye!' }],
  },
  'farah.yih': {
    text: 'A historian! Lovely. Thank you for walking the trail.',
    choices: [{ text: 'Thanks, Ms Farah!' }, { text: 'Bye!' }],
  },

  // ---------------- Coach Hafiz · USC ----------------
  'hafiz.root': {
    text: "Oi, you train or not? USC got pool, gym, climbing wall, courts. Students say 'busy', but I see them in the bubble tea queue for thirty minutes.",
    choices: [
      { text: "Where's the climbing wall?", next: 'hafiz.climb' },
      { text: 'Any fitness tips?', next: 'hafiz.tips' },
      { text: 'Later, Coach!' },
    ],
  },
  'hafiz.climb': {
    text: 'Indoor wall here at USC. Climbing club trains in the evenings — very friendly, very chalky.',
    choices: [{ text: 'Chalky?', next: 'hafiz.chalk' }, { text: "Cool, I'll go." }],
  },
  'hafiz.chalk': {
    text: 'Chalk everywhere. Hands, clothes, soul.',
    choices: [{ text: 'Haha!' }, { text: "I'll check it out." }],
  },
  'hafiz.tips': {
    text: 'Drink water. Sleep. Walk up Kent Ridge instead of waiting twenty minutes for the D2. Free leg day.',
    choices: [{ text: 'Free leg day!' }, { text: 'But the D2...', next: 'hafiz.d2' }],
  },
  'hafiz.d2': {
    text: 'The D2 is not your personal trainer.',
    choices: [{ text: 'Okay Coach.' }, { text: 'Fair.' }],
  },

  // ---------------- Wen Xin · YIH ----------------
  'wenxin.root': {
    text: 'Hi! NUSSU volunteer — welcome to Yusof Ishak House. Need help with anything? Module planning, recess week, free stuff?',
    choices: [
      { text: 'How do I plan my modules?', next: 'wenxin.mods' },
      { text: 'When is recess week?', next: 'wenxin.recess' },
      { text: 'Free stuff?!', next: 'wenxin.free' },
    ],
  },
  'wenxin.mods': {
    text: "NUSMods! Plan your timetable, check exam dates so you don't get two finals on the same morning, then pray during ModReg. Always have backup mods.",
    choices: [{ text: 'Pray during ModReg. Got it.' }, { text: "What's ModReg?", next: 'wenxin.modreg' }],
  },
  'wenxin.modreg': {
    text: 'Module registration. Rounds, rankings, refreshing... a bit like a battle royale, but with more spreadsheets.',
    choices: [{ text: 'Scary.' }, { text: 'Thanks!' }],
  },
  'wenxin.recess': {
    text: "After Week 6. It's a 'break', but somehow everyone has midterms right after. Rest anyway — you'll need it.",
    choices: [{ text: 'Rest. Noted.' }, { text: 'Why so cruel?', next: 'wenxin.cruel' }],
  },
  'wenxin.cruel': {
    text: 'Character building. Or so they say.',
    choices: [{ text: 'Haha.' }, { text: 'Bye!' }],
  },
  'wenxin.free': {
    text: 'Welfare packs during exams — snacks, instant noodles, sometimes even hand warmers for the freezing lecture theatres.',
    choices: [{ text: 'Hand warmers? In Singapore?', next: 'wenxin.warm' }, { text: 'Nice!' }],
  },
  'wenxin.warm': {
    text: "Sit in LT27 for two hours. You'll understand.",
    choices: [{ text: 'Fair point.' }, { text: 'Brr.' }],
  },

  // ---------------- Generic students ----------------
  'stu.1': {
    text: 'Eh, you know if the D2 coming anot? Waiting fifteen minutes already, my lecture start in five.',
    choices: [
      { text: 'Just missed it, sorry.', next: 'stu.1a' },
      { text: 'Walk lah, faster.', next: 'stu.1b' },
    ],
  },
  'stu.1a': { text: 'Die liao. Okay, I run.', choices: [{ text: 'Good luck!' }, { text: 'Run, Forrest.' }] },
  'stu.1b': { text: 'Walk? In this heat? ...Okay fine. You are right.', choices: [{ text: 'Free leg day.' }, { text: 'Bye!' }] },
  'stu.2': {
    text: 'CS2040S finals cooked me. Thinking of S/U-ing this one.',
    choices: [
      { text: "Isn't it a core mod...?", next: 'stu.2a' },
      { text: 'Same, same.', next: 'stu.2b' },
    ],
  },
  'stu.2a': { text: 'Wait. WAIT. Please tell me you are joking.', choices: [{ text: '...Good luck.' }, { text: 'Check NUSMods.' }] },
  'stu.2b': { text: "Solidarity. Let's go eat mala to cope.", choices: [{ text: 'Shiok.' }, { text: 'Medium spicy only.' }] },
  'stu.3': {
    text: 'This seat yours ah? Got tissue packet on it, I don\'t dare sit.',
    choices: [
      { text: 'Not mine, go ahead.', next: 'stu.3a' },
      { text: 'Yes, sorry!', next: 'stu.3b' },
    ],
  },
  'stu.3a': { text: 'No way. I respect the tissue. Rules are rules.', choices: [{ text: 'Honourable.' }, { text: 'Fair.' }] },
  'stu.3b': { text: "All good, I'll go try The Deck.", choices: [{ text: 'Thanks!' }, { text: 'Paiseh!' }] },
  'stu.4': {
    text: 'Recess week next week! Finally can rest. Oh wait — three midterms right after.',
    choices: [
      { text: 'Rest anyway.', next: 'stu.4a' },
      { text: 'RIP.', next: 'stu.4b' },
    ],
  },
  'stu.4a': { text: 'Rest means study but in bed, right?', choices: [{ text: 'Exactly.' }, { text: 'No...' }] },
  'stu.4b': { text: 'Thank you for your condolences.', choices: [{ text: 'Jiayou.' }, { text: 'Bye!' }] },
  'stu.5': {
    text: 'Have you met the campus cats? Milo at UTown stole my curry puff. Still love him.',
    choices: [
      { text: 'Cats are above the law.', next: 'stu.5a' },
      { text: "I'll pet him for you.", next: 'stu.5b' },
    ],
  },
  'stu.5a': { text: 'Facts. They rule this campus.', choices: [{ text: 'Long live Milo.' }, { text: 'Bye!' }] },
  'stu.5b': { text: 'Press E near him. He pretends not to care, but he does.', choices: [{ text: 'Will do.' }, { text: 'Thanks!' }] },
  'stu.6': {
    text: 'My NUSMods timetable has an 8am every single day. Who did this to me? ...Oh wait. It was me.',
    choices: [
      { text: 'Self-sabotage arc.', next: 'stu.6a' },
      { text: 'At least got webcast?', next: 'stu.6b' },
    ],
  },
  'stu.6a': { text: 'Character development, they call it.', choices: [{ text: 'Jiayou.' }, { text: 'Haha.' }] },
  'stu.6b': { text: 'Got! I watch at 2x speed at 2am. Very efficient.', choices: [{ text: 'Very NUS.' }, { text: 'Sleep, please.' }] },
  'stu.7': {
    text: 'Supper later? Thinking Techno Edge, or prata at Clementi.',
    choices: [
      { text: 'Techno Edge, confirm.', next: 'stu.7a' },
      { text: 'Prata, kosong two.', next: 'stu.7b' },
    ],
  },
  'stu.7a': { text: "Auntie Mei's chicken rice. Can.", choices: [{ text: 'Shiok.' }, { text: 'See you there.' }] },
  'stu.7b': { text: 'Kosong two, teh tarik one. Classic.', choices: [{ text: 'Classic.' }, { text: 'Later!' }] },
  'stu.8': {
    text: 'The air-con in my lecture theatre so cold, I wear hoodie in Singapore. In Singapore!',
    choices: [
      { text: 'Bring a jacket next time.', next: 'stu.8a' },
      { text: 'Same, I wear two.', next: 'stu.8b' },
    ],
  },
  'stu.8a': { text: 'Then outside I melt. No winning.', choices: [{ text: 'Tropical life.' }, { text: 'True.' }] },
  'stu.8b': { text: 'Layering is a life skill here.', choices: [{ text: 'Truly.' }, { text: 'Bye!' }] },
};

export const STUDENT_TOPICS = ['stu.1', 'stu.2', 'stu.3', 'stu.4', 'stu.5', 'stu.6', 'stu.7', 'stu.8'];
