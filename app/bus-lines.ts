/** What the control room and the passengers say. Warm, short, and nobody real. */
export type Moment =
  | 'start'
  | 'perfect'
  | 'good'
  | 'sloppy'
  | 'brake'
  | 'corner'
  | 'hit'
  | 'bus'
  | 'bump'
  | 'close'
  | 'late'
  | 'early'
  | 'missed'
  | 'lost'
  | 'last'
  | 'silly'
  | 'chat'
  | 'floored';
export type Speaker = 'Control' | 'Passenger';

export const LINES: Record<Moment, readonly [Speaker, string][]> = {
  start: [
    ['Control', 'Control here. Your bus is ready. Drive steady, can already.'],
    ['Control', 'Morning driver! Four stops, then you can go kopi.'],
    ['Control', 'Eh, thanks for covering this shift ah. Follow the arrows.'],
    ['Control', 'All the best! Students late for tutorial again, as usual.'],
  ],
  perfect: [
    ['Passenger', 'Wah, park until so zai!'],
    ['Passenger', 'Door open right in front of me. Shiok!'],
    ['Control', 'Steady lah driver, very the zhun.'],
    ['Passenger', 'This one confirm professional driver.'],
  ],
  good: [
    ['Passenger', 'Thank you driver!'],
    ['Passenger', 'Got seat! My lucky day.'],
    ['Passenger', 'Aircon damn shiok.'],
    ['Passenger', 'Can lah, can lah.'],
  ],
  sloppy: [
    ['Passenger', 'Driver, why so far? I walk to class already.'],
    ['Passenger', 'Never mind lah, exercise a bit.'],
    ['Passenger', 'Aiyo, must jump over the drain leh.'],
  ],
  brake: [
    ['Passenger', 'Aiyo, my bubble tea!'],
    ['Passenger', 'Brake slowly can? My laksa is standing up!'],
    ['Passenger', 'Eh eh eh, hold tight ah!'],
  ],
  corner: [
    ['Passenger', 'Wah, roller coaster or what?'],
    ['Passenger', 'Driver, my laptop flying already!'],
    ['Passenger', 'Everybody lean left! Lean left!'],
  ],
  hit: [
    ['Passenger', 'Alamak! What was that?'],
    ['Control', 'Driver, I heard that from here leh.'],
    ['Passenger', 'Walao, the wall never move one!'],
    ['Control', 'Bus only, driver. Not bumper car.'],
  ],
  bus: [
    ['Control', 'That one also our bus leh!'],
    ['Passenger', 'Oi, two buses cannot hug one!'],
  ],
  bump: [
    ['Passenger', 'Wah, we flying ah?'],
    ['Passenger', 'My backside, ouch.'],
  ],
  close: [
    ['Passenger', 'Wah lau, so close! My toes!'],
    ['Passenger', 'Siam ah, siam!'],
  ],
  late: [
    ['Passenger', 'Lecture start already. Never mind, got webcast.'],
    ['Passenger', 'I could have walked, but also hot lah.'],
  ],
  early: [
    ['Passenger', 'So fast reach? Can still buy breakfast!'],
    ['Control', 'Early somemore. Not bad ah you.'],
  ],
  missed: [
    ['Passenger', 'Eh driver, my stop! My stop!'],
    ['Control', 'You passed the stop already. Next one don’t miss ah.'],
  ],
  lost: [
    ['Control', 'Driver, that one not our route leh. Follow the arrow back.'],
    ['Passenger', 'Is this the scenic route?'],
    ['Passenger', 'Huh, since when got bus come here?'],
  ],
  last: [
    ['Control', 'Last stop! After this can go kopi.'],
    ['Control', 'One more only. Jiayou!'],
  ],
  silly: [
    ['Passenger', 'Hahaha, what kind of horn is that?'],
    ['Passenger', 'Driver got style sia.'],
    ['Control', 'Who approved that horn?'],
  ],
  chat: [
    ['Passenger', 'Weather so hot, still must queue for food.'],
    ['Passenger', 'Eight a.m. class should be illegal.'],
    ['Passenger', 'Anybody got spare charger?'],
    ['Passenger', 'Group project, only I do. Classic.'],
    ['Passenger', 'Later eat mala or not?'],
    ['Passenger', 'I study at library. Actually I sleep at library.'],
  ],
  floored: [
    ['Passenger', 'Driver, you rushing to where?'],
    ['Control', 'Slow down a bit lah, not Grand Prix.'],
  ],
};
