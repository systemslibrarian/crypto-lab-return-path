import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import lastTwoKeysSolution from '../python/solutions/last_two_keys.py?raw';
import lastTwoKeysStarter from '../python/starters/last_two_keys.py?raw';
import {
  DECRYPT_BUDGET,
  ENCRYPT_BUDGET,
  EXERCISE,
  INFO_LIMIT,
  createBoomerangKeysChallenge,
} from './challenge/boomerang-keys.ts';

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return new Uint8Array(2); }';

const API =
  `def recover(oracle) -> bytes. oracle.encrypt(values) and oracle.decrypt(values) take a list of whole numbers from 0 to 255 and return a list of the same length. One game allows ${ENCRYPT_BUDGET} encryptions and ${DECRYPT_BUDGET} decryptions, counted separately. oracle.info() returns the number of rounds, the S-box, the wiring (bit i moves to bit wiring[i]) and the two budgets.`;

const READING = [
  {
    href: 'https://doi.org/10.1007/3-540-48519-8_12',
    label: 'Wagner, The Boomerang Attack (FSE 1999): two encryptions and two decryptions',
  },
  {
    href: 'https://doi.org/10.1007/978-3-319-78375-8_22',
    label: 'Cid, Huang, Peyrin, Sasaki and Song, Boomerang Connectivity Table (EUROCRYPT 2018): the round trip through one S-box layer',
  },
];

export const lastTwoKeys: StudentExercise<Uint8Array> = {
  id: EXERCISE,
  label: 'Recover K3 and K4 with boomerangs inside the cipher',
  description:
    'A boomerang can test a guess of a key. Guess K4, use the guess to make the second pair of each quartet inside the cipher, and count how many quartets come back. Then do the same one round deeper for K3.',
  inputHint:
    'Return bytes([k3, k4]): exactly 2 bytes, the round key of round 3 first, then the final mixing key K4.',
  apiHint: API,
  metric: {
    kind: 'recovery',
    explanation:
      'Success is the share of fresh games in which both bytes were right, K3 and K4. The result is about the 8-bit toy cipher of this lab with independent round keys. It says nothing about any real cipher.',
  },
  card: {
    construction:
      'The toy cipher of this page with three rounds, as in Acts 4 and 5. Each round XORs a round key, runs the textbook S-box on both 4-bit halves and moves the bits with the wiring. The last round has no wiring, and the final mixing key K4 is XORed at the end. In this game K1, K2, K3 and K4 are independent random bytes. The exhibits make them from one 16-bit key, but a program could simply try all 65,536 of those keys.',
    game:
      'Encrypt and decrypt what you need, then return bytes([K3, K4]). The worked attack uses the 128 plaintext pairs with difference 0x0b of the case "Disjoint S-boxes". It tests every guess of K4 and then every guess of K3 by counting the quartets that come back.',
    budget: `${ENCRYPT_BUDGET} encryptions and ${DECRYPT_BUDGET} decryptions per game, counted separately: every value once, because the block has only 256 values. One call can carry up to 256 values, and a value asked twice counts twice. oracle.info() is free, up to ${INFO_LIMIT} calls. You return one answer per game.`,
    predict:
      'Before you run anything: for the right guess of K4, how many of the 128 quartets come back? Use p from Act 4 and the round-trip entries from Act 5. And for the right guess of K3?',
    notes: [
      'Act 4 prints p = 0.5000 for round 1 of this case: 0x0b becomes 0x02 for 8 of 16 values. Act 5 prints 16/16 and 16/16 for its round trip: it always closes, because the two differences are in different S-boxes.',
      'On this 8-bit block you could also build the decryption table from the encryption table. A real block is far too large for such a table, so a real boomerang needs the decryption oracle.',
      'Other attacks also work on a cipher this small. The key sieve of Act 3 and a differential attack find both keys here with encryptions alone. The game checks only the two keys, so it cannot see which attack you used. The task is to do it with the boomerang.',
    ],
    links: READING,
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: lastTwoKeysStarter, apiHint: API },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: lastTwoKeysSolution,
    title: 'Make the change inside the cipher, and count',
    prediction:
      'Every fresh game is won: 100% success. For the right K4 exactly 32 of the 128 quartets come back, for every other guess at most 13. For the right K3 all 128 come back, for every other guess at most 64. A separate program counted this for every value of K2 and K3. K1 and K4 cannot change the counts.',
    explanation:
      'First K4. With a guess g the program undoes the final key and the last S-boxes, XORs their input with 0x11, and runs both again. With the right g this change is the difference 0xc0 after the S-boxes of round 2, in the high S-box. (Acts 4 and 5 use 0x10 at this place, also in the high S-box.) Round 1 must turn 0x0b into 0x02, and the wiring moves that to 0x08, in the low S-box of round 2. The two differences are in different S-boxes, so the round trip always closes. Only round 1 is left to chance, once for each pair of the quartet: p × p = 1/4, so 32 of 128 quartets come back. A wrong guess puts the change in the wrong place, and few quartets come back.\n\nThen K3. With a guess of K3 the program also undoes round 2 and XORs the input of its S-boxes with 0x22. With the right guess this is 0x30 after the S-boxes of round 1, in the high S-box, and the plaintext difference 0x0b is in the low S-box. Nothing is left to chance, so every quartet comes back.\n\nA change made to the ciphertexts, as in Act 4, does not use the guess. Then every guess gets the same count, and the count says nothing about the key.',
  },
  createGame: () => createBoomerangKeysChallenge(),
};

export function mountReturnPathChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [lastTwoKeys],
    kind: 'Recover',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Recover the last two round keys of the toy cipher with boomerangs that you make inside the cipher.',
    intro:
      'In Acts 4 and 5 both ciphertexts were shifted (XORed with a fixed value) outside the cipher and then decrypted. Now you write the boomerang yourself in Python and use it to find keys. If you guess the last key, you can undo the end of the cipher, change both values there, and run the end again. The right guess brings back more quartets than any wrong guess.',
    rules: `Every game has four new random round keys. Your program has one oracle that encrypts and one that decrypts. It may encrypt up to ${ENCRYPT_BUDGET} values and decrypt up to ${DECRYPT_BUDGET} values, counted separately. It returns bytes([K3, K4]). You win a game when both bytes are right. A program that only guesses wins 1 game in 65,536. An exception, a wrong call, a call over a budget, a wrong return type or a timeout stops the run as an error. It is never counted as a win.`,
    runtimeHint:
      'Every game starts your program again from the beginning, with new round keys. Your Python runs inside this page, in a separate worker. A program that needs more than 4 seconds for one game is stopped, and the next run starts clean.',
    traceHint:
      'This shows the calls your program made and what each oracle returned. The round keys are never shown to your program.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Predict how many of the 128 quartets come back for the right guess of K4.',
        'Run the starter without changing it. Explain why it loses almost every game.',
        'XOR both ciphertexts with 0x11 directly (Act 4 does this with 0x50), and count for every guess of K4. Explain why every guess gets the same count.',
        'Write the attack for K4 and then for K3. Compare the counts with your prediction.',
        'Explain why every quartet comes back for the right guess of K3.',
      ],
      handIn: 'Hand in your program, the exported results and your answers to steps 1, 3 and 5.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: { href: 'return-path-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'return-path-challenge.json',
  });
}
