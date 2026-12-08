import { DAY_MS, SESSIONS_PER_DAY } from './constants.ts';
import { parseDateKey, parseSessionId } from './phases.ts';
import type { CaseDefinition } from './types.ts';

export const CASES: CaseDefinition[] = [
  {
    id: 'case-001',
    title: 'The People v. the Group Project',
    scenario:
      'The People v. the Group Project. One student did all the work, one renamed the file, and one has been researching in the group chat since September. Court is now in session.',
    category: 'School',
    difficulty: 'mild',
    exhibit: 'briefcase',
    tags: ['group-work', 'deadlines'],
  },
  {
    id: 'case-002',
    title: "Exhibit A: The Substitute's Seating Chart",
    scenario:
      'The substitute left a laminated seating chart that places you between your crush and the loudest chip bag in the district. The chart has been entered into evidence without objection.',
    category: 'School',
    difficulty: 'spicy',
    exhibit: 'clown-nose',
    tags: ['substitute', 'seating'],
  },
  {
    id: 'case-003',
    title: 'The Case of the Missing Hall Pass',
    scenario:
      'Charge: grand theft hallway. The only hall pass has vanished, the bathroom key is on a lanyard, and three students are now claiming diplomatic immunity. The bell rings in forty seconds.',
    category: 'School',
    difficulty: 'chaotic',
    exhibit: 'rubber-chicken',
    tags: ['hallway', 'bathroom-pass'],
  },
  {
    id: 'case-004',
    title: 'The People v. the Save File',
    scenario:
      'The People v. the save file. You were ninety hours into the campaign when your little cousin asked to just try it for two minutes. The clouds saved. Your progress did not.',
    category: 'Gaming',
    difficulty: 'mild',
    exhibit: 'tiny-robot',
    tags: ['save-data', 'family'],
  },
  {
    id: 'case-005',
    title: 'Loot Box v. Grocery Budget',
    scenario:
      'The court recognizes the loot box that cost more than your actual groceries. The defense argues it was basically furniture. The prosecution has prepared a slideshow of ramen receipts.',
    category: 'Gaming',
    difficulty: 'spicy',
    exhibit: 'trophy',
    tags: ['microtransactions', 'budget'],
  },
  {
    id: 'case-006',
    title: 'The Final Boss of House Rules',
    scenario:
      'The group has invoked a house rule that was never written down and has now been explained three different ways. Someone flipped the board. Someone else says that was part of the game.',
    category: 'Gaming',
    difficulty: 'chaotic',
    exhibit: 'angry-goose',
    tags: ['house-rules', 'board-games'],
  },
  {
    id: 'case-007',
    title: 'The People v. the Autocorrect',
    scenario:
      'The People v. autocorrect. It changed a simple scheduling text into a heartfelt confession to the entire team. Autocorrect claims it was just suggesting options. The read receipts disagree.',
    category: 'Tech',
    difficulty: 'mild',
    exhibit: 'tiny-robot',
    tags: ['autocorrect', 'messaging'],
  },
  {
    id: 'case-008',
    title: 'Update Required. Resistance Futile.',
    scenario:
      'Your device has scheduled a mandatory update during the exact seven minutes you have to make a video call. It needs to restart to improve your experience. The court would like to see those improvements.',
    category: 'Tech',
    difficulty: 'spicy',
    exhibit: 'wifi-router',
    tags: ['updates', 'video-call'],
  },
  {
    id: 'case-009',
    title: 'The Printer Has Demands',
    scenario:
      'The office printer has jammed, unjammed itself, and now displays a single blinking error code that looks like a tiny face. It has printed forty copies of the same blank page as a warning.',
    category: 'Tech',
    difficulty: 'chaotic',
    exhibit: 'dumpster-fire',
    tags: ['printer', 'office'],
  },
  {
    id: 'case-010',
    title: 'The People v. the Group Chat',
    scenario:
      'You posted one vacation photo and the group chat has already opened a formal investigation. The charges are vague, the emoji reactions are numerous, and your read receipt is being entered into evidence.',
    category: 'Relationships',
    difficulty: 'mild',
    exhibit: 'briefcase',
    tags: ['group-chat', 'photos'],
  },
  {
    id: 'case-011',
    title: 'Seen at 2:14 A.M.',
    scenario:
      'The message was opened at 2:14 a.m. and answered at 2:15 a.m. The defense calls it enthusiasm. The prosecution calls it a tactical error. The court calls it extremely relatable.',
    category: 'Relationships',
    difficulty: 'spicy',
    exhibit: 'cat-witness',
    tags: ['texting', 'late-night'],
  },
  {
    id: 'case-012',
    title: 'The Anniversary of the Argument',
    scenario:
      'One partner remembers the anniversary. The other remembers sometime around then. There is a shared calendar, a group reminder, and a duck-shaped sticky note that both claim to have written.',
    category: 'Relationships',
    difficulty: 'chaotic',
    exhibit: 'rubber-duck',
    tags: ['anniversary', 'forgetting'],
  },
  {
    id: 'case-013',
    title: 'The People v. the Reply-All',
    scenario:
      'The People v. the reply-all. A single thanks has reached four hundred colleagues in six departments and one retired employee who would like off the list. The thread is now too powerful to stop.',
    category: 'Work',
    difficulty: 'mild',
    exhibit: 'briefcase',
    tags: ['email', 'reply-all'],
  },
  {
    id: 'case-014',
    title: 'Mandatory Fun',
    scenario:
      'HR has scheduled a mandatory team-building event described only as a surprise. Everyone is wearing the same lanyard and a slightly different expression of dread. Attendance is being tracked.',
    category: 'Work',
    difficulty: 'spicy',
    exhibit: 'trophy',
    tags: ['hr', 'team-building'],
  },
  {
    id: 'case-015',
    title: 'The Calendar Is a Warning',
    scenario:
      'Your manager booked a quick sync that has no agenda, no end time, and a password. The invite includes a poll asking whether this meeting will be useful. It is currently at ninety-two percent no.',
    category: 'Work',
    difficulty: 'chaotic',
    exhibit: 'clown-nose',
    tags: ['meetings', 'calendar'],
  },
  {
    id: 'case-016',
    title: 'The People v. the Office Fridge',
    scenario:
      'The People v. the office fridge. Someone labeled lunch has vanished. The only clue is a single crumb trail leading to a meeting room. The suspect is currently yawning by the coffee machine.',
    category: 'Food',
    difficulty: 'mild',
    exhibit: 'pizza-slice',
    tags: ['office-fridge', 'leftovers'],
  },
  {
    id: 'case-017',
    title: 'Recipe: Just Vibes',
    scenario:
      'The recipe said cook until done. The recipe also said season to taste, use a splash, and bake for a bit. The kitchen now smells like a hypothesis. Dinner is almost ready, allegedly.',
    category: 'Food',
    difficulty: 'spicy',
    exhibit: 'banana',
    tags: ['cooking', 'recipes'],
  },
  {
    id: 'case-018',
    title: 'The Last Slice Is Sacred',
    scenario:
      'The last slice of pizza has been promised to three different people. A kitchen timer, a hand-drawn map, and one very smug dog are all involved. The court asks for a moment of silence.',
    category: 'Food',
    difficulty: 'chaotic',
    exhibit: 'dumpster-fire',
    tags: ['pizza', 'sharing'],
  },
  {
    id: 'case-019',
    title: 'The People v. the Suitcase',
    scenario:
      'The People v. the suitcase. It zipped on the first try at home and has refused all cooperation at the airport. Three strangers are sitting on it. The plane boards in ten minutes.',
    category: 'Travel',
    difficulty: 'mild',
    exhibit: 'tiny-car',
    tags: ['packing', 'airport'],
  },
  {
    id: 'case-020',
    title: 'Gate Changed, Souls Changed',
    scenario:
      'The gate changed twice, the departure time changed three times, and the gate agent has started using the word soon in a threatening tone. The entire terminal is now one shared sigh.',
    category: 'Travel',
    difficulty: 'spicy',
    exhibit: 'wifi-router',
    tags: ['flight-delay', 'airport'],
  },
  {
    id: 'case-021',
    title: 'The Hotel Has Opinions',
    scenario:
      'The hotel ocean view is a poster. The complimentary breakfast is one laughably small muffin. The front desk has connected you to the manager, who is also a poster. Enjoy your stay.',
    category: 'Travel',
    difficulty: 'chaotic',
    exhibit: 'angry-goose',
    tags: ['hotel', 'false-advertising'],
  },
  {
    id: 'case-022',
    title: 'The People v. the Comment Section',
    scenario:
      'The People v. the comment section. A harmless post about soup has become a four-hour debate about civilization. Someone has cited a documentary. Someone else has typed soup is soup.',
    category: 'Internet',
    difficulty: 'mild',
    exhibit: 'wifi-ghost',
    tags: ['comments', 'soup'],
  },
  {
    id: 'case-023',
    title: 'The Algorithm Knows Too Much',
    scenario:
      'You whispered a vague thought near your phone and by dinner you were getting targeted ads for it. The algorithm says it is being helpful. The court would like to know what else it heard.',
    category: 'Internet',
    difficulty: 'spicy',
    exhibit: 'tiny-robot',
    tags: ['algorithm', 'privacy'],
  },
  {
    id: 'case-024',
    title: 'The Influencer Has Left the Chat',
    scenario:
      'A travel vlogger has declared a perfectly ordinary puddle the hidden gem of the city. Three hundred people are now standing in line to look at it. The puddle remains a puddle.',
    category: 'Internet',
    difficulty: 'chaotic',
    exhibit: 'clown-nose',
    tags: ['influencers', 'hype'],
  },
  {
    id: 'case-025',
    title: 'The People v. the Pickup Game',
    scenario:
      'The People v. the pickup game. Nobody can agree on the score, the rules, or whether the guy in the red shirt was even on a team. He has been awarded a medal anyway.',
    category: 'Sports',
    difficulty: 'mild',
    exhibit: 'trophy',
    tags: ['pickup-game', 'scorekeeping'],
  },
  {
    id: 'case-026',
    title: 'Group Chat v. Fantasy League',
    scenario:
      'Your fantasy league has been decided by a delayed stat correction, a dropped catch, and one player who started a defense that no longer exists. The group chat demands a recount.',
    category: 'Sports',
    difficulty: 'spicy',
    exhibit: 'rubber-chicken',
    tags: ['fantasy-league', 'stats'],
  },
  {
    id: 'case-027',
    title: 'The Yard Line of Judgment',
    scenario:
      'The referee called a penalty that has not been invented yet. The crowd is booing in perfect unison. The coach has removed his headset to stare directly into the middle distance.',
    category: 'Sports',
    difficulty: 'chaotic',
    exhibit: 'angry-goose',
    tags: ['referee', 'penalty'],
  },
  {
    id: 'case-028',
    title: 'The People v. the Roomba',
    scenario:
      'Your robot vacuum has begun drafting a formal complaint about the crumbs and has requested a union representative. The court acknowledges that the vacuum is technically a colleague now.',
    category: 'Animals',
    difficulty: 'mild',
    exhibit: 'tiny-robot',
    tags: ['roomba', 'household'],
  },
  {
    id: 'case-029',
    title: 'The Dog Ate the Evidence',
    scenario:
      'The dog ate the evidence. The cat witnessed the evidence being eaten and has refused to testify. A goldfish has been named as a surprise witness, mostly because it was nearby.',
    category: 'Animals',
    difficulty: 'spicy',
    exhibit: 'cat-witness',
    tags: ['pets', 'evidence'],
  },
  {
    id: 'case-030',
    title: 'The Squirrel Is Organized',
    scenario:
      'The squirrel outside the window has arranged the birdseed into a small, perfect pyramid. It is now looking directly at you. The court advises you not to negotiate with it.',
    category: 'Animals',
    difficulty: 'chaotic',
    exhibit: 'rubber-duck',
    tags: ['squirrel', 'wildlife'],
  },
  {
    id: 'case-031',
    title: 'The People v. the Missing Sock',
    scenario:
      'The People v. the missing sock. It went into the laundry alone and came out unaccounted for. A single unmatched sock has been held for questioning. It maintains its innocence.',
    category: 'Home',
    difficulty: 'mild',
    exhibit: 'rubber-duck',
    tags: ['laundry', 'socks'],
  },
  {
    id: 'case-032',
    title: 'Pining for the Plants',
    scenario:
      'The houseplant was watered twice because two people thought nobody had watered it. It is now dramatically drooping beside a small mountain of apology notes. The court smells overcare.',
    category: 'Home',
    difficulty: 'spicy',
    exhibit: 'banana',
    tags: ['houseplants', 'roommates'],
  },
  {
    id: 'case-033',
    title: 'The Roommate Agreement',
    scenario:
      'The roommate agreement has been amended to include a chore wheel, a noise curfew, and a section stating no judgment about the dishes. The dishes are currently winning the argument.',
    category: 'Home',
    difficulty: 'chaotic',
    exhibit: 'dumpster-fire',
    tags: ['roommates', 'chores'],
  },
  {
    id: 'case-034',
    title: 'The People v. the Subscription',
    scenario:
      'The People v. the subscription. You signed up for a free trial, forgot about it, and have been paying for eight months for a service you cannot name. It thanks you for your loyalty.',
    category: 'Money',
    difficulty: 'mild',
    exhibit: 'briefcase',
    tags: ['subscriptions', 'free-trial'],
  },
  {
    id: 'case-035',
    title: 'The Budget Spreadsheet',
    scenario:
      'Your budget spreadsheet has a column labeled miscellaneous that is doing more work than any other column. The court would like an itemized list. The spreadsheet has declined to comment.',
    category: 'Money',
    difficulty: 'spicy',
    exhibit: 'tiny-robot',
    tags: ['budget', 'spreadsheets'],
  },
  {
    id: 'case-036',
    title: 'The Coin Jar Verdict',
    scenario:
      'The coin jar has been raided for laundry, parking, and one questionable vending machine purchase. Everyone denies it. The jar has filed a motion for emotional damages.',
    category: 'Money',
    difficulty: 'chaotic',
    exhibit: 'trophy',
    tags: ['coin-jar', 'savings'],
  },
];

export const CASE_ROTATION_ANCHOR = '2026-01-01';

export function getCaseIndexForDate(dateKey: string): number {
  if (CASES.length === 0) {
    return 0;
  }
  const epochDay = Math.floor(
    (parseDateKey(dateKey) - parseDateKey(CASE_ROTATION_ANCHOR)) / DAY_MS
  );
  return ((epochDay % CASES.length) + CASES.length) % CASES.length;
}

export function getCaseForDate(dateKey: string): CaseDefinition {
  if (CASES.length === 0) {
    throw new Error(
      'CASES is empty. The content agent must add at least one CaseDefinition before the daily docket can run.'
    );
  }
  const index = getCaseIndexForDate(dateKey);
  const caseDefinition = CASES[index];
  if (!caseDefinition) {
    throw new Error(`No case found for ${dateKey} at index ${index}.`);
  }
  return caseDefinition;
}

export function getCaseIndexForSession(sessionId: string): number {
  if (CASES.length === 0) {
    return 0;
  }
  const parsed = parseSessionId(sessionId);
  if (!parsed) {
    throw new Error(
      `Invalid session id "${sessionId}". Expected YYYY-MM-DD-day or YYYY-MM-DD-night.`
    );
  }
  const epochDay = Math.floor(
    (parseDateKey(parsed.dateKey) - parseDateKey(CASE_ROTATION_ANCHOR)) / DAY_MS
  );
  const slot =
    epochDay * SESSIONS_PER_DAY + (parsed.session === 'night' ? 1 : 0);
  return ((slot % CASES.length) + CASES.length) % CASES.length;
}

export function getCaseForSession(sessionId: string): CaseDefinition {
  if (CASES.length === 0) {
    throw new Error(
      'CASES is empty. The content agent must add at least one CaseDefinition before the daily docket can run.'
    );
  }
  const index = getCaseIndexForSession(sessionId);
  const caseDefinition = CASES[index];
  if (!caseDefinition) {
    throw new Error(`No case found for ${sessionId} at index ${index}.`);
  }
  return caseDefinition;
}