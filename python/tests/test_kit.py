"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True

import oracle  # noqa: E402
import run_game  # noqa: E402

FIXTURE = json.loads((ROOT / "fixtures" / "boomerang-keys.json").read_text(encoding="utf-8"))
KEYS = tuple(FIXTURE["round_keys"])
SOLUTION = (ROOT / "solutions" / "last_two_keys.py").read_text(encoding="utf-8")
# The control: the same program with both changes made to the ciphertext, outside the cipher.
CONTROL = SOLUTION.replace("return S[S_inv[c ^ g] ^ 0x11] ^ g", "return c ^ 0x11").replace(
    "return S[P[S[S_inv[P_inv[S_inv[c ^ k4] ^ g]] ^ 0x22]] ^ g] ^ k4", "return c ^ 0x22"
)


def program(source, name="last_two_keys.py"):
    path = ROOT / "tests" / f"_{name}"
    path.write_text(source, encoding="utf-8")
    try:
        return run_game.load_program(path)
    finally:
        path.unlink()


def play_fixed(source, keys=KEYS):
    """Play one game with fixed round keys through the same oracle the command line uses."""
    game = oracle.Game("last-two-keys", keys)
    door, errors = run_game.open_oracle(game)
    answer = program(source)()(door)
    if errors:
        raise errors[0]
    return game.finish(run_game.as_sent(answer)), game


def counts(game, inside=True):
    """Returns per guess for both steps, written here a second time from the contract."""
    S = [oracle.substitute(v) for v in range(256)]
    S_inv = [oracle.substitute(v, oracle.SBOX_INVERSE) for v in range(256)]
    P = [oracle.wire(v) for v in range(256)]
    P_inv = [oracle.unwire(v) for v in range(256)]
    E = game.encrypt(list(range(256)))
    D = game.decrypt(list(range(256)))
    pairs = [(E[p], E[p ^ 0x0B]) for p in range(256) if p < p ^ 0x0B]

    def returns(shift):
        return sum(D[shift(a)] ^ D[shift(b)] == 0x0B for a, b in pairs)

    one = [returns((lambda c, g=g: S[S_inv[c ^ g] ^ 0x11] ^ g) if inside else (lambda c: c ^ 0x11)) for g in range(256)]
    k4 = one.index(max(one))
    two = [
        returns((lambda c, g=g: S[P[S[S_inv[P_inv[S_inv[c ^ k4] ^ g]] ^ 0x22]] ^ g] ^ k4) if inside else (lambda c: c ^ 0x22))
        for g in range(256)
    ]
    return one, two


class CipherTests(unittest.TestCase):
    def test_the_c_programs_codebook_and_counts_are_reproduced(self):
        self.assertEqual([oracle.encrypt(p, KEYS) for p in range(256)], FIXTURE["codebook"])
        self.assertEqual([oracle.decrypt(c, KEYS) for c in FIXTURE["codebook"]], list(range(256)))
        self.assertEqual((list(oracle.SBOX), list(oracle.WIRING)), (FIXTURE["sbox"], FIXTURE["wiring"]))
        one, two = counts(oracle.Game("last-two-keys", KEYS))
        self.assertEqual(one, FIXTURE["step1_returns_by_guess"])
        self.assertEqual(two, FIXTURE["step2_returns_by_guess"])
        self.assertEqual((one[KEYS[3]], two[KEYS[2]]), (32, 128))
        outside = counts(oracle.Game("last-two-keys", KEYS), inside=False)
        self.assertEqual(outside, (FIXTURE["outside_step1_returns_by_guess"], FIXTURE["outside_step2_returns_by_guess"]))

    def test_the_four_round_vectors_of_the_exhibits(self):
        """The same cipher with four rounds and the 16-bit key schedule gives the lab's pinned vectors."""
        def schedule(master):
            keys = []
            for _ in range(5):
                keys.append(master & 0xFF)
                master = ((master << 4) | (master >> 12)) & 0xFFFF
            return keys

        def four_rounds(plaintext, keys):
            state = plaintext
            for number in range(4):
                state = oracle.substitute(state ^ keys[number])
                if number < 3:
                    state = oracle.wire(state)
            return state ^ keys[4]

        for master, plaintext, ciphertext in FIXTURE["four_round_vectors"]:
            self.assertEqual(four_rounds(plaintext, schedule(master)), ciphertext, (master, plaintext))


class GameTests(unittest.TestCase):
    def test_info_gives_public_facts_only_and_every_game_has_new_keys(self):
        self.assertEqual(
            oracle.Game("last-two-keys", KEYS).info(),
            {"rounds": 3, "block_bits": 8, "sbox": FIXTURE["sbox"], "wiring": FIXTURE["wiring"], "encryptions": 256, "decryptions": 256},
        )
        self.assertEqual(oracle.create_game("last-two-keys").info(), oracle.Game("last-two-keys", KEYS).info())
        dealt = {oracle.deal_round_keys() for _ in range(200)}
        self.assertGreater(len(dealt), 195)
        self.assertTrue(all(len(keys) == 4 and all(0 <= byte <= 255 for byte in keys) for keys in dealt))
        # Each key has two halves of 4 bits. In 4000 draws every value of a half appears about 250 times (standard
        # deviation 15), and two halves are equal about 250 times: no key is fixed, and no key repeats another one.
        halves = [[half for byte in oracle.deal_round_keys() for half in (byte >> 4, byte & 15)] for _ in range(4000)]
        for one in range(8):
            for value in range(16):
                self.assertGreater(sum(row[one] == value for row in halves), 150)
            for two in range(one):
                self.assertLess(sum(row[one] == row[two] for row in halves), 400)
        firsts = {oracle.create_game("last-two-keys").encrypt([0])[0] for _ in range(30)}
        self.assertGreater(len(firsts), 8)

    def test_each_part_of_the_win_rule_matters_on_its_own(self):
        used = {"encryptions": 1, "decryptions": 2}
        k3, k4 = KEYS[2], KEYS[3]
        self.assertEqual(oracle.judge(KEYS, bytes([k3, k4]), used).title, "Both round keys found")
        self.assertEqual(oracle.judge(KEYS, bytes([k3, k4 ^ 1]), used).title, "The final mixing key K4 is wrong")
        self.assertEqual(oracle.judge(KEYS, bytes([k3 ^ 1, k4]), used).title, "K4 is right, but K3 is wrong")
        self.assertFalse(oracle.judge(KEYS, bytes([KEYS[0], KEYS[1]]), used).won)
        self.assertEqual(
            oracle.judge((1, 2, 0x96, 0x2F), bytes([0x96, 0x2F]), {"encryptions": 256, "decryptions": 200}).detail,
            "K3 was 0x96 and K4 was 0x2f. You used 256 of 256 encryptions and 200 of 256 decryptions.",
        )
        # The same sentences as on the page (src/challenge/boomerang-keys.test.ts has them too).
        self.assertEqual(
            oracle.judge((1, 2, 0x96, 0x2F), bytes([0x96, 0x00]), {"encryptions": 0, "decryptions": 0}).detail,
            "K4 was 0x2f, and your second byte was 0x00. You used 0 of 256 encryptions and 0 of 256 decryptions. For each "
            "guess of K4, undo the final key and the last S-boxes, change both values there, run both steps again and count "
            "the quartets that come back. The right guess brings back the most.",
        )
        self.assertEqual(
            oracle.judge((1, 2, 0x96, 0x2F), bytes([0x05, 0x2F]), {"encryptions": 256, "decryptions": 200}).detail,
            "K4 was 0x2f, as you said. K3 was 0x96, and your first byte was 0x05. You used 256 of 256 encryptions and 200 of "
            "256 decryptions. With K4 known, undo the last S-boxes, guess K3 and make the change just before the S-boxes of round 2.",
        )

    def test_wrong_answers_calls_and_budgets_stop_the_game(self):
        for wrong in (None, 7, "962f", [0x96, 0x2F], (b"\x96", b"\x2f")):
            with self.assertRaisesRegex(TypeError, r"must return 2 bytes: bytes\(\[k3, k4\]\)"):
                oracle.Game("last-two-keys", KEYS).finish(wrong)
        for length in (0, 1, 3):
            with self.assertRaisesRegex(ValueError, f"exactly 2 bytes, bytes\\(\\[k3, k4\\]\\), but it returned {length} bytes"):
                oracle.Game("last-two-keys", KEYS).finish(bytes(length))
        for method in ("encrypt", "decrypt"):
            for wrong in ((5,), ([],), ([256],), ([-1],), ([1.5],), (["a"],), ([True],), (None,), ([0] * 257,), (b"\x01",), ()):
                with self.assertRaisesRegex(ValueError, f"Call oracle.{method}\\(values\\) with a list of 1 to 256 whole numbers"):
                    getattr(oracle.Game("last-two-keys", KEYS), method)(*wrong)
            game = oracle.Game("last-two-keys", KEYS)
            for _ in range(2):  # the budget adds up over all calls: 100 + 100 + 57 is one too many
                self.assertEqual(len(getattr(game, method)([7] * 100)), 100)
            field = "encryptions" if method == "encrypt" else "decryptions"
            with self.assertRaisesRegex(RuntimeError, f"allows 256 {field}, and this call with 57 values brings your total to 257"):
                getattr(game, method)([7] * 57)
        # As on the page: several arguments arrive as one list, and 3.0 counts as 3.
        game = oracle.Game("last-two-keys", KEYS)
        self.assertEqual(game.encrypt(1, 2), game.encrypt([1.0, 2]))
        with self.assertRaisesRegex(TypeError, "nothing between the parentheses"):
            game.info("please")
        self.assertEqual(game.info(()), game.info([]))
        for _ in range(oracle.INFO_LIMIT - 3):  # the three calls above count too, even the refused one
            game.info()
        with self.assertRaisesRegex(RuntimeError, "at most 8 calls"):
            game.info()


class ProgramTests(unittest.TestCase):
    def test_the_solution_wins_and_the_control_and_the_starter_do_not(self):
        result, _ = play_fixed(SOLUTION)
        self.assertEqual(result.title, "Both round keys found")
        start = run_game.load_program(ROOT / "solutions" / "last_two_keys.py")
        for _ in range(3):
            self.assertTrue(run_game.play(start(), "last-two-keys").won)
        self.assertNotEqual(CONTROL, SOLUTION)
        self.assertEqual(CONTROL.count("return c ^ 0x"), 2)
        lost, game = play_fixed(CONTROL)
        self.assertEqual(lost.title, "The final mixing key K4 is wrong")
        self.assertIn("your second byte was 0x00", lost.detail)
        starter, _ = play_fixed((ROOT / "starters" / "last_two_keys.py").read_text(encoding="utf-8"))
        self.assertFalse(starter.won)

    def test_a_broken_rule_ends_the_game_even_when_the_program_catches_it(self):
        source = (
            "def recover(oracle) -> bytes:\n"
            "    try:\n"
            "        oracle.encrypt(list(range(200)))\n"
            "        oracle.encrypt(list(range(57)))\n"
            "    except Exception:\n"
            "        pass\n"
            "    return bytes(2)\n"
        )
        with self.assertRaisesRegex(RuntimeError, "Over budget"):
            play_fixed(source)

    def test_the_command_line_picks_the_exercise_and_counts(self):
        for folder, line in (("solutions", "last-two-keys: 2/2 wins"), ("starters", "last-two-keys: 0/2 wins")):
            command = [sys.executable, "-B", str(ROOT / "run_game.py"), str(ROOT / folder / "last_two_keys.py"), "--trials", "2"]
            done = subprocess.run(command, capture_output=True, text=True, check=True)
            self.assertIn(line, done.stdout)


if __name__ == "__main__":
    unittest.main()
