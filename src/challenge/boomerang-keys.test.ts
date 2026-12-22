import type { StudentGame, StudentOutcome } from 'crypto-lab-hidden-bit/experiments';
import { describe, expect, it } from 'vitest';

import fixture from '../../python/fixtures/boomerang-keys.json';
import { encrypt, generateKey } from '../crypto/spn.ts';
import {
  DECRYPT_BUDGET,
  ENCRYPT_BUDGET,
  EXERCISE,
  INFO_LIMIT,
  MAX_VALUES,
  ROUNDS,
  SBOX,
  createBoomerangKeysChallenge,
  dealRoundKeys,
  evaluateKeys,
  explainKeys,
  readAnswer,
  spnKey,
  type RoundKeys,
} from './boomerang-keys.ts';

type Game = StudentGame<Uint8Array>;
type Info = { rounds: number; block_bits: number; sbox: number[]; wiring: number[]; encryptions: number; decryptions: number };

/** Values computed by the separate C program in python/fixtures/boomerang-keys.c. */
const KEYS = fixture.round_keys as unknown as RoundKeys;
const ALPHA = fixture.alpha;
const ALL = Array.from({ length: 256 }, (_, value) => value);

const call = async (game: Game, method: string, argument: unknown): Promise<unknown> => game.oracles[method]!(argument as never);
const answer = async (game: Game, value: unknown): Promise<StudentOutcome> => game.finish(game.parseResult(value));

/** The worked attack, written here a second time from the description in the contract. */
async function attack(game: Game, inside = true): Promise<{ k3: number; k4: number; one: number[]; two: number[] }> {
  const info = await call(game, 'info', null) as Info;
  const S = ALL.map((v) => (info.sbox[v >> 4]! << 4) | info.sbox[v & 15]!);
  const SI = new Array<number>(256);
  S.forEach((y, x) => { SI[y] = x; });
  const P = ALL.map((v) => info.wiring.reduce((out, to, bit) => out | (((v >> bit) & 1) << to), 0));
  const PI = new Array<number>(256);
  P.forEach((y, x) => { PI[y] = x; });
  const E = await call(game, 'encrypt', ALL) as number[];
  const D = await call(game, 'decrypt', ALL) as number[];
  const pairs = ALL.filter((p) => p < (p ^ ALPHA)).map((p) => [E[p]!, E[p ^ ALPHA]!] as const);
  const returns = (shift: (c: number) => number): number =>
    pairs.filter(([c1, c2]) => (D[shift(c1)]! ^ D[shift(c2)]!) === ALPHA).length;
  const best = (counts: number[]): number => counts.indexOf(Math.max(...counts));

  const one = ALL.map((g) => returns(inside ? (c) => S[SI[c ^ g]! ^ 0x11]! ^ g : (c) => c ^ 0x11));
  const k4 = best(one);
  const two = ALL.map((g) => returns(inside
    ? (c) => S[P[S[SI[PI[SI[c ^ k4]! ^ g]!]! ^ 0x22]!]! ^ g]! ^ k4
    : (c) => c ^ 0x22));
  return { k3: best(two), k4, one, two };
}

describe('Return Path boomerang key Challenge', () => {
  it('pins the limits and discloses the public tables and nothing else', async () => {
    expect([ROUNDS, ENCRYPT_BUDGET, DECRYPT_BUDGET, MAX_VALUES, INFO_LIMIT, EXERCISE]).toEqual([3, 256, 256, 256, 8, 'last-two-keys']);
    const info = await call(createBoomerangKeysChallenge({ roundKeys: KEYS }), 'info', []);
    expect(info).toEqual({
      rounds: 3,
      block_bits: 8,
      sbox: fixture.sbox,
      wiring: fixture.wiring,
      encryptions: 256,
      decryptions: 256,
    });
    // The information is the same in every game: it holds no key.
    expect(await call(createBoomerangKeysChallenge(), 'info', null)).toEqual(info);
    expect(SBOX.name).toBe('weak');
  });

  it('reproduces the codebook, the return counts and the four-round vectors of the C program', async () => {
    const game = createBoomerangKeysChallenge({ roundKeys: KEYS });
    const result = await attack(game);
    expect(result.one).toEqual(fixture.step1_returns_by_guess);
    expect(result.two).toEqual(fixture.step2_returns_by_guess);
    expect([result.k3, result.k4]).toEqual([KEYS[2], KEYS[3]]);
    expect(fixture.step1_returns_by_guess[KEYS[3]]).toBe(32);
    expect(fixture.step2_returns_by_guess[KEYS[2]]).toBe(128);
    const fresh = createBoomerangKeysChallenge({ roundKeys: KEYS });
    expect(await call(fresh, 'encrypt', ALL)).toEqual(fixture.codebook);
    expect(await call(fresh, 'decrypt', fixture.codebook)).toEqual(ALL);
    const outside = await attack(createBoomerangKeysChallenge({ roundKeys: KEYS }), false);
    expect(outside.one).toEqual(fixture.outside_step1_returns_by_guess);
    expect(outside.two).toEqual(fixture.outside_step2_returns_by_guess);
    // The same C cipher with the exhibits' 16-bit key schedule gives the lab's pinned four-round vectors.
    for (const [master, plaintext, ciphertext] of fixture.four_round_vectors) {
      expect(encrypt(plaintext!, generateKey(master!), SBOX, 4)).toBe(ciphertext);
    }
  });

  it('is won by the inside shift in fresh games and never by the shift outside the cipher', async () => {
    for (let trial = 0; trial < 6; trial += 1) {
      const game = createBoomerangKeysChallenge();
      const { k3, k4, one } = await attack(game);
      expect(one.filter((count) => count === 32)).toHaveLength(1);
      expect(await answer(game, new Uint8Array([k3, k4]))).toMatchObject({ won: true, title: 'Both round keys found' });

      const control = createBoomerangKeysChallenge();
      const outside = await attack(control, false);
      // Outside the cipher the guess changes nothing, so every guess gets the same count.
      expect(new Set(outside.one).size).toBe(1);
      expect(new Set(outside.two).size).toBe(1);
      const lost = await answer(control, new Uint8Array([outside.k3, outside.k4]));
      if (lost.won) throw new Error('the control won a game, which happens only when K3 and K4 are both 0');
      expect(lost.title).toMatch(/^(The final mixing key K4 is wrong|K4 is right, but K3 is wrong)$/);
    }
  });

  it('also falls to the two other attacks that the card names, with encryptions alone', async () => {
    const S = ALL.map((v) => (SBOX.table[v >> 4]! << 4) | SBOX.table[v & 15]!);
    const SI = ALL.map((v) => S.indexOf(v));
    const P = ALL.map((v) => fixture.wiring.reduce((out, to, bit) => out | (((v >> bit) & 1) << to), 0));
    const PI = ALL.map((v) => P.indexOf(v));
    // Plaintext differences that enter one S-box only.
    const single = [0x0b, 0xb0, 0x05, 0x50, 0x0f, 0xf0, 0x03, 0x30];
    const top = (scores: number[]): number => scores.indexOf(Math.max(...scores));
    // Differences that one round, or two rounds, can make from each input difference.
    const one = ALL.map((a) => new Set(ALL.map((x) => P[S[x]! ^ S[x ^ a]!]!)));
    const two = one.map((middle) => new Set([...middle].flatMap((b) => [...one[b]!])));
    // The key sieve of Act 3: the right guess never makes an impossible difference.
    const sieve = (states: number[], possible: Set<number>[]): number =>
      -single.reduce((sum, a) => sum + ALL.filter((p) => !possible[a]!.has(states[p]! ^ states[p ^ a]!)).length, 0);
    // A differential attack: the right guess makes the most uneven table of differences.
    const uneven = (states: number[]): number => single.reduce((sum, a) => {
      const table = new Array<number>(256).fill(0);
      for (const p of ALL) table[states[p]! ^ states[p ^ a]!]! += 1;
      return sum + table.reduce((total, count) => total + count * count, 0);
    }, 0);

    for (let trial = 0; trial < 4; trial += 1) {
      for (const scoreOf of [sieve, uneven]) {
        const game = createBoomerangKeysChallenge();
        const E = await call(game, 'encrypt', ALL) as number[];
        const k4 = top(ALL.map((g) => scoreOf(E.map((c) => SI[c ^ g]!), two)));
        const before = E.map((c) => SI[c ^ k4]!);
        const k3 = top(ALL.map((g) => scoreOf(before.map((s) => SI[PI[s ^ g]!]!), one)));
        expect(await answer(game, new Uint8Array([k3, k4]))).toMatchObject({
          won: true,
          detail: expect.stringContaining('You used 256 of 256 encryptions and 0 of 256 decryptions.'),
        });
      }
    }
  });

  it('deals four new independent round keys for every game', async () => {
    const dealt = Array.from({ length: 4000 }, () => dealRoundKeys());
    expect(dealt.every((keys) => keys.length === 4 && keys.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255))).toBe(true);
    expect(new Set(dealt.map(String)).size).toBeGreaterThan(3990);
    // Each key has two halves of 4 bits, so there are eight halves. In 4000 draws every value of a half appears
    // about 250 times, with a standard deviation of 15: 150 and 400 are more than six of them away.
    const halves = dealt.map((keys) => keys.flatMap((byte) => [byte >> 4, byte & 15]));
    for (let half = 0; half < 8; half += 1) {
      for (let value = 0; value < 16; value += 1) {
        expect(halves.filter((row) => row[half] === value).length).toBeGreaterThan(150);
      }
      // No half repeats another one, as the exhibits' 16-bit key schedule would make them do.
      for (let other = 0; other < half; other += 1) {
        expect(halves.filter((row) => row[half] === row[other]).length).toBeLessThan(400);
      }
    }
    expect(spnKey(KEYS).subkeys).toEqual([...KEYS, KEYS[0]]);
    // Each game uses its own keys: the ciphertext of 0 differs between games.
    const firsts = new Set<number>();
    for (let trial = 0; trial < 20; trial += 1) {
      firsts.add(((await call(createBoomerangKeysChallenge(), 'encrypt', [0])) as number[])[0]!);
    }
    expect(firsts.size).toBeGreaterThan(8);
    // A fixed answer wins only when K3 and K4 happen to match it: never in 300 games here.
    let wins = 0;
    for (let trial = 0; trial < 300; trial += 1) wins += Number((await answer(createBoomerangKeysChallenge(), new Uint8Array([0, 0]))).won);
    expect(wins).toBe(0);
  });

  it('needs the right K4 and the right K3, each on its own', async () => {
    const [, , k3, k4] = KEYS;
    expect(evaluateKeys(KEYS, new Uint8Array([k3, k4]))).toEqual({ k4Right: true, k3Right: true, won: true });
    expect(evaluateKeys(KEYS, new Uint8Array([k3, k4 ^ 1]))).toEqual({ k4Right: false, k3Right: true, won: false });
    expect(evaluateKeys(KEYS, new Uint8Array([k3 ^ 0x80, k4]))).toEqual({ k4Right: true, k3Right: false, won: false });
    expect(evaluateKeys(KEYS, new Uint8Array([k4, k3]))).toEqual({ k4Right: false, k3Right: false, won: false });
    // K1 and K2 are not the answer.
    expect(evaluateKeys(KEYS, new Uint8Array([KEYS[0], KEYS[1]])).won).toBe(false);
    const fixed = (): Game => createBoomerangKeysChallenge({ roundKeys: KEYS });
    expect((await answer(fixed(), new Uint8Array([k3, k4]))).won).toBe(true);
    expect((await answer(fixed(), new Uint8Array([k3, k4 ^ 1]))).title).toBe('The final mixing key K4 is wrong');
    expect((await answer(fixed(), new Uint8Array([k3 ^ 1, k4]))).title).toBe('K4 is right, but K3 is wrong');
  });

  it('explains a win and each kind of loss in plain words', () => {
    const keys: RoundKeys = [0x01, 0x02, 0x96, 0x2f];
    const say = (k3: number, k4: number, used = { encryptions: 256, decryptions: 200 }): string => {
      const given = new Uint8Array([k3, k4]);
      const { title, detail } = explainKeys(evaluateKeys(keys, given), keys, given, used);
      return `${title}: ${detail}`;
    };
    expect(say(0x96, 0x2f)).toBe('Both round keys found: K3 was 0x96 and K4 was 0x2f. You used 256 of 256 encryptions and 200 of 256 decryptions.');
    expect(say(0x96, 0x00, { encryptions: 0, decryptions: 0 })).toBe(
      'The final mixing key K4 is wrong: K4 was 0x2f, and your second byte was 0x00. You used 0 of 256 encryptions and 0 of 256 decryptions. For each guess of K4, undo the final key and the last S-boxes, change both values there, run both steps again and count the quartets that come back. The right guess brings back the most.',
    );
    expect(say(0x05, 0x2f)).toBe(
      'K4 is right, but K3 is wrong: K4 was 0x2f, as you said. K3 was 0x96, and your first byte was 0x05. You used 256 of 256 encryptions and 200 of 256 decryptions. With K4 known, undo the last S-boxes, guess K3 and make the change just before the S-boxes of round 2.',
    );
  });

  it('stops the game on a wrong answer, a malformed call, an argument to info() or too many values', async () => {
    const parse = createBoomerangKeysChallenge().parseResult;
    expect(Array.from(parse(new Uint8Array([1, 2])))).toEqual([1, 2]);
    for (const wrong of [null, 7, '962f', [0x96, 0x2f], { k3: 1, k4: 2 }]) {
      expect(() => parse(wrong)).toThrow('recover(oracle) must return 2 bytes: bytes([k3, k4]), the round key of round 3 first, then the final mixing key K4.');
    }
    for (const length of [0, 1, 3, 16]) {
      expect(() => parse(new Uint8Array(length))).toThrow(`recover(oracle) must return exactly 2 bytes, bytes([k3, k4]), but it returned ${length} bytes.`);
    }
    expect(() => readAnswer(new Uint8Array(2))).not.toThrow();

    for (const method of ['encrypt', 'decrypt']) {
      for (const wrong of [5, [], [256], [-1], [1.5], ['a'], [true], null, Array.from({ length: 257 }, () => 0)]) {
        const game = createBoomerangKeysChallenge({ roundKeys: KEYS });
        await expect(call(game, method, wrong)).rejects.toThrow(`Call oracle.${method}(values) with a list of 1 to 256 whole numbers from 0 to 255, for example oracle.${method}([0, 11]).`);
        // The first broken rule ends the game.
        await expect(call(game, method, [0])).rejects.toThrow(/ended/);
      }
      const game = createBoomerangKeysChallenge({ roundKeys: KEYS });
      // The budget adds up over all calls of one game: 100 + 100 + 57 is one too many.
      for (let turn = 0; turn < 2; turn += 1) expect(await call(game, method, Array.from({ length: 100 }, () => 7))).toHaveLength(100);
      const field = method === 'encrypt' ? 'encryptions' : 'decryptions';
      await expect(call(game, method, Array.from({ length: 57 }, () => 7))).rejects.toThrow(
        `Over budget: this game allows 256 ${field}, and this call with 57 values brings your total to 257. The game ends as an error, never a win.`,
      );
      // An error ends the game: the right answer does not win any more.
      await expect(answer(game, new Uint8Array([KEYS[2], KEYS[3]]))).rejects.toThrow(/ended/);
    }
    // The two budgets are separate: 256 of each fit in one game.
    const both = createBoomerangKeysChallenge({ roundKeys: KEYS });
    await call(both, 'encrypt', ALL);
    await call(both, 'decrypt', ALL);
    await expect(call(both, 'decrypt', [0])).rejects.toThrow('this game allows 256 decryptions, and this call with 1 value brings your total to 257');

    const info = createBoomerangKeysChallenge();
    await expect(call(info, 'info', 'please')).rejects.toThrow('Call oracle.info() with nothing between the parentheses.');
    const busy = createBoomerangKeysChallenge();
    for (let count = 0; count < INFO_LIMIT; count += 1) await call(busy, 'info', null);
    await expect(call(busy, 'info', null)).rejects.toThrow(/at most 8 calls/);
  });

  it('records both keys, the answer and the queries counted separately', async () => {
    const game = createBoomerangKeysChallenge({ roundKeys: KEYS });
    await call(game, 'encrypt', [1, 2, 3]);
    await call(game, 'decrypt', [4, 5]);
    const outcome = await answer(game, new Uint8Array([KEYS[2], KEYS[3] ^ 0xff]));
    expect(outcome.record).toEqual({
      exercise: 'last-two-keys',
      round_keys_hex: KEYS.map((byte) => byte.toString(16).padStart(2, '0')),
      answer_hex: `${KEYS[2].toString(16).padStart(2, '0')}${(KEYS[3] ^ 0xff).toString(16).padStart(2, '0')}`,
      k3_right: true,
      k4_right: false,
      encryptions_used: 3,
      decryptions_used: 2,
    });
    expect(outcome.detail).toContain('You used 3 of 256 encryptions and 2 of 256 decryptions.');
    expect(outcome.queries.map((query) => query.method)).toEqual(['encrypt', 'decrypt']);
  });
});
