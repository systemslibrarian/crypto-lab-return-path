# Return Path Python kit

This kit plays the same game as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-return-path/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/last_two_keys.py` and read it. It already builds the tables you need and asks
   for every encryption and every decryption.
2. Run it. It answers `bytes([0, 0])`, so it wins no games yet.

   ```sh
   python3 run_game.py starters/last_two_keys.py
   ```

3. Change the program until it wins.

On Windows, type `py` instead of `python3`.

## The game

The cipher is the toy cipher of the page with **three rounds**. Each round XORs a round key, runs
the S-box on both 4-bit halves of the byte and moves the bits with the wiring. The last round has
no wiring. At the end the final mixing key K4 is XORed.

    state = plaintext
    round 1: state = wiring(S(state XOR K1))
    round 2: state = wiring(S(state XOR K2))
    round 3: state = S(state XOR K3)
    ciphertext = state XOR K4

Every game has four new round keys K1, K2, K3 and K4, each an independent random byte. (The
exhibits make them from one 16-bit key, but then a program could simply try all 65,536 keys.)

Your program has the function `recover(oracle)` and returns `bytes([k3, k4])`: exactly 2 bytes,
the round key of round 3 first, then the final mixing key K4. You win a game when both bytes are
right. A program that only guesses wins 1 game in 65,536.

| Call | What it does | Limit per game |
| --- | --- | --- |
| `oracle.info()` | the number of rounds, the S-box, the wiring and the two budgets | 8 calls, free |
| `oracle.encrypt(values)` | the ciphertexts of a list of plaintexts | 256 values in total |
| `oracle.decrypt(values)` | the plaintexts of a list of ciphertexts | 256 values in total |

`values` is a list of 1 to 256 whole numbers from 0 to 255. The two budgets are counted
separately. A value that you ask for twice counts twice. A wrong call, a call over a budget, a
wrong return type or an exception ends the game as an error, never as a win, also when your
program catches the error.

`info()["sbox"]` lists S(0) to S(15) for one 4-bit half. `info()["wiring"][i]` is the bit that
bit i moves to, with bit 0 the least significant.

Note: `hex` is one of the kit's helper functions and reads hexadecimal text, as on the page. To
print a number in hexadecimal, write `f"{n:02x}"`.

## The idea, and the numbers to predict

Acts 4 and 5 of the page use the boomerang case "Disjoint S-boxes": plaintext difference
alpha = 0x0b, difference beta = 0x08 at the input of round 2, and a round-trip table entry of
16/16 for both S-boxes of round 2. Round 1 turns 0x0b into 0x02 with probability p = 8/16.

On the page the second pair is made by XORing both ciphertexts with a fixed value. In this game,
guess K4 and undo the final key and the last S-boxes. Then you can change both values *inside* the
cipher and run the two steps again. Before you run anything, work out: for the right guess of K4,
how many of the 128 quartets should come back? (Answer in `solutions/last_two_keys.py`.)

Other attacks also work on a cipher this small. The key sieve of Act 3 and a differential attack
find both keys with encryptions alone. The game checks only the two keys, so it cannot see which
attack you used. The task is to do it with the boomerang.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

As on the page, your program runs in its own Python process and gets only the methods of the oracle.
The secret values stay in the other process. Your program may use 4 seconds for each game. An error, a
broken rule or more time than that ends the whole run, and the stopped game is not a win and not a loss.

## What is in the kit

- `starters/`: the program for you to finish.
- `solutions/`: one worked answer. Try it yourself first.
- `oracle.py`: the cipher and the rules of the game, in Python.
- `run_game.py`: plays the games and counts the wins.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: small helper functions, also available on the page. You do not need to read them.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`. `fixtures/boomerang-keys.c` is the separate C program
  that computed the expected values; `./boomerang-keys --all` checks the worked attack for every
  value of K2 and K3.

This cipher has an 8-bit block and is built to be broken. Nothing here says anything about a
cipher that anyone uses.
