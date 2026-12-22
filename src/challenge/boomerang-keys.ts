/**
 * Challenge game: recover the last two round keys of the lab's toy cipher with boomerangs whose
 * second pair is changed inside the cipher.
 *
 * Every game takes four new round keys K1..K4 (page names: K1 for round 1, K4 the final mixing
 * key) as independent random bytes. The exhibits derive them from a 16-bit master key, but a
 * program could try all 65,536 master keys in well under a second, so key recovery would need no
 * attack at all. With independent round keys there are 2^32 keys, and the page's trail
 * probabilities are exact averages over them.
 *
 * The program may encrypt and decrypt with the lab's own `encrypt` and `decrypt` functions
 * (three rounds, textbook S-box). The two directions have separate budgets of 256 values each:
 * every value once, because the block has only 256 values. It returns bytes([K3, K4]).
 * Nothing here re-implements the cipher.
 */

import {
  createBudgetedGame,
  type KitJudgement,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments';

import { getPermutation } from '../crypto/permutation.ts';
import { getSbox } from '../crypto/sbox.ts';
import { BLOCK_BITS, decrypt, encrypt, type SpnKey } from '../crypto/spn.ts';

/** The exercise id, also the file names of the starter and the solution in the Python kit. */
export const EXERCISE = 'last-two-keys';
/** Three rounds, the round count of the boomerang cases in Acts 4 and 5. */
export const ROUNDS = 3;
export const ENCRYPT_BUDGET = 256;
export const DECRYPT_BUDGET = 256;
/** Largest list one call may carry: the whole block. */
export const MAX_VALUES = 256;
/** `oracle.info()` is free, up to this many calls. */
export const INFO_LIMIT = 8;
/** The textbook S-box of the exhibits. */
export const SBOX = getSbox('weak');

/** K1, K2, K3, K4 in the page's names: round keys of rounds 1 to 3, then the final mixing key. */
export type RoundKeys = readonly [number, number, number, number];

/** Four new independent random bytes. */
export function dealRoundKeys(): RoundKeys {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(4));
  return [bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!];
}

/** The lab's key object for these round keys. Three rounds read K1..K4; the fifth entry repeats K1 as the schedule's period does. */
export function spnKey(keys: RoundKeys): SpnKey {
  return { masterKey: 0, subkeys: [keys[0], keys[1], keys[2], keys[3], keys[0]] };
}

/** The public facts that `oracle.info()` returns. */
export function publicInfo(): WireValue {
  return {
    rounds: ROUNDS,
    block_bits: BLOCK_BITS,
    sbox: [...SBOX.table],
    wiring: [...getPermutation()],
    encryptions: ENCRYPT_BUDGET,
    decryptions: DECRYPT_BUDGET,
  };
}

export interface KeyEvaluation {
  /** The second byte is the final mixing key K4. */
  readonly k4Right: boolean;
  /** The first byte is the round key K3 of round 3. */
  readonly k3Right: boolean;
  readonly won: boolean;
}

/** Each part of the win rule, stated on its own. */
export function evaluateKeys(keys: RoundKeys, answer: Uint8Array): KeyEvaluation {
  const k4Right = answer[1] === keys[3];
  const k3Right = answer[0] === keys[2];
  return { k4Right, k3Right, won: k4Right && k3Right };
}

export interface Usage {
  readonly encryptions: number;
  readonly decryptions: number;
}

const hex2 = (value: number): string => `0x${value.toString(16).padStart(2, '0')}`;

function usageText(used: Usage): string {
  return `You used ${used.encryptions} of ${ENCRYPT_BUDGET} encryptions and ${used.decryptions} of ${DECRYPT_BUDGET} decryptions.`;
}

/** A few plain sentences about the result, naming the first part that failed. */
export function explainKeys(
  result: KeyEvaluation,
  keys: RoundKeys,
  answer: Uint8Array,
  used: Usage,
): { readonly title: string; readonly detail: string } {
  if (result.won) {
    return {
      title: 'Both round keys found',
      detail: `K3 was ${hex2(keys[2])} and K4 was ${hex2(keys[3])}. ${usageText(used)}`,
    };
  }
  if (!result.k4Right) {
    return {
      title: 'The final mixing key K4 is wrong',
      detail: `K4 was ${hex2(keys[3])}, and your second byte was ${hex2(answer[1]!)}. ${usageText(used)} For each guess of K4, undo the final key and the last S-boxes, change both values there, run both steps again and count the quartets that come back. The right guess brings back the most.`,
    };
  }
  return {
    title: 'K4 is right, but K3 is wrong',
    detail: `K4 was ${hex2(keys[3])}, as you said. K3 was ${hex2(keys[2])}, and your first byte was ${hex2(answer[0]!)}. ${usageText(used)} With K4 known, undo the last S-boxes, guess K3 and make the change just before the S-boxes of round 2.`,
  };
}

/** The answer must be exactly two bytes: bytes([k3, k4]). */
export function readAnswer(raw: unknown): Uint8Array {
  if (raw instanceof Uint8Array) {
    if (raw.length === 2) return raw;
    throw new Error(`recover(oracle) must return exactly 2 bytes, bytes([k3, k4]), but it returned ${raw.length} bytes.`);
  }
  throw new Error('recover(oracle) must return 2 bytes: bytes([k3, k4]), the round key of round 3 first, then the final mixing key K4.');
}

/** A list of 1 to 256 whole numbers from 0 to 255, or the game ends as an error. */
export function readValues(raw: unknown, method: 'encrypt' | 'decrypt'): number[] {
  const whole = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 255;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_VALUES || !raw.every(whole)) {
    throw new Error(`Call oracle.${method}(values) with a list of 1 to ${MAX_VALUES} whole numbers from 0 to 255, for example oracle.${method}([0, 11]).`);
  }
  return raw as number[];
}

export interface BoomerangKeysOptions {
  /** Fixed round keys for tests. Real games always deal new ones. */
  readonly roundKeys?: RoundKeys;
}

/** One fresh game for the browser Challenge. */
export function createBoomerangKeysChallenge(options: BoomerangKeysOptions = {}): StudentGame<Uint8Array> {
  const keys = options.roundKeys ?? dealRoundKeys();
  const key = spnKey(keys);
  const used = { encryptions: 0, decryptions: 0 };

  /** Checks the call and its budget before anything is computed, and returns its cost. */
  const charge = (raw: unknown, method: 'encrypt' | 'decrypt'): number => {
    const values = readValues(raw, method);
    const field = method === 'encrypt' ? 'encryptions' : 'decryptions';
    const budget = method === 'encrypt' ? ENCRYPT_BUDGET : DECRYPT_BUDGET;
    const total = used[field] + values.length;
    if (total > budget) {
      throw new Error(`Over budget: this game allows ${budget} ${field}, and this call with ${values.length} ${values.length === 1 ? 'value' : 'values'} brings your total to ${total}. The game ends as an error, never a win.`);
    }
    used[field] = total;
    return values.length;
  };

  return createBudgetedGame<Uint8Array>({
    // The two budgets above are the real limits; this total can never be reached first.
    budget: ENCRYPT_BUDGET + DECRYPT_BUDGET,
    publicLimit: INFO_LIMIT,
    methods: {
      info: {
        counted: false,
        run(argument: unknown): WireValue {
          const empty = argument === null || argument === undefined || (Array.isArray(argument) && argument.length === 0);
          if (!empty) throw new Error('Call oracle.info() with nothing between the parentheses.');
          return publicInfo();
        },
      },
      encrypt: {
        counted: true,
        cost: (argument: unknown) => charge(argument, 'encrypt'),
        run: (argument: unknown): WireValue =>
          readValues(argument, 'encrypt').map((plaintext) => encrypt(plaintext, key, SBOX, ROUNDS)),
      },
      decrypt: {
        counted: true,
        cost: (argument: unknown) => charge(argument, 'decrypt'),
        run: (argument: unknown): WireValue =>
          readValues(argument, 'decrypt').map((ciphertext) => decrypt(ciphertext, key, SBOX, ROUNDS)),
      },
    },
    parseResult: readAnswer,
    judge(answer: Uint8Array): KitJudgement {
      const result = evaluateKeys(keys, answer);
      return {
        won: result.won,
        ...explainKeys(result, keys, answer, used),
        record: {
          exercise: EXERCISE,
          round_keys_hex: keys.map((byte) => byte.toString(16).padStart(2, '0')),
          answer_hex: Array.from(answer, (byte) => byte.toString(16).padStart(2, '0')).join(''),
          k3_right: result.k3Right,
          k4_right: result.k4Right,
          encryptions_used: used.encryptions,
          decryptions_used: used.decryptions,
        },
      };
    },
  });
}
