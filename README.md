# Return Path

**Impossible differentials · Boomerang (Wagner 1999) · BCT (Cid et al. 2018)**

When no single differential survives enough rounds, split the cipher in half and
chain two short ones — or use a difference that can *never* happen.

**[Live demo →](https://systemslibrarian.github.io/crypto-lab-return-path/)**

---

## What It Is

A browser lab for the two second-generation differential techniques, run against
the **same toy SPN cipher** as [Biham Lens](https://github.com/systemslibrarian/crypto-lab-biham-lens)
and [Matsui Line](https://github.com/systemslibrarian/crypto-lab-matsui-line) — 8-bit
block, 16-bit key, four rounds of key-mix / 4-bit substitution / bit permutation.
The cipher is **reimplemented here and checked exhaustively against the sibling
lab's own function** — the S-box, permutation and key-schedule constants are
copied, and the tests transcribe biham-lens's `encrypt` longhand and compare
every plaintext against it. "Byte for byte" is the result, not the method, and
the difference matters: the agreement is a test, not a claim (see
**Build & Verify**).

Three primitives, all hand-rolled so the internals are inspectable:

- **The cipher** — `src/crypto/spn.ts`. The S-box and bit permutation of
  `crypto-lab-biham-lens`, its rotate-left-4 key schedule, and its round
  structure. The round count runs to six, past the published four, because on
  this cipher the interesting decay happens after round four.
- **The DDT** (difference distribution table) — Biham and Shamir's tool.
  `DDT[a][b]` counts the inputs that turn input difference `a` into output
  difference `b` through one S-box. A zero entry is the statement the impossible
  differential is built on.
- **The BCT** (Boomerang Connectivity Table) — Cid, Huang, Peyrin, Sasaki and
  Song, EUROCRYPT 2018. `BCT[a][b]` counts the inputs for which the boomerang's
  *round trip* through one S-box — in with difference `a`, shifted by `b`, back
  out — returns `a`. Both tables are computed from the S-box in the page.

**Security model.** Act 3 is a chosen-plaintext attack. Acts 4 and 5 need chosen
plaintexts *and* an **adaptive chosen-ciphertext oracle**: the second pair of
ciphertexts is chosen only after the first pair comes back. That is a strong
assumption, stated on screen before the boomerang runs, and it is why rectangle
attacks — which drop the decryption half — exist.

**Challenge.** Below the exhibits, students write the boomerang themselves in
Python, in the page: they make the second pair of each quartet *inside* the
three-round cipher, through a guess of the key in the way, and recover the last
two round keys K3 and K4. See **Challenge** below.

**Not production cryptography.** An 8-bit block holds 256 plaintexts and a
16-bit key 65 536 keys. This cipher is a teaching target built to be broken in
front of you. Nothing here is a statement about a cipher anyone deploys.

### The one result worth the visit

An impossible differential proves a difference can *never* cross three rounds.
The boomerang's switch has a crossing whose one-way table entry is **zero** — it
can never happen in one direction, for any key — and the round trip through that
same crossing closes for **all 256 middle states**. Impossibility in one
direction does not bound a quartet, and the page measures both halves of that
sentence rather than asserting either.

## Exhibits

Under the title, the Challenge callout and the exhibit strip, which links every
act in page order and the Challenge last. The page then opens on the result: a
live teaser showing the two table entries side by side — `0/16` one way, `16/16`
on the round trip — with one action that lands you in Act 5 with the quartet
already stepping. Then the acts in order.

0. **The cipher you already broke.** The S-box, the bit permutation and the key
   schedule, shown the way the sibling labs show them. A disclosure notes the
   schedule's period of four, which Act 3 later exploits.
1. **One trail is not enough.** The best trail for 1…6 rounds, with three numbers
   per round: the single-trail prediction (a product of DDT entries), the
   differential's real probability (a sum over every trail), and the measured
   rate. The threshold where the expected right pairs in the whole codebook fall
   below one is marked on the chart itself. Two results: the single-trail
   prediction is out by a factor of ten at six rounds, and from four rounds on the
   best trail does not even point at the best differential — a different endpoint
   pair, found by exhausting all 65 025 of them.
2. **A difference that never happens.** A miss-in-the-middle diagram leads: the
   forward-reachable middle differences on one side, the backward-required ones on
   the other, and an explicitly empty intersection between them. Then type any two
   differences and press *Try to make it happen* — the page encrypts real pairs and
   counts, and *all 65 536 keys* checks it against every key the cipher has.
   Changing an input retires the verdict rather than leaving it to look like an
   answer to a question nobody asked.
3. **Eliminating keys with an event that cannot occur.** The three-round
   impossible differential aimed at the last round of the **full four-round
   cipher**. 256 candidates for the final mixing key fall as pairs arrive; the
   true subkey is never eliminated. Pick the weakest sieve and watch it honestly
   run out of data instead of guessing.
4. **The boomerang.** The quartet procedure against the real cipher, with the
   measured return rate set against `p²q²`, against the BCT-corrected estimate,
   and against the same procedure run on **real random permutations** — the null a
   distinguisher has to beat. Intervals are a cluster bootstrap over keys, with
   the narrower pooled interval shown beside them so the cost of assuming
   independence is visible. Degenerate quartets are excluded and counted, the
   per-key spread is drawn as a distribution, and a decomposition reports what
   share of the returns reached the stated forward middle difference. This
   instrument checks only that forward condition, not both backward legs; the
   quartet walk checks the complete trail separately.
5. **The switch, where the estimate breaks.** The headline exhibit, in two parts.
   A real quartet stepped through eight stages on a square whose corners never
   move — every value produced by the real cipher under a real key — stopping at
   the switch to show the one-way table entry of zero before the round trip closes
   anyway. Then the switch measured on its own over **all 256 middle states**: no
   sampling, no interval, exact. Four cases, of which the BCT explains all four and
   the trail reading gets three wrong. The split point is a control, so you can
   move the switch and watch `p`, `q` and the estimate move with it.
6. **Why anyone cares.** Skipjack, IDEA, COCONUT98, AES-192/256, and the
   Murphy → Cid et al. correction, with round counts checked and complexities
   deliberately not quoted.
7. **Challenge.** Write the boomerang in Python and use it to recover the last
   two round keys of the three-round cipher. Linked from a callout under the
   title and from the last cell of the exhibit strip.

Plus a permanent honesty panel, outside every disclosure.

### A note on the palette

The build brief proposed `#F472B6`. This lab ships `#9f88ff` instead, because the
catalog's `CLAUDE.md` fixes a four-colour accent rotation and requires
neighbouring cards to differ: Biham Lens and Matsui Line both use `#ff6b7f`, and
`#F472B6` reads as the same colour beside them. Violet is on-palette and distinct
from all three of this lab's nearest neighbours in the cryptanalysis section.

## When to Use It

Use it to teach why security against one attack is not security; to show the gap
between a trail and a differential; to introduce impossible differentials without
hand-waving the impossibility; and to make the BCT concrete for someone who has
read the definition and not felt it.

**Do NOT use this cipher, or this code, for anything.** An 8-bit block is not
encryption. Do not lift `src/crypto/spn.ts` into a project, do not treat the
sieve as a template for a real attack, and do not read any timing here as
constant-time — nothing in this lab attempts it.

## Live Demo

**<https://systemslibrarian.github.io/crypto-lab-return-path/>**

You can: change the substitution table and watch every measurement rerun; type
your own differences and try to make an impossible one happen; set the round
count in Acts 2 and 3; raise any run to the whole 65 536-key space; move the
boomerang's split point and watch p, q and the estimate move with it; step a real
quartet through the switch one stage at a time; pick a switch that can never
close and see the page refuse to show a quartet; weaken the sieve until it runs
out of data; and copy a link that reproduces any run exactly.

Every run prints its elapsed time and whether a Worker or the main-thread
fallback produced it.

## What Can Go Wrong

The failure modes this page is built around, each reachable in the UI and each
wired to a test:

- **A zero DDT entry does not bound the boomerang.** The lab's negative claim. A
  crossing that is flatly impossible one way can let the round trip through every
  time. Any argument that treats one-way impossibility as a bound on a quartet is
  wrong, and Act 5 is the counterexample.
- **`p²q²` is an estimate, and it misses twice here.** Once at the switch, where a
  trail reading charges for a crossing the round trip need not pay. Once across
  the two backward pairs, which the estimate multiplies as if independent and
  which on this cipher are not. The second is a property of this toy, measured
  and reported, not a general law.
- **A single trail is not the differential.** A trail-based estimate *understates*
  a differential — by a factor of ten at six rounds here — so a designer who
  counts trails can believe a cipher safer than it is.
- **A recovered subkey is not a recovered key.** The sieve returns 8 of the 16
  master-key bits. 256 master keys share the recovered byte.
- **An end-to-end rate cannot be attributed to one trail.** Hundreds of middle
  paths share any two end differences. Act 4 measures the share reaching one
  forward middle difference with an instrument that reads the key (and says so).
  That does not certify the complete trail. Act 5 checks all four legs.
- **The impossible differential covers three rounds, not four.** On the full
  four-round cipher every output difference is reachable from every input
  difference. That is the measured result, not a gap in the search.
- **The comparison must include the same switch conditions.** `BCT ≥ DDT`
  pointwise, so the round trip is no harder than paying the same one-way
  crossing twice. This does not make the switch free: `p²q²` ignores it. A
  round-trip probability below one can lower that estimate; a zero entry rules
  out the stated quartet trail even at one substitution layer.
- **Small blocks distort the boomerang.** Degenerate quartets, where the
  ciphertext shift happens to equal the pair's own difference, return for free.
  Negligible at 64 bits; percent-scale here. They are excluded and counted — and
  that exclusion moves the random baseline from `1/255` to **`1/253`**, which the
  page uses and the tests derive by enumerating every permutation of a smaller
  block.
- **Pooled intervals lie when the samples are clustered.** The 128 quartets one
  key contributes share its subkeys, so treating them as 128 independent trials
  reports an interval that is too narrow. Sampling intervals resample keys.
  A census of every key reports an exact rate instead of sampling uncertainty.
- **A trail search does not find the best differential.** From four rounds on,
  the endpoint pair joined by the strongest trail is not the pair with the
  strongest differential. A tool that maximises one and reports the other is
  claiming more than it computed, which is why this lab names the two functions
  apart.
- **A trail probability is not a promise about your key.** With the weak S-box,
  49 152 of the 65 536 keys carry the disjoint case's complete quartet and 23 040
  carry the amplified case's. For the control and incompatible cases **no key
  does**. These counts include the switch round's key XOR and agree with a
  separate exhaustive implementation. The page reports which key it found and
  how many it tried.

## Challenge: Recover Two Round Keys with Your Own Boomerang

The [Challenge panel](https://systemslibrarian.github.io/crypto-lab-return-path/#challenge)
runs Python in the page. It has one exercise, at advanced level.

| What the program receives | What it must return |
| --- | --- |
| `oracle.info()`: the S-box, the wiring, the number of rounds and the two budgets; `oracle.encrypt(values)` and `oracle.decrypt(values)` for lists of bytes | `bytes([k3, k4])`: the round key of round 3, then the final mixing key K4 |

The cipher is the lab's own `encrypt` and `decrypt` (`src/crypto/spn.ts`) with three
rounds and the textbook S-box, as in Acts 4 and 5. Every game has four new round
keys K1..K4, **independent random bytes**: with the exhibits' 16-bit key schedule a
program could simply try all 65 536 keys. One game allows 256 encryptions and 256
decryptions, counted separately: every value once, because the block has only 256.
A game is won when both bytes are right. A guess wins 1 game in 65 536. A wrong call,
a call over a budget, a wrong return type, an exception or a timeout ends the run as
an error, never as a win.

**The idea and the predicted numbers.** The worked solution takes the 128 plaintext
pairs with difference `0x0b` of the "Disjoint S-boxes" case. For each guess of K4 it
undoes the final key and the last S-boxes, XORs both values with `0x11` and runs both
steps again. With the right guess that is the difference `0xc0` after the S-boxes of
round 2, in the high S-box, while the pair's `0x08` is in the low one. So the round trip
closes for every state (16/16 and 16/16, Act 5), and only round 1 is left to chance:
p = 8/16 (Act 4), so 128 × p² = **32** quartets come back. For K3 it also undoes the
S-boxes of round 2 and XORs their input with `0x22`; then nothing is left to chance and
all **128** come back. Counted by a separate C program for every value of K2
and K3 (K1 and K4 cannot change the counts): the right K4 always gives exactly 32 and
every wrong guess at most 13; the right K3 always gives 128 and every wrong guess at
most 64. So the worked solution wins every game. The starter (`bytes([0, 0])`) and the
control (the same program with both changes made to the ciphertexts, as in Act 4, so
the guess is not used) win only when K3 and K4 are both 0.

On this 8-bit block the decryption table could also be computed from the encryption
table. Other attacks work too: the key sieve of Act 3 and a differential attack find both
keys with encryptions alone, and a unit test shows it. The game checks only the two keys
and cannot see which attack was used. The panel says so. The result is about this toy
cipher only.

The rules are in `src/challenge/boomerang-keys.ts`. Pyodide is served from this site
and loads only on the first run.

**Python kit.** The panel links to `return-path-python-kit.zip`, which plays the same
game on your own computer with Python 3.10 or newer and nothing else. Its source is in
[`python/`](python/), with its own [README](python/README.md).

## Real-World Usage

Round counts are from the primary papers. **Data and time complexities are
deliberately not quoted anywhere in this lab** — they were not verified against
the primary sources while it was written, and a confidently wrong exponent is
worse than no exponent.

- **Skipjack, 31 of 32 rounds.** Biham, Biryukov and Shamir broke Skipjack
  reduced to 31 rounds with a 24-round impossible differential (EUROCRYPT 1999) —
  at the time the best known attack on the cipher.
- **IDEA and Khufu.** The same authors named the technique "miss in the middle"
  and applied it to both (FSE 1999).
- **COCONUT98.** Wagner introduced the boomerang against a cipher designed to be
  provably secure against conventional differential cryptanalysis. It was. Two
  halves still got through.
- **AES-192 and AES-256, full round count.** Biryukov and Khovratovich's
  **related-key** boomerangs (ASIACRYPT 2009) reach both, and the switching
  techniques they introduced — the ladder switch and the S-box switch — are what
  this lab's first switch case is an instance of. Related-key is a far stronger
  model than the single-key one here, and these results do not threaten AES as
  deployed. This lab does not implement related-key boomerangs.
- **The correction.** Murphy (IEEE Trans. IT, 2011) showed independently chosen
  trails can be incompatible, so `p²q²` can be badly wrong. Cid, Huang, Peyrin,
  Sasaki and Song answered it with the BCT (EUROCRYPT 2018) — exact accounting for
  a one-layer switch, which is what Act 5 measures. The *problem* is Murphy's; the
  *tool* is Cid et al.'s.

Knudsen's DEAL report (1998) is an early, independent use of
impossible-differential reasoning. It is **not** the first: Biham had already used
related impossible-event reasoning on Ladder-DES, and zero DDT entries were long
known. Follow the history in Biham–Biryukov–Shamir 1999.

## How to Run Locally

```sh
git clone https://github.com/systemslibrarian/crypto-lab-return-path.git
cd crypto-lab-return-path
npm install
npm run dev          # http://localhost:5173/crypto-lab-return-path/
```

```sh
npm test             # 15 Python kit tests, then 169 unit tests (Vitest)
npm run build        # tsc --noEmit && vite build
npx playwright install chromium
npm run test:a11y    # the axe WCAG 2.1 A/AA gate
npm run test:claims  # 53 claims tests + 7 entry-experience gates + 15 Challenge tests
npm run test:challenge-mutations  # 48 deliberate mistakes in the Challenge rules, each caught by a named test
```

`npx playwright install chromium` — never `--with-deps`. That apt step wedged 547
runs across this fleet, and the GitHub runner image already carries the libraries
Chromium needs.

## Build & Verify

**169 unit tests (Vitest), all passing**, 9 of them for the Challenge, plus **15 tests
for the Python kit**. The checks that matter most:

| What | Where |
|---|---|
| The cipher agrees with `crypto-lab-biham-lens` on every plaintext — 1 024 keys with the textbook S-box, 256 with PRESENT — against a longhand transcription of that lab's own function | `src/crypto/spn.test.ts` |
| 16 pinned known-answer vectors, and the reference agreeing with all 16 | `src/crypto/spn.test.ts` |
| The round-key extension leaves rounds 0–4 untouched, for **all 65 536 master keys** | `src/crypto/spn.test.ts` |
| Only `K_R` is needed to sieve — checked against all 256 values of `K_{R-1}` | `src/crypto/spn.test.ts` |
| DDT and BCT recomputed by independent brute force, and the three BCT identities (first row and column `= 2ⁿ`, `BCT ≥ DDT` pointwise, entries even) | `src/crypto/tables.test.ts` |
| Reachability matches **exhaustive enumeration over all 65 536 keys**, in both directions — nothing achieved that was called impossible, and nothing called reachable that never occurs | `src/crypto/trails.test.ts` |
| The 3-round impossible differential rules out exactly the 30 single-active-nibble differences, with **zero occurrences in 8 388 608 pairs** | `src/crypto/trails.test.ts`, `experiments.test.ts` |
| There is no 4-round impossible differential, for any input difference, either S-box | `src/crypto/trails.test.ts` |
| Invariant I5: the sieve never eliminates the true subkey — 400 keys, fixed and random seeds | `src/crypto/experiments.test.ts` |
| The switch measured over all 256 middle states equals the BCT for **all 65 025 (β, γ) pairs** | `src/crypto/experiments.test.ts` |
| Complete-quartet counts over every master key are 49 152 for the weak-box disjoint case and 23 040 for the amplified case; intermediate states include the actual switch-round key XOR | `src/crypto/experiments.test.ts` |
| A census of every key reports the exact rate rather than a bootstrap interval | `src/crypto/experiments.test.ts` |
| The boomerang beats a real random-permutation null with non-overlapping intervals, and `p²q²` overstates the measurement | `src/crypto/experiments.test.ts` |
| The random-permutation null is `1/(N−3)`, not `1/(N−1)` — derived by enumerating **all 24 and all 40 320 permutations** of a 4- and an 8-element block under the same exclusion rule | `src/crypto/experiments.test.ts` |
| Intervals resample keys, not quartets: the cluster bootstrap is wider than the pooled Wilson interval, and the distinguisher survives the correction at the shipped default | `src/crypto/experiments.test.ts` |
| `bestTrail` and `bestDifferential` each maximise what their name says, against an exhaustive sweep of all 65 025 endpoint pairs — and disagree from four rounds on | `src/crypto/trails.test.ts` |
| Latest-request-wins: out-of-order and twenty-deep responses authorise exactly one render, the newest, and a stale answer cannot clear the busy state | `src/ui/latest.test.ts` |
| The Challenge reproduces a separate C program's codebook and return counts, wins fresh games with the inside change, and loses them with the change outside; each part of the win rule, every refusal and both budgets are tested on their own | `src/challenge/boomerang-keys.test.ts`, `python/tests/test_kit.py` |

**The WCAG 2.1 A/AA gate** (`e2e/a11y.spec.ts`) drives the lab through every
state it teaches — all eight quartet steps, all four switch cases, every refusal
path, both S-boxes, every disclosure — and scans each at 1280px and 380px. It
asserts axe's `violations` **and** its `incomplete` bucket, computes contrast
arithmetically over composited surfaces, measures non-text contrast and generated
content against a ratcheted baseline (which is **empty**), and checks reflow,
scroller keyboard reach and focus visibility. Zero violations; the deploy is
blocked if that changes.

**The claims suite** (`e2e/claims.spec.ts`, 53 tests) checks the page tells the
truth: the DDT, the BCT, the switch rate and the miss-in-the-middle diagram's
forward set are all re-derived in the test from the S-box the page itself prints;
every failure path names its actual cause; a changed input retires its verdict
while re-entering the same value does not; and the negative claim's fixture is
reached through the UI, shown to be green in every check, and asserted to carry
its limitation on screen, outside every disclosure. Controlled worker delivery
checks edits during pending runs and deliberately reversed completion order;
a forced invariant breach must remove every sieve success claim. Zero sampled
matches, estimates below a positive interval, and a detectable return deficit
are checked separately. Case stories and complete quartet states follow both
the selected S-box and the split.

**The Challenge** (`e2e/challenge.spec.ts`, 15 tests, run by `npm run test:claims`)
runs real Python in the page: the worked solution wins every game, the starter and the
control win none, every broken rule is an error, and the panel passes axe at three
widths. **48 deliberate mistakes** in the rules (`scripts/challenge-mutations.mjs`) are
each caught by a named unit test; `npm run test:challenge-mutations` applies them one at a
time. `python/fixtures/boomerang-keys.json` was computed by the separate C program
`python/fixtures/boomerang-keys.c`; its four-round vectors match the 16 pinned above.

**The entry gate** (`e2e/entry.spec.ts`, 7 tests) enforces the things that make
the page enterable rather than merely correct: a real interaction inside the
first desktop viewport, the headline paradox complete within two phone screens,
both of its numbers on screen and matching the page's own S-box, the teaser's one
action landing on a stepped quartet, and a **ratcheted ceiling on arrival-state
copy** — 2 200 words, down from 3 181 before the reduction pass. The ceiling may
be lowered, never raised.

## Performance

Everything runs in a Web Worker, with a main-thread fallback so a Worker that
fails to load leaves a slow page rather than an empty one. Every panel shows its
elapsed time and which path produced it. On this machine: the arrival state
settles in well under a second; the full 65 536-key exhaustive run in Act 2 takes
about 3.5 seconds; Act 5's switch measurement is 256 operations and is instant.

Every run prints its sample size, and every measured rate carries a confidence
interval computed by resampling **keys** — the independent unit — rather than
quartets. Rapid changes cannot show one input's label beside another's evidence:
each panel issues a monotonic request ticket and drops any response that is no
longer the newest, including for the purpose of clearing its busy state.

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Source of the textbook S-box.** Howard M. Heys. A Tutorial on Linear and Differential Cryptanalysis. Cryptologia 26(3), pp. 189–221, 2002. [doi:10.1080/0161-110291890885](https://doi.org/10.1080/0161-110291890885). A step-by-step tutorial that applies differential and linear cryptanalysis to a basic substitution-permutation network and reports experimental results. This lab's default S-box comes from it, and its account of the difference distribution table and of building a differential trail is the background Act 1 assumes.
- **Impossible-differential attack on Skipjack.** Eli Biham, Alex Biryukov, Adi Shamir. Cryptanalysis of Skipjack Reduced to 31 Rounds Using Impossible Differentials. Journal of Cryptology 18(4), pp. 291–311, 2005. [doi:10.1007/s00145-005-0129-3](https://doi.org/10.1007/s00145-005-0129-3). Breaks Skipjack reduced to 31 of its 32 rounds with a 24-round impossible differential: every key guess that would produce a difference that cannot occur is struck out. Act 3 runs the same kind of key sieve on the toy cipher, with a three-round impossible differential aimed at the last round. This is the journal version of the EUROCRYPT ’99 paper.
- **Miss-in-the-middle attacks.** Eli Biham, Alex Biryukov, Adi Shamir. Miss in the Middle Attacks on IDEA and Khufu. Fast Software Encryption (FSE ’99), Lecture Notes in Computer Science, pp. 124–138, 1999. [doi:10.1007/3-540-48519-8_10](https://doi.org/10.1007/3-540-48519-8_10). Names the technique “miss in the middle” and applies it to IDEA and Khufu: a difference followed forward and a difference followed backward that can never meet in the middle. Act 2's diagram draws that meeting on the toy cipher, with the forward-reachable and backward-required middle differences and their empty intersection.
- **Original boomerang attack.** David Wagner. The Boomerang Attack. Fast Software Encryption (FSE ’99), Lecture Notes in Computer Science, pp. 156–170, 1999. [doi:10.1007/3-540-48519-8_12](https://doi.org/10.1007/3-540-48519-8_12). Introduces the boomerang: two short differentials, one through each half of the cipher, joined by quartets that go forward by encryption and come back by adaptive chosen-ciphertext decryption, with the p²q² estimate of how often they return. Wagner applied it to COCONUT98, a cipher designed to resist conventional differential cryptanalysis. Act 4 runs the quartet procedure against that estimate, and the Challenge asks students to write the attack in Python.
- **Why the p²q² estimate can fail.** Sean Murphy. The Return of the Cryptographic Boomerang. IEEE Transactions on Information Theory 57(4), pp. 2517–2521, 2011. [doi:10.1109/TIT.2011.2111091](https://doi.org/10.1109/TIT.2011.2111091). Gives realistic examples in which boomerang analysis yields highly inaccurate probabilities, and concludes that security estimates based on boomerang or rectangle analysis must be viewed sceptically. Acts 4 and 5 measure the estimate missing on the toy cipher, including a switch whose two trails can never join.
- **The Boomerang Connectivity Table.** Carlos Cid, Tao Huang, Thomas Peyrin, Yu Sasaki, Ling Song. Boomerang Connectivity Table: A New Cryptanalysis Tool. Advances in Cryptology – EUROCRYPT 2018, Lecture Notes in Computer Science, pp. 683–714, 2018. [doi:10.1007/978-3-319-78375-8_22](https://doi.org/10.1007/978-3-319-78375-8_22). Defines the BCT, which counts how often the boomerang's round trip through one S-box layer returns, and uses it to account for the switch between the two halves. Act 5 computes the BCT from the page's S-box and measures the switch over all 256 middle states against it. An open copy is IACR ePrint 2018/161.
- **Related-key boomerangs on the full AES.** Alex Biryukov, Dmitry Khovratovich. Related-Key Cryptanalysis of the Full AES-192 and AES-256. Advances in Cryptology – ASIACRYPT 2009, Lecture Notes in Computer Science, pp. 1–18, 2009. [doi:10.1007/978-3-642-10366-7_1](https://doi.org/10.1007/978-3-642-10366-7_1). Related-key boomerang attacks on the full AES-192 and AES-256, built with the ladder switch and the S-box switch. The first case in Act 5 is an instance of that switching; the related-key model is far stronger than the single-key one in this lab, which does not implement it. An open copy is IACR ePrint 2009/317.
- **AES component.** National Institute of Standards and Technology (US). Advanced Encryption Standard (AES). FIPS 197, updated 2023. [doi:10.6028/NIST.FIPS.197-upd1](https://doi.org/10.6028/NIST.FIPS.197-upd1). The defining AES construction specification for the component named in the lab.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`. Run `npm run reading:write` in the application directory after editing it; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

## Related demos

This is the third lab on one cipher: Biham Lens defines it and Matsui Line breaks it linearly, and the three are meant to be read in order.

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Biham Lens](https://systemslibrarian.github.io/crypto-lab-biham-lens/)
- [Matsui Line](https://systemslibrarian.github.io/crypto-lab-matsui-line/)
- [Misty Lens](https://systemslibrarian.github.io/crypto-lab-misty-lens/)

<!-- END GENERATED RELATED DEMOS -->
