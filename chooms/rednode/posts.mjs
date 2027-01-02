// Chooms!'s posts by themselves (docs/design.md, "C3 plan"): who posts each check, the questions
// to REDagent (agent.ask with tools: false, REDnode #54), the spoiler checks, comments with V
// answered first, likes worked out from game time, follows and Choom Requests at their story
// points, and the spending against the daily cap. mod.mjs gives it the game: the district, the
// time, whether V is free to be posted at. Everything it writes goes through the store, stamped
// with the game time, so an older save drops it as it drops V's own posts.

import { createHash } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { cardsFor, moodOf } from './cards.mjs';
import { forbiddenFor, leaks, spoilerWords } from './spoilers.mjs';
import { Store, faceOnly, isOrg, onlyV } from './store.mjs';

/** How long a gang remembers a fight with V, in game seconds: three game days. */
export const FIGHT_MEMORY = 3 * 86400;

/** A gang's chance to post when V has fought it lately: three times the setting, at least 30%; none if gangs are off. */
export const fightChance = (gangChance) => (gangChance > 0 ? Math.min(100, Math.max(30, gangChance * 3)) : 0);

/**
 * The game's top districts, by their record's enum name (TweakDB, `Districts.*`, parentDistrict
 * none), as roster.json names them. The game has three top districts for the Badlands, and two
 * for Dogtown. Morro Rock and the Langley clinic are no one's.
 */
export const DISTRICTS = {
  Watson: 'Watson',
  Westbrook: 'Westbrook',
  Heywood: 'Heywood',
  SantoDomingo: 'Santo Domingo',
  Pacifica: 'Pacifica',
  CityCenter: 'City Center',
  Dogtown: 'Dogtown',
  Dogtown_Brooklyn: 'Dogtown',
  Badlands: 'Badlands',
  NorthBadlands: 'Badlands',
  SouthBadlands: 'Badlands',
};

/** A district record's enum name, readable: "LittleChina" is Little China, "Kabuki_LizziesBar" Lizzies Bar. */
export const placeName = (enumName) => String(enumName ?? '').split('_').pop().replace(/([a-z])([A-Z])/g, '$1 $2');

/** Why a question to REDagent failed, from the host's and REDagent's own words. */
export function problemOf(message) {
  const m = String(message ?? '');
  if (/agent permission|has not allowed/i.test(m)) return 'not-allowed';
  if (/No assistant is running|agent needs the REDnode host/i.test(m)) return 'no-agent';
  if (/daily limit/i.test(m)) return 'agent-cap';
  if (/paused this mod/i.test(m)) return 'agent-paused';
  return 'error';
}

/** The JSON object in an answer, or null. Models sometimes wrap it in a sentence or a code block. */
export function parseAnswer(text) {
  const t = String(text ?? '');
  const i = t.indexOf('{');
  const j = t.lastIndexOf('}');
  if (i < 0 || j < i) return null;
  try {
    const o = JSON.parse(t.slice(i, j + 1));
    return o && typeof o === 'object' ? o : null;
  } catch {
    return null;
  }
}

// --- Likes ----------------------------------------------------------------------------------
// Worked out, never written: a post Chooms! wrote gathers likes over game time, quickly at
// first, more for an account with more followers. Each post's share is fixed by its id, so the
// count is the same every time it is drawn. Hand-written seed posts keep their own counts.

const FANS = { cast: 3000, figure: 8000, delamain: 6000, corp: 300000, gang: 20000 };
const fansOf = (a) => a?.fans ?? FANS[a?.kind] ?? 1000;
const share = (id) => 0.5 + createHash('sha1').update(String(id)).digest()[0] / 255;
const RISE = 4 * 3600; // game seconds

/** The likes a post (or, with `comment`, a comment) has gathered by game time `now`. */
export function grownLikes(item, { now, account, vFans, comment = false }) {
  if (item.seed || (!item.gen && item.by !== 'v') || onlyV(account)) return 0;
  const fans = item.by === 'v' ? vFans : fansOf(account);
  const age = Math.max(0, now - item.at);
  return Math.round(fans * (comment ? 0.002 : 0.03) * share(item.id) * (1 - Math.exp(-age / RISE)));
}

// --- Spending -------------------------------------------------------------------------------

const localDay = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD, the player's own day

/** What Chooms! spent on REDagent today, and a log of what it asked, kept in one file. */
export class Ledger {
  constructor(file) {
    this.file = file;
    this.data = { day: localDay(), usd: 0, log: [] };
    try {
      const d = JSON.parse(readFileSync(file, 'utf8'));
      this.data = { day: String(d.day ?? ''), usd: Number(d.usd) || 0, log: Array.isArray(d.log) ? d.log : [] };
    } catch {
      // first start
    }
  }

  #roll() {
    if (this.data.day !== localDay()) {
      this.data.day = localDay();
      this.data.usd = 0;
    }
  }

  get today() {
    this.#roll();
    return this.data.usd;
  }

  get log() {
    return this.data.log;
  }

  spend(cost) {
    this.#roll();
    this.data.usd += Number(cost) || 0;
    this.#save();
  }

  /** { who, what: 'post' | 'comment' | 'reply' | 'request', text?, cost?, note? } */
  add(entry) {
    this.data.log = [{ at: Date.now(), ...entry }, ...this.data.log].slice(0, 30);
    this.#save();
  }

  #save() {
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data));
    renameSync(`${this.file}.tmp`, this.file);
  }
}

/** Thrown to end a round: the cap is reached, or REDagent cannot answer. */
export class Stop extends Error {
  constructor(kind, message = kind) {
    super(message);
    this.kind = kind;
  }
}

// --- The questions --------------------------------------------------------------------------

const KIND_WORDS = { cast: 'a person', figure: 'a person', delamain: "the AI that runs the Delamain cab company", engram: "Johnny Silverhand's engram, on the chip in V's head", corp: 'a corporation', gang: 'a gang' };

const VOICE = {
  person: 'Write in their own voice, as they would post it.',
  engram: "Write as Johnny Silverhand himself: the rockerboy's engram on the chip in V's head. He sees and hears everything V does, and only V can see or hear him; no one in Night City knows he is there. So he talks to V, never to anyone else, even under someone else's post. Rough, sarcastic, quick to swear, never polite.",
  corp: "Write as the corporation's official account, in its public voice. It knows nothing about V.",
  gang: 'Write as the gang\'s account: one of the crew posting for all of them, in their voice. It knows V only as its cards say.',
};

const STORY_RULE = "Nothing in the story has happened beyond what the cards in the context say; the last card is where they are now. Never mention people, places or events from later in Cyberpunk 2077's story, even ones you know.";

// Their mood now (the user's ask, 2026-11-29): the newest card's Feels and Posts lines, softening
// with the game time since; the second check holds a post to it as well.
const MOOD_RULE = 'Their mood now is the last card\'s Feels and Posts (or Says) lines; each card\'s "when" says how long ago, in game time, it happened. Within the last few days it sets the tone fully. As weeks pass it softens and other things come back into their posts, but it is never forgotten, and the post must never go against it: no jokes or cheer while they grieve, nothing carefree while they are afraid, unless that card allows it.';

// How long ago, in game time, from seconds.
const ago = (s) => (s < 86400 ? 'today' : s < 2 * 86400 ? 'yesterday' : s < 14 * 86400 ? `${Math.floor(s / 86400)} days ago` : s < 60 * 86400 ? `${Math.floor(s / (7 * 86400))} weeks ago` : `${Math.floor(s / (30 * 86400))} months ago`);
const V_RULE = 'V is the player: a merc they know. Mention V only as their cards allow; most posts are about their own life, not about V.';

// Johnny (the user's rule, 2026-11-29): the public record before 2077 always; his own memories
// only as his cards give them back; the present only as his cards say; the future never.
const JOHNNY_RULE = "Johnny's past: the public record from before 2077 (Samurai and their songs, the war in Mexico, the 2023 bombing of Arasaka Tower as history tells it) he may bring up freely; his own memories of those years only as his cards give them back. The present: only what his cards say. The future: never, not even a hint of what is to come, or of how it ends for V or for him. V is the merc whose head he is in.";

const FIGHT_RULE = 'V fought them lately: "fightsWithV" in the context says when, where and how many of theirs V downed or killed. They may call it out, threaten payback, mourn their own or play it down, as this gang would. Unless their cards name V, to them V is only a merc.';

const pronouns = (body) => (body === 'feminine' ? 'she/her' : body === 'masculine' ? 'he/him' : 'they/them');

/**
 * Posts and comments by Chooms!'s accounts. Its parts are passed in, so the offline tests drive
 * it with a stand-in REDagent and set dice:
 *   store, roster, story, cards  the history and the content
 *   general()                    the settings window's General values, read each time
 *   personOn(id)                 whether a person's posts are on in the settings
 *   media(id)                    their images: { images, portrait, body, places: [{ description, activities }] }
 *   ask(prompt, options)         agent.ask
 *   ledger                       a Ledger
 *   picture({ account, photo, scene })  C4: a photo post's picture, { image: { file, alt }, cost },
 *                                or throws with `why` (images.mjs); none: photo posts stay text
 *   gate()                       null when V is free to be posted at, else why not
 *   onChange()                   something the app shows changed
 */
export class Poster {
  constructor({ store, roster, story, cards, general, personOn = () => true, media = () => null, ask, ledger, picture = null, gate = () => null, onChange = () => {}, log = () => {}, rand = Math.random, replyDelayMs = [60000, 120000] }) {
    Object.assign(this, { store, roster, story, cards, general, personOn, media, ask, ledger, picture, gate, onChange, log, rand, replyDelayMs });
    this.byId = new Map(roster.map((a) => [a.id, a]));
    this.johnny = roster.find(onlyV) ?? null;
    this.words = spoilerWords({ cards, story, roster });
    this.where = { district: null, area: null, time: null, day: null };
    this.problem = null; // { kind, text } from the last question that failed, cleared by the next answer
    this.replies = []; // V's posts and comments waiting for an answer: { due, by, post, pid }
    this.chain = Promise.resolve();
  }

  passed() {
    return this.store.data?.story?.points ?? {};
  }

  /** Accounts that may post now, in `district` (roster.json's name, or null off every district's map). */
  candidates(district) {
    const s = this.store;
    const out = { people: [], corps: [], gangs: [] };
    if (!s.data?.story) return out;
    for (const a of this.roster) {
      if (!s.known(a.id) || onlyV(a)) continue; // Johnny never posts (johnnyCanTalk)
      if (isOrg(a)) {
        if (district && a.districts?.includes(district)) (a.kind === 'gang' ? out.gangs : out.corps).push(a);
        continue;
      }
      if (!s.alive(a.id) || !this.personOn(a.id)) continue;
      // Story figures post only for V, once V follows them.
      if (a.kind === 'figure' && !s.relation(a.id).follows) continue;
      out.people.push(a);
    }
    return out;
  }

  /** Whether Johnny may comment now: the save has passed his point, he is on in the settings, and his chance is above 0. */
  johnnyCanTalk() {
    const j = this.johnny;
    return !!j && !!this.store.data?.story && this.store.known(j.id) && this.personOn(j.id) && Number(this.general().johnnyChance) > 0;
  }

  /** The fights V had with a gang in the last FIGHT_MEMORY, newest first, as the questions tell them. */
  fightsWith(gang) {
    const now = this.store.data?.now ?? 0;
    return (this.store.data?.fights ?? [])
      .filter((f) => f.gang === gang && now - f.at <= FIGHT_MEMORY && Object.keys(f.people).length)
      .sort((a, b) => b.at - a.at)
      .map((f) => {
        const s = Store.fightSummary(f);
        return { when: ago(now - f.at), district: s.district, downed: s.downed, killed: s.killed };
      });
  }

  // An account that posted in the last three game hours waits.
  #fresh(id) {
    const now = this.store.data.now;
    return !this.store.data.posts.some((p) => p.by === id && p.gen && now - p.at < 3 * 3600);
  }

  #shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /**
   * Who posts this check: each person with the people's chance, each corporation in the district
   * with the corporation chance, and at most one gang of the district with the gang chance; then
   * at most `maxPerCheck` of them. A gang of the district that V fought lately raises the gang
   * chance (fightChance) and is the one that posts. `force` (Post now) picks one when the dice pick none; `who`
   * picks that account, if it may post.
   */
  pick(district, { force = false, who = null } = {}) {
    const g = this.general();
    const c = this.candidates(district);
    if (who) return [...c.people, ...c.corps, ...c.gangs].filter((a) => a.id === who);
    const roll = (pct) => this.rand() * 100 < pct;
    const won = [...c.people.filter((a) => this.#fresh(a.id) && roll(g.peopleChance)), ...c.corps.filter((a) => this.#fresh(a.id) && roll(g.corpChance))];
    const gangs = c.gangs.filter((a) => this.#fresh(a.id));
    const fought = gangs.filter((a) => this.fightsWith(a.id).length);
    const pool = fought.length ? fought : gangs;
    if (pool.length && roll(fought.length ? fightChance(g.gangChance) : g.gangChance)) won.push(pool[Math.floor(this.rand() * pool.length)]);
    const picked = this.#shuffle(won).slice(0, g.maxPerCheck);
    if (force && !picked.length) {
      const any = [...c.people, ...c.corps, ...(c.gangs.length ? [c.gangs[Math.floor(this.rand() * c.gangs.length)]] : [])];
      if (any.length) picked.push(any[Math.floor(this.rand() * any.length)]);
    }
    return picked;
  }

  #cards(a) {
    return cardsFor(this.cards, a.id, this.passed(), this.story);
  }

  // Their mood now, for the second check: the last card's Feels and Posts, and when it happened.
  #mood(a) {
    const last = this.#cards(a).at(-1);
    if (!last) return null;
    return { feels: moodOf(last.text), when: last.point === 'start' ? 'before the story' : last.at == null ? 'some time ago' : ago(Math.max(0, this.store.data.now - last.at)) };
  }

  // What a question says about the account: who they are, their cards for this save, their last posts.
  #about(a) {
    const s = this.store;
    const story = s.data.story;
    const out = {
      account: { name: a.name, handle: `@${a.handle}`, is: KIND_WORDS[a.kind] ?? 'a person', tag: a.tag ?? null, bio: a.bio ?? '', home: a.home ?? null, districts: a.districts },
      cards: this.#cards(a).map(({ point, text, at }) => ({ point, when: point === 'start' ? 'before the story' : at == null ? 'some time ago' : ago(Math.max(0, s.data.now - at)), text })),
      ...(onlyV(a)
        ? { theirRecentComments: s.data.posts.flatMap((p) => p.comments.filter((c) => c.by === a.id)).sort((x, y) => y.at - x.at).slice(0, 3).map((c) => c.text) }
        : { theirRecentPosts: s.data.posts.filter((p) => p.by === a.id && s.seedShows(p, a.id)).sort((x, y) => y.at - x.at).slice(0, 3).map((p) => p.text) }),
      now: { district: this.where.district, area: this.where.area, time: this.where.time, day: this.where.day },
    };
    if (a.kind === 'gang') {
      const fights = this.fightsWith(a.id);
      if (fights.length) out.fightsWithV = fights;
    }
    if (onlyV(a)) {
      out.v = { pronouns: pronouns(story?.body), relation: "he is on the chip in V's head" };
    } else if (!isOrg(a)) {
      const r = s.relation(a.id);
      out.v = { pronouns: pronouns(story?.body), relation: r.request === 'accepted' ? 'V is their choom on Chooms!' : r.followsV ? 'they follow V on Chooms!' : 'they know V' };
    }
    return out;
  }

  #voice(a) {
    return VOICE[isOrg(a) || onlyV(a) ? a.kind : 'person'];
  }

  // A person's photo for this post, by the weights, if their images allow one: a selfie at one of
  // their places, or them doing one of its activities (which needs their body image). C4 makes
  // the picture from the scene line; until then the post is shown as text. Delamain has no body
  // and no places: his photo is his face from the portrait, its look changed to fit the post,
  // with the weights of a selfie and an activity together.
  #photo(a) {
    if (isOrg(a)) return { kind: 'text' };
    const m = this.media(a.id);
    const g = this.general();
    if (faceOnly(a)) {
      if (!m?.images || !m.portrait) return { kind: 'text' };
      const [t, f] = [g.weightText, (Number(g.weightSelfie) || 0) + (Number(g.weightActivity) || 0)].map((x) => Math.max(0, Number(x) || 0));
      return t + f > 0 && this.rand() * (t + f) >= t ? { kind: 'face' } : { kind: 'text' };
    }
    if (!m?.images || !m.portrait || !m.places?.length) return { kind: 'text' };
    const all = m.places.map((p, i) => ({ ...p, i }));
    // Their last photo at a place: the next waits placeGapDays of game time, and is somewhere else
    // (unless they have only one place).
    const last = this.store.data.posts.filter((p) => p.by === a.id && (p.kind === 'selfie' || p.kind === 'activity')).sort((x, y) => y.at - x.at)[0];
    const gap = Math.max(0, Number(g.placeGapDays) || 0) * 86400;
    const same = (pl) => (last?.placeKey ? pl.key === last.placeKey : pl.i === last?.place);
    const open = last && this.store.data.now - last.at < gap ? [] : all.length > 1 && last ? all.filter((pl) => !same(pl)) : all;
    const withActs = open.filter((p) => p.activities?.length);
    const w = [g.weightText, open.length ? g.weightSelfie : 0, m.body && withActs.length ? g.weightActivity : 0].map((x) => Math.max(0, Number(x) || 0));
    if (!(w[1] + w[2] > 0)) return { kind: 'text' };
    let r = this.rand() * (w[0] + w[1] + w[2]);
    if (!(r >= 0) || r < w[0]) return { kind: 'text' };
    r -= w[0];
    if (r < w[1]) {
      const p = open[Math.floor(this.rand() * open.length)];
      return { kind: 'selfie', place: p.i, placeKey: p.key ?? null, description: p.description || 'one of their places' };
    }
    const p = withActs[Math.floor(this.rand() * withActs.length)];
    return { kind: 'activity', place: p.i, placeKey: p.key ?? null, description: p.description || 'one of their places', activity: p.activities[Math.floor(this.rand() * p.activities.length)] };
  }

  // One question, counted against the cap. A refusal names what is wrong (problemOf) and ends the
  // round. The second check of an answer already paid for runs even past the cap, so a post is
  // never thrown away half done; the next post waits for tomorrow.
  async #ask(prompt, context, model, { capped = true } = {}) {
    const g = this.general();
    if (capped && this.ledger.today >= g.dailyCapUsd) throw new Stop('cap');
    let res;
    try {
      res = await this.ask(prompt, { context, tools: false, model });
    } catch (err) {
      const msg = String(err?.message ?? err);
      this.problem = { kind: problemOf(msg), text: msg };
      throw new Stop(this.problem.kind, msg);
    }
    this.problem = null;
    const cost = Number(res?.cost) || 0;
    this.ledger.spend(cost);
    return { text: String(res?.text ?? ''), cost };
  }

  // The second check: a cheap model reads the text against the story points passed and not, and
  // against their mood now (the last card's Feels and Posts, and how long ago it came).
  async #check(a, text) {
    const passed = this.passed();
    const done = this.story.points.filter((p) => p.id in passed).map((p) => p.note);
    const notYet = this.story.points.filter((p) => !(p.id in passed)).map((p) => p.note);
    const mood = this.#mood(a);
    const prompt = [
      `Check one post on Chooms!, a social feed in Cyberpunk 2077's Night City, for spoilers. It is by ${a.name}. The player's story has reached only the points in "done"; those in "notYet" have not happened. Does the post mention, hint at or depend on anything that has not happened yet, or that ${a.name} could not know by now? Public facts about Night City are fine.`,
      onlyV(a) ? 'It is a comment only V sees, by the engram in V\'s head: any hint at what is to come, or at how the story ends for V or for him, counts as a leak.' : '',
      mood ? `Also: "mood" is how ${a.name} feels now and how they post, from something that happened "when" in game time. Is the post's tone plainly against it, such as a joke or cheer while they grieve? A mood from weeks ago may have softened; only a plain clash counts.` : '',
      'Answer only with JSON: {"leak": true or false, "offTone": true or false, "why": "a few words"}.',
    ].filter(Boolean).join(' ');
    const res = await this.#ask(prompt, { post: text, by: a.name, done, notYet, ...(mood ? { mood } : {}) }, 'haiku', { capped: false });
    const o = parseAnswer(res.text);
    return { leak: o?.leak === true, offTone: !!mood && o?.offTone === true, why: String(o?.why ?? '').slice(0, 120), cost: res.cost };
  }

  // Asks, checks, and asks once more if the answer is thrown away. Returns { answer, cost, why }.
  async #write(a, prompt, context) {
    const forbidden = forbiddenFor(this.words, this.passed());
    let cost = 0;
    let why = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await this.#ask(attempt ? `${prompt}\n\nYour last answer was thrown away (${why}). Write a different one.` : prompt, context, this.general().postModel);
      cost += res.cost;
      const ans = parseAnswer(res.text);
      if (typeof ans?.text !== 'string' || !ans.text.trim()) {
        why = 'it was not the JSON asked for';
        continue;
      }
      const found = leaks(`${ans.text} ${ans.scene ?? ''}`, forbidden);
      if (found.length) {
        why = `it named ${found.join(', ')}, which has not come up in the story yet`;
        this.log(`${a.name}: an answer thrown away: it named ${found.join(', ')}`);
        continue;
      }
      // Always for Johnny, who is the most tempted to bring up what the model knows of the story.
      if (this.general().secondCheck || onlyV(a)) {
        const chk = await this.#check(a, ans.text);
        cost += chk.cost;
        if (chk.leak) {
          why = `it gave away something that has not happened yet: ${chk.why}`;
          this.log(`${a.name}: an answer thrown away by the check: ${chk.why}`);
          continue;
        }
        if (chk.offTone) {
          why = `its tone did not fit how they feel now: ${chk.why}`;
          this.log(`${a.name}: an answer thrown away by the check, off their mood: ${chk.why}`);
          continue;
        }
      }
      return { answer: ans, cost, why: '' };
    }
    return { answer: null, cost, why };
  }

  /** One post by `a`. Returns the post, or null when both answers were thrown away. */
  async post(a) {
    const pid = this.store.id;
    const photo = this.#photo(a);
    const lines = [
      `Write one new post for Chooms!, Night City's social feed in 2077, as ${a.name} (@${a.handle}), ${KIND_WORDS[a.kind] ?? 'a person'}. Who they are and what they know is in the context: their knowledge cards, in the story's order.`,
      `${this.#voice(a)} Short: one to three sentences, under 280 characters. No hashtags or emoji unless they would use them. Do not repeat their recent posts. It is ${this.where.time ?? 'some time'} in ${this.where.area ? `${this.where.area}, ` : ''}${this.where.district ?? 'Night City'}; the post may fit the hour, but need not be about the place.`,
      STORY_RULE,
      MOOD_RULE,
      isOrg(a) ? '' : V_RULE,
      a.kind === 'gang' && this.fightsWith(a.id).length ? FIGHT_RULE : '',
      photo.kind === 'text'
        ? 'Answer only with JSON: {"text": "the post"}.'
        : photo.kind === 'face'
        ? 'The post comes with a picture of their face: the face from their portrait, as their cabs\' screens show it, its look changed to fit the post. It shows what the caption leaves unsaid: the feeling under the words. Write the caption, and "scene": one line describing that face for an image model (how its expression, colours and glow change from the portrait; the same face, no body, no place). Answer only with JSON: {"text": "the caption", "scene": "the face"}.'
        : `The post comes with a photo: ${photo.kind === 'selfie' ? 'a selfie of them' : `them ${photo.activity}`} at ${photo.description}. Write the caption, and "scene": one line describing that photo for an image model (them, the place, what they are doing, their expression, the light). Answer only with JSON: {"text": "the caption", "scene": "the photo"}.`,
    ].filter(Boolean);
    const { answer, cost, why } = await this.#write(a, lines.join('\n'), this.#about(a));
    if (this.store.id !== pid) return null; // another playthrough was loaded meanwhile
    if (!answer) {
      this.ledger.add({ who: a.id, what: 'post', cost, note: `not posted: ${why}` });
      return null;
    }
    const extra = { gen: true, kind: photo.kind };
    if (photo.kind !== 'text') Object.assign(extra, { scene: String(answer.scene ?? '').slice(0, 300), place: photo.place ?? null, placeKey: photo.placeKey ?? null, activity: photo.activity ?? null });
    // C4: the picture, against the same cap; when it cannot be made, the caption posts as text.
    let image = null;
    let picCost = 0;
    let note;
    if (photo.kind !== 'text' && this.picture && extra.scene) {
      if (this.ledger.today >= this.general().dailyCapUsd) note = 'posted as text: the cap is reached';
      else {
        try {
          const r = await this.picture({ account: a, photo, scene: extra.scene });
          picCost = Number(r.cost) || 0;
          this.ledger.spend(picCost);
          image = r.image;
        } catch (err) {
          note = `posted as text: ${err?.why ?? err?.message ?? err}`;
          this.log(`${a.name}: no picture (${err?.why ?? err?.message ?? err})`);
        }
        if (this.store.id !== pid) return null;
      }
    }
    const p = this.store.newPost(answer.text, a.id, image, 0, extra);
    this.ledger.add({ who: a.id, what: 'post', cost: cost + picCost, text: p.text, ...(image ? { picture: true } : {}), ...(note ? { note } : {}) });
    this.log(`${a.name} posted${image ? ' with a picture' : ''} ($${(cost + picCost).toFixed(4)}): ${p.text.slice(0, 80)}`);
    this.onChange();
    return p;
  }

  /** One comment by `a` on `post`; `toV` when it answers V. Returns the comment or null. */
  async comment(a, post, { toV = false } = {}) {
    const pid = this.store.id;
    const nameOf = (id) => (id === 'v' ? 'V' : this.byId.get(id)?.name ?? id);
    const johnny = onlyV(a);
    // Only V sees Johnny's comments: no one else reads them, or V's words to him, so no one reacts.
    // Nor does anyone read the seed's comments this save's story hides (store.seedShows).
    const shown = post.comments.filter((c) => this.store.seedShows(c, c.by));
    const seen = johnny ? shown : shown.filter((c) => !onlyV(this.byId.get(c.by)) && !c.toJohnny);
    const context = {
      ...this.#about(a),
      post: { by: nameOf(post.by), text: post.text },
      comments: seen.slice(-6).map((c) => ({ by: nameOf(c.by), text: c.text })),
    };
    const lines = johnny
      ? [
          `Write one comment as Johnny Silverhand, under a post on Chooms!, Night City's social feed in 2077. Only V sees it, as if he said it in V's ear while V reads. The post and the latest comments under it are in the context, with his knowledge cards.`,
          post.by === 'v' ? "The post is V's own." : `The post is ${nameOf(post.by)}'s, but he speaks to V about it, never to them.`,
          toV ? 'V wrote the last comment, or the post: answer V.' : '',
          `${this.#voice(a)} One or two short sentences, under 200 characters.`,
          STORY_RULE,
          MOOD_RULE,
          JOHNNY_RULE,
          'Answer only with JSON: {"text": "the comment"}.',
        ]
      : [
          `Write one comment on a Chooms! post, as ${a.name} (@${a.handle}). The post and the latest comments under it are in the context, with their knowledge cards.`,
          post.by === 'v' ? `The post is V's own.` : post.by === a.id ? 'The post is their own.' : '',
          toV ? 'V wrote the last comment, or the post: answer V.' : '',
          `${this.#voice(a)} One or two short sentences, under 200 characters.`,
          STORY_RULE,
          MOOD_RULE,
          isOrg(a) ? '' : V_RULE,
          'Answer only with JSON: {"text": "the comment"}.',
        ];
    const prompt = lines.filter(Boolean);
    const { answer, cost, why } = await this.#write(a, prompt.join('\n'), context);
    const what = toV ? 'reply' : 'comment';
    if (this.store.id !== pid || !this.store.data.posts.includes(post)) return null;
    if (!answer) {
      this.ledger.add({ who: a.id, what, cost, note: `not posted: ${why}` });
      return null;
    }
    const c = this.store.npcComment(post.id, a.id, answer.text, { ...(toV ? { toV: true } : {}), ...(johnny ? { onlyV: true } : {}) });
    this.ledger.add({ who: a.id, what, cost, text: c.text });
    this.log(`${a.name} ${toV ? 'answered V' : 'commented'} ($${cost.toFixed(4)}): ${c.text.slice(0, 80)}`);
    this.onChange();
    return c;
  }

  // People who may comment: those who may post, less corporations and gangs.
  #commenters() {
    return this.candidates(null).people;
  }

  // Whether `a`'s cards for this save name the author: who they know of.
  #knowsOf(a, authorId) {
    const author = this.byId.get(authorId);
    if (!author) return false;
    const name = author.name.replace(/^The /, '').split(' ')[0];
    return cardsFor(this.cards, a.id, this.passed(), this.story).some((c) => c.text.includes(name));
  }

  /** NPCs' comments on each other's recent posts (and on V's, by those who follow V), at most maxCommentsPerCheck. */
  async comments(n) {
    const s = this.store;
    const now = s.data.now;
    const pairs = [];
    for (const p of s.data.posts) {
      if (now - p.at > 86400) continue;
      if (p.by !== 'v' && (!s.known(p.by) || !s.seedShows(p, p.by))) continue;
      for (const a of this.#commenters()) {
        if (a.id === p.by || p.comments.some((c) => c.by === a.id)) continue;
        if (p.by === 'v' ? s.relation(a.id).followsV : this.#knowsOf(a, p.by)) pairs.push([a, p]);
      }
    }
    let made = 0;
    for (const [a, p] of this.#shuffle(pairs)) {
      if (made >= n) break;
      if (this.rand() * 100 >= this.general().peopleChance) continue;
      if (await this.comment(a, p)) made++;
    }
    return made;
  }

  // A post V sees in the feed: V's own, a corporation's or a gang's, or one by someone V follows.
  #inFeed(p) {
    if (p.by === 'v') return true;
    const a = this.byId.get(p.by);
    return !!a && this.store.known(a.id) && this.store.seedShows(p, a.id) && (isOrg(a) || !!this.store.relation(a.id).follows);
  }

  /**
   * Johnny's comment this check, at most one, with the johnnyChance setting: under V's newest
   * post of the last game day that he has not spoken under yet, else under another such post in
   * V's feed. `force` (Post now) skips the dice. Returns how many he made (0 or 1).
   */
  async johnnyComments({ force = false } = {}) {
    if (!this.johnnyCanTalk()) return 0;
    if (!force && this.rand() * 100 >= Number(this.general().johnnyChance)) return 0;
    const j = this.johnny;
    const now = this.store.data.now;
    const seq = (p) => Number(String(p.id).slice(1)) || 0; // the store's order, for posts at the same game time
    const open = this.store.data.posts.filter((p) => now - p.at <= 86400 && this.#inFeed(p) && !p.comments.some((c) => c.by === j.id)).sort((x, y) => y.at - x.at || seq(y) - seq(x));
    const post = open.find((p) => p.by === 'v') ?? open[Math.floor(this.rand() * open.length)];
    if (!post) return 0;
    return (await this.comment(j, post)) ? 1 : 0;
  }

  /**
   * Follows and Choom Requests (no AI): each cast member and Delamain whom V has met follows V;
   * the first whose story point (`requestAt`) the save has passed sends V a Choom Request, one
   * per call, so they come one at a time.
   */
  social() {
    const s = this.store;
    if (!s.data?.story) return false;
    const passed = this.passed();
    let changed = false;
    let asked = false;
    for (const a of this.roster) {
      if (a.kind !== 'cast' && a.kind !== 'delamain') continue;
      if (!s.known(a.id) || !s.alive(a.id) || !this.personOn(a.id)) continue;
      if (s.followV(a.id)) changed = true;
      if (!asked && a.requestAt && a.requestAt in passed && s.sendRequest(a.id)) {
        asked = changed = true;
        this.ledger.add({ who: a.id, what: 'request', note: 'sent V a Choom Request' });
        this.log(`${a.name} sent V a Choom Request`);
      }
    }
    if (changed) this.onChange();
    return changed;
  }

  /**
   * Whether V's comment `c` on `post` is to Johnny: V names him, or his is the latest comment by
   * anyone else before it, or V's comment before it there was to him (V is talking with him, and
   * someone else's comment in between does not change that). EDGEweb's C3 run of 2026-12-30, step
   * 15: only the first was seen, so V's reply after another comment went to the others.
   */
  #toJohnny(post, c) {
    const j = this.johnny;
    if (!j || c?.by !== 'v') return false;
    if (/\b(johnny|silverhand)\b/i.test(c.text ?? '')) return true;
    const before = post.comments.slice(0, post.comments.indexOf(c));
    const other = before.findLast((x) => x.by !== 'v');
    if (other?.by === j.id) return true;
    return !!before.findLast((x) => x.by === 'v')?.toJohnny && before.some((x) => x.by === j.id);
  }

  /**
   * V posted or commented (the app): who answers, in a minute or two. A new post of V's: some of
   * those who follow V, and Johnny with his chance. A comment to Johnny (#toJohnny): Johnny alone,
   * since V is talking to him and no one else can see him; it is marked, so no one else reads it.
   * A comment on someone's post: its author. A comment on V's own post: the last who commented on it.
   */
  onV({ post: postId }) {
    const s = this.store;
    const post = s.data?.posts.find((p) => p.id === postId);
    if (!post) return;
    const pool = new Map(this.#commenters().map((a) => [a.id, a]));
    const j = this.johnny;
    let who = [];
    const last = post.comments.at(-1);
    if (last?.by === 'v' && this.#toJohnny(post, last)) {
      last.toJohnny = true;
      s.save();
      who = this.johnnyCanTalk() ? [j.id] : [];
    }
    else if (last?.by === 'v' && post.by !== 'v') who = pool.has(post.by) ? [post.by] : [];
    else if (last?.by === 'v') {
      const other = [...post.comments].reverse().find((c) => c.by !== 'v' && pool.has(c.by));
      if (other) who = [other.by];
    } else if (post.by === 'v' && !post.comments.length) {
      const fans = this.#shuffle([...pool.values()].filter((a) => s.relation(a.id).followsV).map((a) => a.id));
      who = fans.slice(0, Math.max(1, this.general().maxCommentsPerCheck)).filter((_, i) => i === 0 || this.rand() < 0.6);
      if (this.johnnyCanTalk() && this.rand() * 100 < Number(this.general().johnnyChance)) who.push(j.id);
    }
    const [lo, hi] = this.replyDelayMs;
    who.forEach((by, i) => {
      if (this.replies.some((r) => r.by === by && r.post === postId)) return;
      this.replies.push({ due: Date.now() + lo + this.rand() * (hi - lo) + i * 15000, by, post: postId, pid: s.id });
    });
  }

  #serial(fn) {
    const run = this.chain.then(fn);
    this.chain = run.catch(() => {});
    return run;
  }

  #stopped(err) {
    if (!(err instanceof Stop)) throw err;
    if (err.kind === 'cap') this.log('Today\'s spending has reached the cap: no more posts today');
    else this.log(`REDagent did not answer: ${err.message}`);
    return err.kind;
  }

  /** Answers due to V, when V is free to be posted at. Called on each of mod.mjs's ticks. */
  tick() {
    if (!this.replies.length || this.gate()) return null;
    const due = this.replies.filter((r) => r.due <= Date.now());
    if (!due.length) return null;
    this.replies = this.replies.filter((r) => !due.includes(r));
    return this.#serial(async () => {
      for (const r of due) {
        const post = this.store.data?.posts.find((p) => p.id === r.post);
        const a = this.byId.get(r.by);
        if (r.pid !== this.store.id || !post || !a) continue;
        await this.comment(a, post, { toV: true });
      }
    }).catch((err) => this.#stopped(err));
  }

  /**
   * A check: follows and requests, posts, then comments, then Johnny's. `where` is { district,
   * area, time, day }. Options: `force` and `who` for Post now (`who` posts and nothing else;
   * Johnny, who never posts, comments instead). Resolves with { posts, comments, stopped }.
   */
  cycle(where, { force = false, who = null } = {}) {
    return this.#serial(async () => {
      const out = { posts: 0, comments: 0, stopped: null };
      const why = this.gate();
      if (why) return { ...out, stopped: why };
      this.where = where;
      try {
        if (who && who === this.johnny?.id) {
          out.comments = await this.johnnyComments({ force: true });
          return out;
        }
        if (!who) this.social();
        for (const a of this.pick(where.district, { force, who })) if (await this.post(a)) out.posts++;
        if (!who) out.comments = await this.comments(this.general().maxCommentsPerCheck);
        if (!who) out.comments += await this.johnnyComments();
      } catch (err) {
        out.stopped = this.#stopped(err);
      }
      return out;
    });
  }
}
