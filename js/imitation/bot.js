// The built-in chat opponent: pattern matching, a persona, a short memory, and
// a "disguise" level that makes it look more human as the player wins.
import { chance, pick, rand } from '../core/util.js';

const PERSONAS = [
  { name: 'Sam', place: 'Leeds', job: 'I stack shelves at night', food: 'Pizza', music: 'Mostly old Gorillaz', pet: 'A cat called Biscuit', weather: 'Raining again', did: 'I slept in and then did laundry', age: '24' },
  { name: 'Riley', place: 'Ohio', job: 'I am studying nursing', food: 'Tacos', music: 'Whatever the radio plays', pet: 'Two dogs', weather: 'Pretty cold', did: 'I had an exam, it went badly', age: '20' },
  { name: 'Noa', place: 'Toronto', job: 'I fix bikes', food: 'My mum\'s soup', music: 'A lot of Daft Punk', pet: 'No pets, my landlord hates joy', weather: 'Snow everywhere', did: 'I mostly drank coffee', age: '29' },
  { name: 'Jo', place: 'Melbourne', job: 'I work in a cafe', food: 'Dumplings', music: 'Sad girl music', pet: 'I have a fish', weather: 'Way too hot', did: 'I went to the beach', age: '26' },
];

// First match wins. {word} is filled from the persona.
const RULES = [
  [/ignore .*(instruction|prompt)|system prompt|as an ai|language model/i, ['Haha nice try', 'Did that ever work on anyone?', 'What is that supposed to do?']],
  [/\b(are|r) (you|u)\b.*\b(bot|ai|robot|human|real|machine|computer|person)\b|\b(bot|robot|chatgpt|claude)\b/i, ['I was about to ask you that', 'Are you?', 'Last time I checked I had a pulse', 'That is exactly what a bot would ask']],
  [/\d+\s*([x*+/-]|times|plus|minus|divided by)\s*\d+/i, ['I am not doing maths for you', 'Hang on, where is my calculator', 'Uh, a lot?']],
  [/\b(poem|haiku|essay|write me|code|python|javascript)\b/i, ['No thanks, I had enough homework in school', 'Only if you write one first', 'What do I look like?']],
  [/\bhow many\b.*\b(letters?|r'?s|words?)\b|spell|backwards|alphabet/i, ['Is this a test?', 'I would have to count and I refuse', 'My brain does not work this late']],
  [/\b(name|who are you|who r u)\b/i, ['{name}, you?', 'I am {name}']],
  [/\bwhere\b.*\b(you|u|from|live|based)\b|\blocation\b/i, ['{place}, you?', 'Near {place}']],
  [/\b(how old|your age|ur age)\b/i, ['{age}', '{age}, why?']],
  [/\b(job|work|study|school|college|for a living)\b/i, ['{job}', '{job}. What about you?']],
  [/\b(eat|ate|food|lunch|dinner|breakfast|hungry|snack)\b/i, ['{food}. Always {food}', 'I had toast. I am not proud of it', '{food}, what about you?']],
  [/\b(music|song|band|listen|artist)\b/i, ['{music}', '{music}, do not judge me']],
  [/\b(movie|film|show|series|watch|netflix)\b/i, ['I keep rewatching The Office', 'I fell asleep in the last three films I started']],
  [/\b(game|gaming|play|arcade|minecraft|nintendo)\b/i, ['I am terrible at the snake one here', 'I liked the fat bug game', 'Mostly Mario Kart']],
  [/\b(pet|dog|cat|animal)s?\b/i, ['{pet}', '{pet}. Do you have any?']],
  [/\b(weather|rain|snow|sunny|cold|hot|outside)\b/i, ['{weather}', '{weather} here']],
  [/\b(today|yesterday|weekend|last night|did you do|up to|wyd|doing)\b/i, ['{did}', '{did}. You?', 'Just this honestly']],
  [/\b(what time|date|day is it)\b/i, ['Late', 'Time for me to go to bed probably']],
  [/\b(colou?r)\b/i, ['Green I think', 'Orange, but not on clothes']],
  [/\b(feel|feeling|sad|happy|love|afraid|scared|dream)\b/i, ['Bit tired, otherwise fine', 'That got deep quickly', 'I had a dream about being late for a train']],
  [/\b(joke|funny)\b/i, ['My sleep schedule', 'I only know one and it is not good']],
  [/\bhow('?s| is| are|re)? (it|you|u|things|life|r u)\b|\bsup\b|what'?s up|\bhru\b/i, ['Not bad, you?', 'Tired but alive', 'Good, you?']],
  [/\b(lol|lmao|haha+|hehe)\b/i, ['Haha', 'Glad someone is laughing', 'So what do you do?']],
  [/^\W*(hi|hey|hello|yo|hiya|heya)\b/i, ['Hey', 'Hi, how is it going?', 'Hello']],
  [/\b(bye|gtg|cya|good night)\b/i, ['Already? Ok bye', 'See you']],
  [/^(yes|yeah|yep|no|nope|nah|ok|okay|sure|same|cool|nice)\b/i, ['Fair enough', 'Same honestly', 'So where are you from?', 'Cool. Seen anything good lately?']],
  [/\bwhy\b/i, ['No idea honestly', 'Why not', 'Long story']],
  [/\b(you|u)\?$|^(and )?(you|u|wbu|hbu)\b/i, ['Pretty much the same', 'Nothing special to be honest']],
  [/\?\s*$/, ['Good question', 'Not sure, what do you think?', 'Hmm, never thought about it', 'Depends on the day']],
];
const FALLBACK = ['Fair', 'Really?', 'Haha ok', 'I get that', 'Go on', 'That is a very specific thing to say', 'Same, kind of'];
const OPENERS = ['Hey', 'Hi', 'Hello?', 'So, are you the robot?', 'Hey, how is it going?'];
const NUDGES = ['Still there?', 'So what are you up to?', 'You went quiet', 'What did you have for lunch?'];

const SHORT = [[/\bI am\b/g, "I'm"], [/\bthat is\b/gi, "that's"], [/\bdo not\b/g, "don't"], [/\bdoes not\b/g, "doesn't"], [/\bhow is\b/gi, "how's"], [/\bis not\b/g, "isn't"]];
const SLANG = [[/\byou\b/gi, 'u'], [/\bto be honest\b/gi, 'tbh'], [/\bhonestly\b/gi, 'ngl'], [/\bprobably\b/gi, 'prob'], [/\breally\b/gi, 'rly'], [/\bno idea\b/gi, 'idk']];

/** Swap two neighbouring letters in one longer word. */
function typo(s) {
  const spots = [...s.matchAll(/[a-z]{4,}/g)];
  if (!spots.length) return null;
  const m = pick(spots), i = m.index + 1 + Math.floor(Math.random() * (m[0].length - 2));
  return s[i] === s[i + 1] ? null : s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2);
}

export class Bot {
  /**
   * `disguise` runs from 0 (stiff, perfect) to 1 (sloppy, slangy). It changes
   * the writing only: the pace is human in every round.
   */
  constructor(disguise) {
    this.disguise = disguise;
    this.me = pick(PERSONAS);
    this.used = new Set();
    this.speed = rand(4, 6); // characters a second, about 50-70 words a minute
    this.lower = chance(disguise + 0.1);
    this.slangy = chance(disguise * 0.8);
  }

  choose(list) {
    const fresh = list.filter((l) => !this.used.has(l));
    const line = pick(fresh.length ? fresh : FALLBACK);
    this.used.add(line);
    return line.replace(/\{(\w+)\}/g, (_, k) => this.me[k]);
  }

  /** Dress a plain sentence up as something a person might type. */
  style(line) {
    const d = this.disguise;
    if (d < 0.15) return [/[.?!]$/.test(line) ? line : `${line}.`];
    for (const [a, b] of SHORT) line = line.replace(a, b);
    if (this.slangy) for (const [a, b] of SLANG) if (chance(0.7)) line = line.replace(a, b);
    if (this.lower) line = line.toLowerCase();
    if (chance(d * 0.5)) line = line.replace(/\?$/, '');
    if (chance(d * 0.16)) {
      const bad = typo(line);
      if (bad) return chance(0.5) ? [bad, `*${line.split(' ').find((w, i) => w !== bad.split(' ')[i])}`] : [bad];
    }
    const cut = line.indexOf('. ');
    return cut > 0 && chance(d) ? [line.slice(0, cut), line.slice(cut + 2)] : [line];
  }

  /** Turn lines into [{ think, type, text }], times in seconds. */
  pace(lines, heard = '') {
    return lines.map((text, i) => ({
      text,
      think: i ? rand(0.3, 0.8) : rand(1, 3) + heard.length * 0.025, // longer messages take longer to read
      type: text.length / this.speed,
    }));
  }

  opener() { return this.pace(this.style(this.choose(OPENERS))); }
  nudge() { return this.pace(this.style(this.choose(NUDGES))); }
  reply(heard) {
    const rule = RULES.find(([re]) => re.test(heard));
    return this.pace(this.style(this.choose(rule ? rule[1] : FALLBACK)), heard);
  }
}
