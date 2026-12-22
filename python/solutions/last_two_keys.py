ALPHA = 0x0b  # plaintext difference of the "Disjoint S-boxes" case in Acts 4 and 5


def recover(oracle) -> bytes:
    info = oracle.info()
    box, wiring = info["sbox"], info["wiring"]
    S = [box[v >> 4] << 4 | box[v & 15] for v in range(256)]
    S_inv = [0] * 256
    for v in range(256):
        S_inv[S[v]] = v
    P = [sum(1 << wiring[i] for i in range(8) if v >> i & 1) for v in range(256)]
    P_inv = [0] * 256
    for v in range(256):
        P_inv[P[v]] = v

    # The block has only 256 values, so every encryption and every decryption fits in the budget.
    E = oracle.encrypt(list(range(256)))
    D = oracle.decrypt(list(range(256)))
    pairs = [(E[p], E[p ^ ALPHA]) for p in range(256) if p < p ^ ALPHA]

    def returns(shift, g):
        """How many of the 128 quartets come back when both ciphertexts are changed by shift(c, g)."""
        return sum(D[shift(c1, g)] ^ D[shift(c2, g)] == ALPHA for c1, c2 in pairs)

    # Step 1, K4. Undo the final key (guess g) and the last S-boxes, XOR their input with 0x11 and
    # run both again. With the right g this change is the difference 0xc0 after the S-boxes of
    # round 2: the high S-box. Round 1 must turn 0x0b into 0x02 (p = 8/16), and the wiring moves
    # that to 0x08: the low S-box of round 2. Different S-boxes, so the round trip always closes
    # (16/16 and 16/16). Both pairs of the quartet must pass round 1, so 128 * p * p = 32 quartets
    # come back. A wrong guess puts the change in the wrong place.
    def inside_last_round(c, g):
        return S[S_inv[c ^ g] ^ 0x11] ^ g

    k4 = max(range(256), key=lambda g: returns(inside_last_round, g))

    # Step 2, K3. With K4 known, undo the last S-boxes. With a guess g of K3, undo the wiring and the
    # S-boxes of round 2 too. XOR their input with 0x22. With the right g this is 0x30 after the
    # S-boxes of round 1: the high S-box. The plaintext difference 0x0b is in the low S-box. Nothing
    # is left to chance, so all 128 quartets come back.
    def before_round_two(c, g):
        return S[P[S[S_inv[P_inv[S_inv[c ^ k4] ^ g]] ^ 0x22]] ^ g] ^ k4

    k3 = max(range(256), key=lambda g: returns(before_round_two, g))
    return bytes([k3, k4])
