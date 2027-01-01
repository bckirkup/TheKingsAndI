/**
 * Write presentation-skin manifests that point at processed pack PNGs.
 * Existing Staunton and 1776 skins keep their voice; only mood assets change
 * once those packs exist. New D223 worlds get full presentation manifests.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const ROLES = ['King', 'Queen', 'Rook', 'Bishop', 'Knight', 'Pawn'] as const;
const MOODS = ['idle', 'smug', 'panicked', 'defiant', 'mutinous'] as const;

type Role = (typeof ROLES)[number];
type Mood = (typeof MOODS)[number];

interface SkinSpec {
  readonly setId: string;
  readonly displayName: string;
  readonly tagline: string;
  readonly voice: string;
  readonly stage: Record<string, string>;
  readonly badges: Record<Mood, string>;
  readonly pieces: Record<
    Role,
    {
      readonly name: string;
      readonly tagline: string;
      readonly anchor: { x: number; y: number };
      readonly colors: Record<Mood, string>;
      readonly quips: Record<string, string>;
    }
  >;
  readonly animation: Record<string, Record<string, number>>;
  readonly speech: { maxVisible: number; holdMs: number; gapMs: number };
}

function assetPath(
  setId: string,
  role: Role,
  mood: Mood,
  stage: 'e1' | 'e2',
): string {
  const stem = role.toLowerCase();
  if (stage === 'e1') {
    return `/assets/packs/${setId}/{side}-${stem}.png`;
  }
  return `/assets/packs/${setId}/{side}-${stem}-${mood}.png`;
}

function manifestFrom(spec: SkinSpec, stage: 'e1' | 'e2') {
  return {
    set_id: spec.setId,
    tile: { width: 256, height: 320 },
    display_name: spec.displayName,
    tagline: spec.tagline,
    voice: spec.voice,
    stage: spec.stage,
    pieces: ROLES.map((role) => {
      const piece = spec.pieces[role];
      return {
        role,
        name: piece.name,
        tagline: piece.tagline,
        anchor: piece.anchor,
        moods: Object.fromEntries(
          MOODS.map((mood) => [
            mood,
            {
              asset: assetPath(spec.setId, role, mood, stage),
              badge: spec.badges[mood],
              color: piece.colors[mood],
            },
          ]),
        ),
        quips: [
          { id: 'move_line', trigger: 'move', text: piece.quips['move_line'] },
          {
            id: 'capture_blow',
            trigger: 'capture',
            text: piece.quips['capture_blow'],
          },
          {
            id: 'captured_cry',
            trigger: 'captured',
            text: piece.quips['captured_cry'],
          },
          {
            id: 'mutiny_line',
            trigger: 'mutiny',
            text: piece.quips['mutiny_line'],
          },
          {
            id: 'debrief_line',
            trigger: 'debrief',
            text: piece.quips['debrief_line'],
          },
          {
            id: 'loyalty_aside',
            trigger: 'loyalty',
            text: piece.quips['loyalty_aside'],
          },
          {
            id: 'knowledge_aside',
            trigger: 'knowledge',
            text: piece.quips['knowledge_aside'],
          },
        ],
      };
    }),
    animation_presets: spec.animation,
    speech: spec.speech,
    clips: clipLibrary(spec.setId),
  };
}

const CHARACTER_CLIPS = [
  'enter',
  'walk',
  'refuse',
  'capture_victor',
  'capture_victim',
  'promote',
  'desert',
  'victory',
  'mourn',
] as const;

const PURIST_CLIPS = [
  'enter',
  'place',
  'slide',
  'refuse',
  'tip',
  'promote',
  'desert',
  'victory',
  'mourn',
] as const;

function clipLibrary(setId: string) {
  return {
    fps: 8,
    frame_count: 4,
    ids: setId === 'classic_purist' ? [...PURIST_CLIPS] : [...CHARACTER_CLIPS],
  };
}

const SHARED_ANIMATION = {
  idle_sway: { amplitudePx: 2, periodMs: 3200, travelPx: 2, rotateDeg: 2 },
  lunge: { amplitudePx: 5, periodMs: 220, travelPx: 22, rotateDeg: 6 },
  hitstop: { amplitudePx: 2, periodMs: 60, travelPx: 0, rotateDeg: 0 },
  screen_shake: { amplitudePx: 8, periodMs: 260, travelPx: 4, rotateDeg: 1 },
  particle_burst: { amplitudePx: 6, periodMs: 420, travelPx: 12, rotateDeg: 8 },
  mutiny_shiver: { amplitudePx: 3, periodMs: 160, travelPx: 2, rotateDeg: 4 },
  back_turn: { amplitudePx: 0, periodMs: 600, travelPx: 0, rotateDeg: 180 },
};

const NEW_SKINS: readonly SkinSpec[] = [
  {
    setId: 'military',
    displayName: 'Military',
    tagline:
      'A field army that reports the order, the capture, and the leaving.',
    voice:
      'Terse soldierly speech that names the order or the departure and does not decorate either.',
    stage: {
      background: '#0a101c',
      boardLight: '#1e2d4a',
      boardDark: '#121c30',
      ink: '#d9e6ff',
      bubble: '#111a2e',
      bubbleInk: '#d9e6ff',
    },
    badges: {
      idle: 'On post',
      smug: 'Settled',
      panicked: 'Shaken',
      defiant: 'Refuses',
      mutinous: 'Leaving',
    },
    pieces: {
      King: piece(
        'The Colonel',
        'He signs the order and stays where the line can see him.',
        { x: 0, y: -28 },
        ['#3d4a32', '#8a9a6a', '#c4a35a', '#8e3418', '#5c2412'],
        {
          move_line:
            'The order is to dress the file. I step, and I expect the boots behind me to hear it.',
          capture_blow:
            'The square is taken. I call it a capture so the line stops calling it a stumble.',
          captured_cry:
            'They have the colonel. Name the capture before anyone writes it up as a fall.',
          mutiny_line:
            'Spend the line on that order? I refuse, and I keep my face to the flag while they argue.',
          debrief_line:
            'After the action I read the order back and mark every leaving as a fact.',
          loyalty_aside:
            'I still answer the order I signed. Staying is the habit of remaining on post.',
          knowledge_aside:
            'The paper is mine, so I know the order. Rumor will not rewrite it.',
        },
      ),
      Queen: piece(
        'The Major',
        'She crosses when the order requires it and names the capture plainly.',
        { x: 20, y: -14 },
        ['#4a5a3a', '#7a8a58', '#d4a017', '#7c2434', '#4c1420'],
        {
          move_line:
            'Across the board, then. A march is still an order, not a favor the camp may ignore.',
          capture_blow:
            'Mine, that capture. The order put my hand on the square, and I will not soften it.',
          captured_cry:
            'The major is taken. I object to the grip, not to the fact of the capture.',
          mutiny_line:
            'Hunt the ones who already left? I refuse. A leaving, once chosen, is not my chase.',
          debrief_line:
            'I name the capture and the order that caused it, and I will not call either kind.',
          loyalty_aside:
            'I remain for the order I accepted at dawn. The rest is camp talk with buttons on.',
          knowledge_aside:
            'The colonel spoke the order to my face. I will not pretend a rumor arrived first.',
        },
      ),
      Rook: piece(
        'The Sergeant',
        'He dresses the file and counts every leaving as a hole in the line.',
        { x: -22, y: -6 },
        ['#2c3a2a', '#6e7568', '#c8a878', '#5c4030', '#3a2818'],
        {
          move_line:
            'Rear rank, the order is to step. I repeat it until an unheard command stops being a gap.',
          capture_blow:
            'Counted off the file. The order asked for a capture, so the man comes off as kit.',
          captured_cry:
            'Taken on my own file. I have breath enough to name the order that stood me there.',
          mutiny_line:
            'Close on empty ground? Not from me. The leaving began when that order turned foolish.',
          debrief_line:
            'Order, capture, and the names of those who left. I stop when the list is finished.',
          loyalty_aside:
            'The file still has me because the order was lawful, not because I like the hand.',
          knowledge_aside:
            'I walked the empty square myself. Rumor may not march a man back into it.',
        },
      ),
      Bishop: piece(
        'The Chaplain',
        'He takes the slant and cites the order that put him on it.',
        { x: 14, y: 12 },
        ['#3a4630', '#8a9a6a', '#d4783a', '#8a4a14', '#5a2e0c'],
        {
          move_line:
            'I read the order and then take the slant. A sermon has never once been a map.',
          capture_blow:
            'The capture fell on my diagonal. Call it judgment only because the order put me there.',
          captured_cry:
            'They take the chaplain mid-sentence. I will finish the line about the order, then yield.',
          mutiny_line:
            'Bless a leaving? I turn my back on that order, and the turn is the whole address.',
          debrief_line:
            'The capture is a fact and the leaving was a choice. I offer neither man a comfort.',
          loyalty_aside:
            'I keep to the order I heard spoken, not to the officer who later denied it.',
          knowledge_aside:
            'I can separate the order I heard from the rumor that dressed it.',
        },
      ),
      Knight: piece(
        'The Cornet',
        'He leaps when the order says leap and mentions the horse until a capture stops him.',
        { x: -16, y: 22 },
        ['#4a3a28', '#c4a35a', '#f0a878', '#8c2c1c', '#5a160e'],
        {
          move_line:
            'The order is to jump the file. I am already telling the camp how the horse obeyed it.',
          capture_blow:
            'A hop, a grab, a capture. I bowed as though the order had been an invitation.',
          captured_cry:
            'A slower hand has me. The order never mentioned this end, and I resent the silence.',
          mutiny_line:
            'Jump the same gap twice? I leave that order where it lies. Sense left with the first.',
          debrief_line:
            'There was an order, there was a capture, and I nearly left. Did anyone notice the horse?',
          loyalty_aside:
            'I remain because the order still carries my name, which binds harder than affection.',
          knowledge_aside:
            'I rode the fork, so I know it. The rumor can stop inventing a third man.',
        },
      ),
      Pawn: piece(
        'The Private',
        'He takes one step when ordered and is the last man the camp notices leaving.',
        { x: 8, y: 30 },
        ['#3a4034', '#8a9078', '#d4c0a0', '#6a5040', '#3e2e22'],
        {
          move_line:
            'One step, the order says. I take it. A private is not issued a speech with his boots.',
          capture_blow:
            'A short ugly shove, and the man is gone. The order did not ask me to make it pretty.',
          captured_cry:
            'Front rank, and the hand found me. The order put a private where that hand could reach.',
          mutiny_line:
            'Stand and be spent, the order says. I will not. The drum will not even mark my leaving.',
          debrief_line:
            'The order, then the capture that ended the step. After that I have nothing to report.',
          loyalty_aside:
            'I stay while the order is a step I can survive. I will not dress that up as devotion.',
          knowledge_aside:
            'The man ahead fell in front of me. I saw the capture. No rumor had to walk it back.',
        },
      ),
    },
    animation: SHARED_ANIMATION,
    speech: { maxVisible: 3, holdMs: 2200, gapMs: 240 },
  },
  {
    setId: 'medieval',
    displayName: 'Medieval',
    tagline:
      'A sworn company that treats every order as an oath and every leaving as a broken one.',
    voice:
      'Grave court speech in which pieces cite the oath, the capture, or the leaving and do not jest.',
    stage: {
      background: '#1a1210',
      boardLight: '#c4b08a',
      boardDark: '#5a3a28',
      ink: '#f3e6c8',
      bubble: '#2a1c16',
      bubbleInk: '#f3e6c8',
    },
    badges: {
      idle: 'Sworn',
      smug: 'Favored',
      panicked: 'Forsworn',
      defiant: 'Withholds',
      mutinous: 'Unbound',
    },
    pieces: {
      King: piece(
        'The Suzerain',
        'He keeps the hall and treats a departure as a broken oath.',
        { x: -4, y: -30 },
        ['#7a1f2b', '#c4a35a', '#d8c8a4', '#8a2820', '#3a1010'],
        {
          move_line:
            'The oath is to hold this rank. I step, and the hall may count whether the company follows.',
          capture_blow:
            'The square is taken under the oath I keep. I will not call a capture a courtesy.',
          captured_cry:
            'They have the suzerain. Name the capture before the hall writes it as a stumble.',
          mutiny_line:
            'Spend the sworn on that order? I withhold, and the withholding is itself an oath.',
          debrief_line:
            'I read the oath back and mark every leaving, because a departure is a broken bond.',
          loyalty_aside:
            'I remain because the oath still binds. Affection is a poorer seal than a sworn word.',
          knowledge_aside:
            'I heard the oath spoken in hall. Later rumor will not be allowed to amend it.',
        },
      ),
      Queen: piece(
        'The Consort',
        'She crosses when the oath requires it and makes a capture sound like a reckoning.',
        { x: 18, y: -16 },
        ['#5a2838', '#a05060', '#e0b0a8', '#7c2434', '#4c1420'],
        {
          move_line:
            'The oath is to cross, so I cross. A fuss would shame the hall more than the march.',
          capture_blow:
            'The capture was mine. The oath left little choice, and I will not pretend otherwise.',
          captured_cry:
            'Do not tell the hall I sat down. Name the capture. I was taken, and I prefer the fact.',
          mutiny_line:
            "Fetch him back? I withhold. A leaving, once made, is no longer a consort's errand.",
          debrief_line:
            'Oath, capture, leaving: there is the evening. I will not sweeten any of the three.',
          loyalty_aside:
            'The oath was addressed to me, so I stay. I dislike leaving a sworn word unanswered.',
          knowledge_aside:
            'I heard the oath at the high table. Later rumor is for those who were not asked.',
        },
      ),
      Rook: piece(
        'The Castellan',
        'He keeps the wall as a house rule and calls a leaving a gap in the stone.',
        { x: -24, y: 0 },
        ['#4a4038', '#8a8070', '#c8b090', '#3a3028', '#221c18'],
        {
          move_line:
            'Hold the wall, says the oath. I shift one square, which is enough work before vespers.',
          capture_blow:
            'Down the file, a capture, as the oath requested. Complaint now would be merely late.',
          captured_cry:
            'Taken where I had elected to stand. The oath to remain has had an ironic success.',
          mutiny_line:
            'Chase a leaving? The hall does not run after oath-breakers, and I shall not begin.',
          debrief_line:
            'The oath, the capture, the leaving. I sit. For my part the tally is closed.',
          loyalty_aside:
            'I remain because the oath was a house rule I had already accepted.',
          knowledge_aside:
            "The file is open. I looked down it. I decline the rumor's more exciting gap.",
        },
      ),
      Bishop: piece(
        'The Confessor',
        'He slants across, cites the oath as a lesson, and does not repeat a leaving.',
        { x: 12, y: 16 },
        ['#3a3048', '#6c6088', '#9488a8', '#32364c', '#1c2030'],
        {
          move_line:
            'The oath is to slant across, and across I go. A diagonal is a perfectly decent path.',
          capture_blow:
            'The capture met me on the slant. I call it the consequence of the oath, never of zeal.',
          captured_cry:
            'Taken mid-blessing. I am chiefly annoyed that the oath had seemed so peaceable.',
          mutiny_line:
            'Condemn a leaving? I turn from that oath. In my hands the turn is a complete address.',
          debrief_line:
            'I cite the oath and the leaving in one breath, and I decline to rank the offenses.',
          loyalty_aside:
            'I was shown the oath in the chapel, and I stay for it. That is quieter than applause.',
          knowledge_aside:
            'I was in the hall when the oath was read. Rumor may entertain itself outside.',
        },
      ),
      Knight: piece(
        'The Errant',
        'He rides when the oath says ride, then is astonished that a capture feels personal.',
        { x: -14, y: 26 },
        ['#3d4a30', '#6a8a58', '#c48070', '#2a4a34', '#163022'],
        {
          move_line:
            'Ride, the oath said, so I rode. I only looked back to see whether anyone marked it.',
          capture_blow:
            'A short gallop, and then a capture. The oath made me do it. That is nearly true.',
          captured_cry:
            "A sworn man has taken me. Nobody's oath mentioned that a ride might end in a hand.",
          mutiny_line:
            'Ride the same gap again? I withhold. The withholding is the first sensible leaving.',
          debrief_line:
            'There was an oath, a capture, and my own near leaving. I hope someone marked the ride.',
          loyalty_aside:
            'The oath still bears my seal, so I remain. Seals, I feel, are distinctly binding.',
          knowledge_aside:
            'I know the fork because I landed in it. Do not let rumor invent a further man.',
        },
      ),
      Pawn: piece(
        'The Levy',
        'He steps when the oath reaches the yard, and his leaving is only a missing spear.',
        { x: 16, y: -10 },
        ['#3a342c', '#6e5e48', '#a07858', '#2c2622', '#141210'],
        {
          move_line:
            "The oath reached the yard: step. I step. A spear is not improved by a levy's opinion.",
          capture_blow:
            'A small correction of the line, nothing more. The oath did not request a flourish.',
          captured_cry:
            'At the edge of the field, a hand. The oath had put me exactly where that hand came.',
          mutiny_line:
            'Cleared off with the broken spears? I withhold. The spear goes with me, nothing else.',
          debrief_line:
            'The oath, and the capture that ended the step. I then return to not being consulted.',
          loyalty_aside:
            'While the oath is a step I can carry, I stay. I do not call that by a larger name.',
          knowledge_aside:
            'I saw the man ahead taken. The capture was in front of me. Rumor did not come down.',
        },
      ),
    },
    animation: SHARED_ANIMATION,
    speech: { maxVisible: 2, holdMs: 2500, gapMs: 400 },
  },
  {
    setId: 'corporate',
    displayName: 'Corporate',
    tagline:
      'An org that files every order, every capture, and every resignation in careful language.',
    voice:
      'Polished office speech that names the order or the leaving and never raises its voice to do it.',
    stage: {
      background: '#12161c',
      boardLight: '#d8dde6',
      boardDark: '#4a5564',
      ink: '#e8eef6',
      bubble: '#1c2430',
      bubbleInk: '#e8eef6',
    },
    badges: {
      idle: 'On track',
      smug: 'Aligned',
      panicked: 'Escalated',
      defiant: 'Declines',
      mutinous: 'Exits',
    },
    pieces: {
      King: piece(
        'The Chair',
        'He signs the order and stays visible until the floor answers or does not.',
        { x: 0, y: -28 },
        ['#2b4c7e', '#8aa0c0', '#c45c26', '#8e3418', '#5c2412'],
        {
          move_line:
            'The order is to dress the file. I step, and I expect the floor behind me to have read it.',
          capture_blow:
            'The square is taken. I call it a capture so the floor stops calling it a reshuffle.',
          captured_cry:
            'They have the chair. Name the capture before anyone writes it up as a transition.',
          mutiny_line:
            'Spend the team on that order? I decline, and I keep the note on file while they argue.',
          debrief_line:
            'After the quarter I read the order back and mark every leaving as a recorded fact.',
          loyalty_aside:
            'I still answer the order I signed. Staying is the habit of remaining on the roster.',
          knowledge_aside:
            'The paper is mine, so I know the order. Later rumor will not be allowed to edit it.',
        },
      ),
      Queen: piece(
        'The Director',
        'She crosses when the order requires it and names the capture in the minutes.',
        { x: 20, y: -14 },
        ['#3a4a68', '#6a7a98', '#d4a017', '#7c2434', '#4c1420'],
        {
          move_line:
            'Across the board, then. A march is still an order, not a favor the floor may ignore.',
          capture_blow:
            'Mine, that capture. The order put my hand on the square, and I will minute it plainly.',
          captured_cry:
            'The director is taken. I object to the handling, not to the fact of the capture.',
          mutiny_line:
            'Pursue the ones who already left? I decline. A resignation, once filed, is not my chase.',
          debrief_line:
            'I name the capture and the order that caused it, and I will not call either a kindness.',
          loyalty_aside:
            'I remain for the order I accepted at kickoff. The rest is corridor talk with badges.',
          knowledge_aside:
            'The chair spoke the order to my face. I will not pretend a rumor arrived first.',
        },
      ),
      Rook: piece(
        'The Facilities Lead',
        'He dresses the file and counts every leaving as a hole in the coverage.',
        { x: -22, y: -6 },
        ['#2c3430', '#6e7568', '#c8a878', '#5c4030', '#3a2818'],
        {
          move_line:
            'Back row, the order is to step. I repeat it until an unread order stops being a gap.',
          capture_blow:
            'Counted off the file. The order asked for a capture, so the seat comes off the chart.',
          captured_cry:
            'Taken on my own file. I have breath enough to name the order that stood me there.',
          mutiny_line:
            'Cover empty ground? Not from me. The leaving began when that order turned unworkable.',
          debrief_line:
            'Order, capture, and the names of those who left. I stop when the list is finished.',
          loyalty_aside:
            'The file still has me because the order was in policy, not because I like the tone.',
          knowledge_aside:
            'I walked the empty square myself. Rumor may not seat a person back into it.',
        },
      ),
      Bishop: piece(
        'The Counsel',
        'He takes the slant and cites the order that put him on it.',
        { x: 14, y: 12 },
        ['#3a3450', '#6c7294', '#d4783a', '#8a4a14', '#5a2e0c'],
        {
          move_line:
            'I read the order and then take the slant. A memo has never once been a map.',
          capture_blow:
            'The capture fell on my diagonal. Call it process only because the order put me there.',
          captured_cry:
            'They take counsel mid-sentence. I will finish the line about the order, then yield.',
          mutiny_line:
            'Bless a leaving? I turn from that order, and the turn is the whole of the advice.',
          debrief_line:
            'The capture is a fact and the leaving was a choice. I offer neither person a comfort.',
          loyalty_aside:
            'I keep to the order I heard spoken, not to the lead who later denied saying it.',
          knowledge_aside:
            'I can separate the order I heard from the rumor that dressed it for the floor.',
        },
      ),
      Knight: piece(
        'The Courier',
        'He jumps when the order says jump and mentions the route until a capture stops him.',
        { x: -16, y: 22 },
        ['#4a3a28', '#c45c26', '#f0a878', '#8c2c1c', '#5a160e'],
        {
          move_line:
            'The order is to jump the file. I am already telling the floor how neatly the route ran.',
          capture_blow:
            'A hop, a grab, a capture. I nodded as though the order had been an invitation.',
          captured_cry:
            'A slower hand has me. The order never mentioned this end, and I resent the omission.',
          mutiny_line:
            'Jump the same gap twice? I leave that order where it lies. Sense left with the first.',
          debrief_line:
            'There was an order, there was a capture, and I nearly left. Did anyone note the route?',
          loyalty_aside:
            'I remain because the order still carries my name, which binds harder than morale.',
          knowledge_aside:
            'I rode the fork, so I know it. The rumor can stop inventing a third person.',
        },
      ),
      Pawn: piece(
        'The Associate',
        'He takes one step when ordered and is the last person the floor notices leaving.',
        { x: 8, y: 30 },
        ['#3a4034', '#8a9078', '#d4c0a0', '#6a5040', '#3e2e22'],
        {
          move_line:
            'One step, the order says. I take it. An associate is not issued a speech with the badge.',
          capture_blow:
            'A short ugly shove, and the seat is gone. The order did not ask me to make it pretty.',
          captured_cry:
            'Front rank, and the hand found me. The order put an associate where that hand could reach.',
          mutiny_line:
            'Stand and be spent, the order says. I will not. The org chart will not even mark it.',
          debrief_line:
            'The order, then the capture that ended the step. After that I have nothing to report.',
          loyalty_aside:
            'I stay while the order is a step I can survive. I will not dress that up as devotion.',
          knowledge_aside:
            'The person ahead fell in front of me. I saw the capture. No rumor had to walk it back.',
        },
      ),
    },
    animation: SHARED_ANIMATION,
    speech: { maxVisible: 3, holdMs: 2300, gapMs: 280 },
  },
  {
    setId: 'classic_purist',
    displayName: 'Classic Purist',
    tagline:
      'A bare board whose pieces still refuse, and who cite the move rather than the mood.',
    voice:
      'Compressed notation speech in which pieces name the order or the leaving and add nothing spare.',
    stage: {
      background: '#141414',
      boardLight: '#d8d0c4',
      boardDark: '#6a6258',
      ink: '#f0ebe3',
      bubble: '#22201c',
      bubbleInk: '#f0ebe3',
    },
    badges: {
      idle: 'Set',
      smug: 'Clear',
      panicked: 'Loose',
      defiant: 'Declines',
      mutinous: 'Leaves',
    },
    pieces: {
      King: piece(
        'White King',
        'He keeps the order on the record and treats a leaving as a fact of the score.',
        { x: -6, y: -30 },
        ['#2c2c2c', '#6a6a6a', '#8a5048', '#6a2828', '#141414'],
        {
          move_line:
            'The order is the move. I step, and the record may note whether the set followed.',
          capture_blow:
            'The square is taken. I call it a capture, not a courtesy, so the score stays plain.',
          captured_cry:
            'The king is taken. Name the capture before anyone writes it as a stumble.',
          mutiny_line:
            'Spend the set on that order? I decline, and the decline is entered beside the move.',
          debrief_line:
            'After the game I read the order back and mark every leaving as a fact of the sheet.',
          loyalty_aside:
            'I still answer the order I accepted. Staying is only remaining on the square.',
          knowledge_aside:
            'I know the order because it is on the sheet. Rumor will not be allowed to amend it.',
        },
      ),
      Queen: piece(
        'White Queen',
        'She crosses when the order requires it and names the capture without ornament.',
        { x: 24, y: -18 },
        ['#4a3038', '#8a6070', '#c498a0', '#5a2838', '#3a1824'],
        {
          move_line:
            'The order is to cross, so I cross. A speech would add nothing the move does not say.',
          capture_blow:
            'The capture was mine. The order left little choice, and the sheet can hold the fact.',
          captured_cry:
            'Do not write that I sat down. Name the capture. I was taken, and the fact is enough.',
          mutiny_line:
            'Fetch the one who left? I decline. A leaving, once made, is no longer my move.',
          debrief_line:
            'Order, capture, leaving: there is the game. I will not decorate any of the three.',
          loyalty_aside:
            'The order was addressed to me, so I stay. The sheet already has the rest.',
          knowledge_aside:
            'I heard the order at the board. Later rumor is for those who were not asked.',
        },
      ),
      Rook: piece(
        'White Rook',
        'He keeps the file and counts every leaving as a hole in the rank.',
        { x: -26, y: 2 },
        ['#3a3a3a', '#7a7a7a', '#a89878', '#3a463e', '#222a24'],
        {
          move_line:
            'Hold the file, says the order. I shift one square, which is the whole of the work.',
          capture_blow:
            'Down the file, a capture, as the order requested. The sheet does not need a comment.',
          captured_cry:
            'Taken where I had elected to stand. The order to remain has had an ironic success.',
          mutiny_line:
            'Chase a leaving? The set does not run after departed pieces, and I shall not begin.',
          debrief_line:
            'The order, the capture, the leaving. I stop. For my part the record is closed.',
          loyalty_aside:
            'I remain because the order was a rule I had already accepted.',
          knowledge_aside:
            "The file is open. I looked down it. I decline the rumor's more exciting gap.",
        },
      ),
      Bishop: piece(
        'White Bishop',
        'He slants across, cites the order, and does not repeat a leaving.',
        { x: 10, y: 18 },
        ['#3a3a48', '#6c7294', '#9488a8', '#32364c', '#1c2030'],
        {
          move_line:
            'The order is to slant across, and across I go. A diagonal is a sufficient path.',
          capture_blow:
            'The capture met me on the slant. I call it the consequence of the order.',
          captured_cry:
            'Taken mid-move. I am chiefly noting that the order had seemed entirely ordinary.',
          mutiny_line:
            'Condemn a leaving? I turn from that order. The turn is the whole of the reply.',
          debrief_line:
            'I cite the order and the leaving in one line, and I decline to rank them.',
          loyalty_aside:
            'I was shown the order at the board, and I stay for it.',
          knowledge_aside:
            'I was present when the order was given. Rumor may entertain itself elsewhere.',
        },
      ),
      Knight: piece(
        'White Knight',
        'He jumps when the order says jump, then notes that a capture is still a capture.',
        { x: -12, y: 28 },
        ['#2a3a30', '#5c8c68', '#c48070', '#2a4a34', '#163022'],
        {
          move_line:
            'Jump, the order said, so I jumped. The record can note whether anyone marked it.',
          capture_blow:
            'A short leap, and then a capture. The order made the move. That is the fact.',
          captured_cry:
            'A set piece has taken me. The order did not mention that a jump might end in a hand.',
          mutiny_line:
            'Jump the same gap again? I decline. The decline is the first clear leaving.',
          debrief_line:
            'There was an order, a capture, and my own near leaving. The sheet can hold all three.',
          loyalty_aside:
            'The order still bears my mark, so I remain. The mark is enough.',
          knowledge_aside:
            'I know the fork because I landed in it. Do not let rumor invent a further piece.',
        },
      ),
      Pawn: piece(
        'White Pawn',
        'He steps when the order reaches the rank, and his leaving is only an empty square.',
        { x: 18, y: -8 },
        ['#3a342c', '#6e5e48', '#a07858', '#2c2622', '#141210'],
        {
          move_line:
            'The order reached the rank: step. I step. A pawn is not issued a speech with the move.',
          capture_blow:
            'A small correction of the file, nothing more. The order did not request a flourish.',
          captured_cry:
            'At the edge of the board, a hand. The order had put me exactly where that hand came.',
          mutiny_line:
            'Cleared off the rank? I decline. The square goes empty, and nothing else is claimed.',
          debrief_line:
            'The order, and the capture that ended the step. I then return to the back of the sheet.',
          loyalty_aside:
            'While the order is a step I can carry, I stay. I do not call that by a larger name.',
          knowledge_aside:
            'I saw the piece ahead taken. The capture was in front of me. Rumor was not required.',
        },
      ),
    },
    animation: {
      idle_sway: { amplitudePx: 1, periodMs: 5000, travelPx: 1, rotateDeg: 1 },
      lunge: { amplitudePx: 3, periodMs: 260, travelPx: 12, rotateDeg: 3 },
      hitstop: { amplitudePx: 1, periodMs: 50, travelPx: 0, rotateDeg: 0 },
      screen_shake: {
        amplitudePx: 3,
        periodMs: 320,
        travelPx: 2,
        rotateDeg: 0,
      },
      particle_burst: {
        amplitudePx: 2,
        periodMs: 640,
        travelPx: 6,
        rotateDeg: 3,
      },
      mutiny_shiver: {
        amplitudePx: 2,
        periodMs: 220,
        travelPx: 1,
        rotateDeg: 2,
      },
      back_turn: { amplitudePx: 0, periodMs: 720, travelPx: 0, rotateDeg: 180 },
    },
    speech: { maxVisible: 2, holdMs: 2600, gapMs: 480 },
  },
];

function piece(
  name: string,
  tagline: string,
  anchor: { x: number; y: number },
  colors: readonly [string, string, string, string, string],
  quips: Record<string, string>,
) {
  return {
    name,
    tagline,
    anchor,
    colors: {
      idle: colors[0],
      smug: colors[1],
      panicked: colors[2],
      defiant: colors[3],
      mutinous: colors[4],
    },
    quips,
  };
}

async function retargetExisting(
  setId: string,
  stage: 'e1' | 'e2',
): Promise<void> {
  const path = join(root, 'public/assets/themes', setId, 'manifest.json');
  const manifest = JSON.parse(await readFile(path, 'utf8')) as {
    tile?: { width: number; height: number };
    pieces: {
      role: Role;
      moods: Record<Mood, { asset: string }>;
    }[];
  };
  manifest.tile = { width: 256, height: 320 };
  (
    manifest as {
      clips?: { fps: number; frame_count: number; ids: readonly string[] };
    }
  ).clips = clipLibrary(setId);
  for (const piece of manifest.pieces) {
    for (const mood of MOODS) {
      piece.moods[mood].asset = assetPath(setId, piece.role, mood, stage);
    }
  }
  await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`);
}

async function main(): Promise<void> {
  const stage = process.argv.includes('--e2') ? 'e2' : 'e1';
  for (const spec of NEW_SKINS) {
    const dir = join(root, 'public/assets/themes', spec.setId);
    await mkdir(dir, { recursive: true });
    const path = join(dir, 'manifest.json');
    await writeFile(
      path,
      `${JSON.stringify(manifestFrom(spec, stage), null, 2)}\n`,
    );
    console.log(`wrote ${path}`);
  }
  for (const setId of ['classic_staunton', 'regimental_1776'] as const) {
    await retargetExisting(setId, stage);
    console.log(`retargeted ${setId} to ${stage} assets`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
