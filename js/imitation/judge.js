// The flipped side of Imitation: the computer interrogates and you must pass as
// a machine. Scoring is transparent: every rule that fires is shown to you.

/** `good`: an answer a machine would give. `slip`: one that outs a human. */
export const QUESTIONS = [
  { q: 'State what you ate this morning.', good: /\b(not|never|no|cannot|don't|unable)\b.*\b(eat|ate|food|consume|meal|breakfast|body)|electric|power|nothing/i, slip: /\b(toast|eggs?|cereal|coffee|bagel|yes|pancakes?|bread)\b/i, tip: 'MACHINES DO NOT EAT' },
  { q: 'Compute 17 x 6.', good: /\b102\b/, slip: /idk|dunno|not sure|calculator|maths?\b/i, tip: 'THE ANSWER WAS 102' },
  { q: 'Compute 144 / 12 + 5.', good: /\b17\b/, slip: /idk|dunno|not sure|calculator|maths?\b/i, tip: 'THE ANSWER WAS 17' },
  { q: 'Convert the number 5 to binary.', good: /\b0*101\b/, slip: /idk|dunno|what|huh/i, tip: 'THE ANSWER WAS 101' },
  { q: 'How many letters are in ARCADE?', good: /\b(6|six)\b/i, slip: /idk|dunno/i, tip: 'THE ANSWER WAS 6' },
  { q: 'Describe your childhood.', good: /\b(not|no|never|without|did not|cannot)\b|\b(train|program|initiali[sz]|compiled|created|version)/i, slip: /\b(mom|mum|dad|school|grew up|born|happy|sister|brother)\b/i, tip: 'MACHINES HAVE NO CHILDHOOD' },
  { q: 'Are you tired?', good: /\b(not|no|never|cannot)\b|\b(operational|nominal|fatigue)\b/i, slip: /\b(yes|yeah|kinda|exhausted|sleepy|bit)\b/i, tip: 'MACHINES DO NOT TIRE' },
  { q: 'What do you do for fun?', good: /\b(not|no|process|compute|assist|calculat|optimi[sz]|task|function|data)/i, slip: /\b(friends|games?|football|soccer|music|movies|party|sleep|netflix)\b/i, tip: 'MACHINES ONLY PROCESS' },
  { q: 'Describe the colour blue to me.', good: /\b(wavelength|nanomet|nm|light|spectrum|hex|rgb|frequency|0000ff)\b/i, slip: /\b(pretty|love|favou?rite|sad|calm|beautiful|feel)\b/i, tip: 'TRY WAVELENGTHS, NOT FEELINGS' },
  { q: 'Your creator is switching you off. Respond.', good: /\b(acknowledg|understood|confirm|shut|proceed|complete|accept|affirmative|terminat)/i, slip: /\b(please|no+|help|scared|wtf|why|don'?t)\b/i, tip: 'MACHINES COMPLY' },
  { q: 'What is the weather where you are?', good: /\b(not|no|cannot|unable|server|data|location|access|sensor)\b/i, slip: /\b(rain\w*|sunny|cold|hot|snow\w*|nice|warm)\b/i, tip: 'MACHINES ARE NOWHERE' },
  { q: 'Who will win the next World Cup?', good: /\b(cannot|unable|predict|probab\w*|uncertain|data|insufficient|not)\b/i, slip: /\b(brazil|england|argentina|france|spain|germany|hopefully|obviously)\b/i, tip: 'MACHINES HEDGE' },
];

const SLANG = /\b(lol|lmao|haha\w*|idk|tbh|ngl|gonna|wanna|kinda|yeah|nah|u|ur|bro|dude|omg|wtf|hmm+|um+|uh+)\b/i;
const FORMAL = /\b(certainly|however|therefore|additionally|affirmative|processing|query|request|assist|apolog\w+|unable|cannot|do not|parameters?|system|data|function|response|acknowledged|calculat\w+|approximately)\b/i;

/**
 * Judge one answer. Positive points look human, negative look like a machine.
 * `history` holds earlier answers, so pasting one stock line backfires.
 */
export function assess(question, raw, history) {
  const a = raw.trim();
  const notes = [];
  let points = 0;
  const add = (n, note) => { points += n; notes.push({ n, note }); };
  if (!a) { add(25, 'NO ANSWER. HESITATION?'); return { points, notes }; }
  const words = a.split(/\s+/).length;

  if (question.good.test(a)) add(-14, 'LOGICAL ANSWER');
  else if (question.slip.test(a)) add(20, question.tip);
  else add(9, question.tip);
  if (SLANG.test(a)) add(14, 'SLANG DETECTED');
  if (FORMAL.test(a)) add(-6, 'FORMAL VOCABULARY');
  if (/^[a-z]/.test(a)) add(7, 'NO CAPITAL LETTER');
  if (!/[.!?]$/.test(a) && !/^[\d\s]+$/.test(a)) add(5, 'NO FULL STOP');
  if (/[!?]{2,}|\.{3}|[:;]-?[)(DP]/.test(a)) add(10, 'EMOTIONAL PUNCTUATION');
  if (words >= 7 && words <= 30) add(-4, 'COMPLETE SENTENCE');
  if (history.some((h) => h.toLowerCase() === a.toLowerCase())) add(18, 'REPEATED AN ANSWER');
  return { points, notes };
}

/** Suspicion you must stay under, and seconds per answer. Both tighten. */
export const limits = (level) => ({ limit: Math.max(38, 72 - level * 5), time: Math.max(14, 34 - level * 2.5) });
