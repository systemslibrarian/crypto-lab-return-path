ALPHA = 0x0b  # plaintext difference of the "Disjoint S-boxes" case in Acts 4 and 5


def recover(oracle) -> bytes:
    info = oracle.info()
    box, wiring = info["sbox"], info["wiring"]

    # Tables for a whole byte. S runs the S-box on both 4-bit halves; P moves bit i to bit wiring[i].
    S = [box[v >> 4] << 4 | box[v & 15] for v in range(256)]
    S_inv = [0] * 256
    for v in range(256):
        S_inv[S[v]] = v
    P = [sum(1 << wiring[i] for i in range(8) if v >> i & 1) for v in range(256)]
    P_inv = [0] * 256
    for v in range(256):
        P_inv[P[v]] = v

    # The block has only 256 values, so every encryption and every decryption fits in the budget.
    E = oracle.encrypt(list(range(256)))  # E[p] is the ciphertext of plaintext p
    D = oracle.decrypt(list(range(256)))  # D[c] is the plaintext of ciphertext c
    pairs = [(E[p], E[p ^ ALPHA]) for p in range(256) if p < p ^ ALPHA]
    print(len(pairs), "ciphertext pairs, the first:", [f"{c:02x}" for c in pairs[0]])

    # TODO: find K4 first, then K3. How can a quartet tell you whether a guess of K4 is right?
    k3, k4 = 0, 0
    return bytes([k3, k4])  # the round key of round 3, then the final mixing key K4
