"""The Return Path game: find the last two round keys of the toy cipher with boomerangs.

The cipher is the three-round toy SPN of the page: an 8-bit block, the textbook S-box on both
4-bit halves, a fixed wiring of the 8 bits, and four round keys K1, K2, K3, K4 (K4 is the final
mixing key). Every game has four new independent random round keys. Your program may encrypt
and decrypt: up to 256 values in each direction, counted separately. It returns bytes([K3, K4]).

This file is a separate Python version of the cipher and of the rules on the page. It uses only
the Python standard library.
"""

import secrets
from collections import namedtuple

EXERCISES = ("last-two-keys",)
ROUNDS = 3
BLOCK_BITS = 8
ENCRYPT_BUDGET = 256
DECRYPT_BUDGET = 256
MAX_VALUES = 256
INFO_LIMIT = 8

# The textbook S-box (Heys, Stinson) and the wiring: bit i of a byte moves to bit WIRING[i].
SBOX = (0xE, 0x4, 0xD, 0x1, 0x2, 0xF, 0xB, 0x8, 0x3, 0xA, 0x6, 0xC, 0x5, 0x9, 0x0, 0x7)
WIRING = (7, 3, 6, 2, 5, 1, 4, 0)
SBOX_INVERSE = tuple(SBOX.index(value) for value in range(16))

Result = namedtuple("Result", "won title detail")


def substitute(state, box=SBOX):
    """The S-box on both 4-bit halves of a byte."""
    return box[state >> 4] << 4 | box[state & 0xF]


def wire(state, wiring=WIRING):
    """Move bit i of the byte to bit wiring[i]."""
    out = 0
    for bit, target in enumerate(wiring):
        if state >> bit & 1:
            out |= 1 << target
    return out


def unwire(state):
    return wire(state, tuple(WIRING.index(bit) for bit in range(8)))


def encrypt(plaintext, round_keys):
    """XOR the round key, run the S-boxes, then the wiring, except in the last round. XOR K4 at the end."""
    state = plaintext
    for number in range(ROUNDS):
        state = substitute(state ^ round_keys[number])
        if number < ROUNDS - 1:
            state = wire(state)
    return state ^ round_keys[ROUNDS]


def decrypt(ciphertext, round_keys):
    state = ciphertext ^ round_keys[ROUNDS]
    for number in reversed(range(ROUNDS)):
        if number < ROUNDS - 1:
            state = unwire(state)
        state = substitute(state, SBOX_INVERSE) ^ round_keys[number]
    return state


def deal_round_keys():
    """Four new independent random bytes: K1, K2, K3, K4."""
    return tuple(secrets.token_bytes(4))


def public_info():
    return {
        "rounds": ROUNDS,
        "block_bits": BLOCK_BITS,
        "sbox": list(SBOX),
        "wiring": list(WIRING),
        "encryptions": ENCRYPT_BUDGET,
        "decryptions": DECRYPT_BUDGET,
    }


def as_argument(arguments):
    """One argument arrives as itself, several arrive as one list, as on the page."""
    return arguments[0] if len(arguments) == 1 else list(arguments)


def is_whole(value):
    """A whole number from 0 to 255. The page receives 3.0 as 3, so this accepts it too."""
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value == int(value) and 0 <= value <= 255


def read_values(argument, method):
    if not isinstance(argument, (list, tuple)) or not 1 <= len(argument) <= MAX_VALUES or not all(is_whole(value) for value in argument):
        raise ValueError(
            f"Call oracle.{method}(values) with a list of 1 to {MAX_VALUES} whole numbers from 0 to 255, "
            f"for example oracle.{method}([0, 11])."
        )
    return [int(value) for value in argument]


def read_answer(answer):
    if isinstance(answer, bytes):
        if len(answer) == 2:
            return answer
        raise ValueError(f"recover(oracle) must return exactly 2 bytes, bytes([k3, k4]), but it returned {len(answer)} bytes.")
    raise TypeError("recover(oracle) must return 2 bytes: bytes([k3, k4]), the round key of round 3 first, then the final mixing key K4.")


def judge(round_keys, answer, used):
    """Check the second byte (K4) first, then the first byte (K3), and say what happened."""
    k3, k4 = round_keys[2], round_keys[3]
    usage = (
        f"You used {used['encryptions']} of {ENCRYPT_BUDGET} encryptions and "
        f"{used['decryptions']} of {DECRYPT_BUDGET} decryptions."
    )
    if answer[1] != k4:
        return Result(
            False,
            "The final mixing key K4 is wrong",
            f"K4 was 0x{k4:02x}, and your second byte was 0x{answer[1]:02x}. {usage} For each guess of K4, "
            "undo the final key and the last S-boxes, change both values there, run both steps again "
            "and count the quartets that come back. The right guess brings back the most.",
        )
    if answer[0] != k3:
        return Result(
            False,
            "K4 is right, but K3 is wrong",
            f"K4 was 0x{k4:02x}, as you said. K3 was 0x{k3:02x}, and your first byte was 0x{answer[0]:02x}. {usage} "
            "With K4 known, undo the last S-boxes, guess K3 and make the change just before the S-boxes of round 2.",
        )
    return Result(True, "Both round keys found", f"K3 was 0x{k3:02x} and K4 was 0x{k4:02x}. {usage}")


class Game:
    """One fresh game. Your program receives its public methods as `oracle`."""

    def __init__(self, exercise, round_keys=None):
        if exercise not in EXERCISES:
            raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
        self._keys = tuple(round_keys) if round_keys is not None else deal_round_keys()
        self._info_calls = 0
        self._used = {"encryptions": 0, "decryptions": 0}

    def info(self, *arguments):
        """The public facts: rounds, block size, S-box, wiring and the two budgets."""
        self._info_calls += 1
        if self._info_calls > INFO_LIMIT:
            raise RuntimeError(f"This game allows at most {INFO_LIMIT} calls to its public helper oracles.")
        argument = as_argument(arguments)
        empty = argument is None or (isinstance(argument, (list, tuple)) and len(argument) == 0)
        if not empty:
            raise TypeError("Call oracle.info() with nothing between the parentheses.")
        return public_info()

    def _charge(self, arguments, method):
        values = read_values(as_argument(arguments), method)
        field = "encryptions" if method == "encrypt" else "decryptions"
        budget = ENCRYPT_BUDGET if method == "encrypt" else DECRYPT_BUDGET
        total = self._used[field] + len(values)
        if total > budget:
            raise RuntimeError(
                f"Over budget: this game allows {budget} {field}, and this call with {len(values)} "
                f"{'value' if len(values) == 1 else 'values'} brings your total to {total}. "
                "The game ends as an error, never a win."
            )
        self._used[field] = total
        return values

    def encrypt(self, *arguments):
        """Ciphertexts of a list of plaintexts (whole numbers 0 to 255)."""
        return [encrypt(value, self._keys) for value in self._charge(arguments, "encrypt")]

    def decrypt(self, *arguments):
        """Plaintexts of a list of ciphertexts (whole numbers 0 to 255)."""
        return [decrypt(value, self._keys) for value in self._charge(arguments, "decrypt")]

    def finish(self, answer):
        return judge(self._keys, read_answer(answer), self._used)


def create_game(exercise):
    return Game(exercise)
