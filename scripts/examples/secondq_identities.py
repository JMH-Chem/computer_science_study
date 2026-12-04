#!/usr/bin/env python3
"""Numerical checks of second-quantization identities with Jordan-Wigner matrices (numpy only).

Evidence for the derivations on the second-quantization concept page.
Run without arguments:  python scripts/examples/secondq_identities.py
Output -> python/expected/secondq_identities.txt

Fock space of M = 6 spin orbitals (dimension 2^6 = 64), reference |Phi> = |111000>
(spin orbitals 0, 1, 2 occupied = hole indices i, j; 3, 4, 5 virtual = particle indices a, b).
Real one- and two-electron integrals with the full permutational symmetry are generated with a fixed
seed (they are NOT physical values; only the algebra is tested). Each line reports the largest absolute
deviation and whether it is below 1e-10.

Checked
  1. anticommutation relations
  2. Wick expansion of a+_p a+_q a_s a_r relative to |Phi> (normal order = q-creators left,
     q-annihilators right, with the permutation sign; contractions a+_i a_j = delta_ij n_i)
  3. <Phi|{...}|Phi> = 0 for every normal-ordered string of length 2 and 4
  4. H = E_HF + F_N + V_N with f_pq = h_pq + sum_i <pi||qi>, E_HF = sum_i h_ii + 1/2 sum_ij <ij||ij>,
     V_N = 1/4 sum <pq||rs> {a+_p a+_q a_s a_r}
  5. Slater-Condon rules: <Phi|H|Phi_i^a> = f_ia, <Phi|H|Phi_ij^ab> = <ij||ab>,
     with |Phi_i^a> = a+_a a_i |Phi>, |Phi_ij^ab> = a+_a a+_b a_j a_i |Phi>
  6. <Phi|a+_i a_a a+_b a_j|Phi> = delta_ij delta_ab for all i, j, a, b
  7. spin-adapted operators (3 spatial orbitals, spin orbitals 2p = p alpha, 2p+1 = p beta):
     [E_pq, E_rs] = delta_qr E_ps - delta_ps E_rq, and [S^2, E_pq] = 0
  8. [N, H] = 0 (H conserves the electron number)
"""
from functools import reduce
from itertools import product

import numpy as np

M = 6
OCC = [1, 1, 1, 0, 0, 0]
TOL = 1e-10

I2 = np.eye(2)
Z = np.diag([1.0, -1.0])
LOWER = np.array([[0.0, 1.0], [0.0, 0.0]])
A = [reduce(np.kron, [Z] * p + [LOWER] + [I2] * (M - p - 1)) for p in range(M)]
AD = [x.T for x in A]
ID = np.eye(2**M)
PHI = np.zeros(2**M)
PHI[int("".join(map(str, OCC)), 2)] = 1.0
HOLES = [p for p in range(M) if OCC[p]]
PARTS = [p for p in range(M) if not OCC[p]]


def op(kind, p):
    return AD[p] if kind == "c" else A[p]


def is_q_annihilator(kind, p):
    """Operators that give zero on |Phi>: a_a (virtual) and a+_i (occupied)."""
    return (kind == "a" and not OCC[p]) or (kind == "c" and OCC[p])


def normal(ops):
    """Normal-ordered product {...} relative to |Phi>."""
    left = [k for k in range(len(ops)) if not is_q_annihilator(*ops[k])]
    right = [k for k in range(len(ops)) if is_q_annihilator(*ops[k])]
    perm = left + right
    inversions = sum(1 for x in range(len(perm)) for y in range(x + 1, len(perm)) if perm[x] > perm[y])
    return (-1) ** inversions * reduce(np.dot, [op(*ops[k]) for k in perm], ID)


def report(label, err):
    print(f"{label:<58} max dev {err:.1e}  {'OK' if err < TOL else 'FAIL'}")


def main():
    print(f"M = {M} spin orbitals, |Phi> = |{''.join(map(str, OCC))}>, Fock space dimension {2**M}")
    d = lambda x, y: float(x == y)  # noqa: E731

    err = 0.0
    for p, q in product(range(M), repeat=2):
        err = max(err, np.abs(A[p] @ AD[q] + AD[q] @ A[p] - d(p, q) * ID).max(),
                  np.abs(A[p] @ A[q] + A[q] @ A[p]).max(), np.abs(AD[p] @ AD[q] + AD[q] @ AD[p]).max())
    report("1. {a_p,a_q+} = delta_pq, {a_p,a_q} = {a_p+,a_q+} = 0", err)

    err, vac = 0.0, 0.0
    for p, q in product(range(M), repeat=2):
        n2 = normal([("c", p), ("a", q)])
        err = max(err, np.abs(AD[p] @ A[q] - n2 - d(p, q) * OCC[p] * ID).max())
        vac = max(vac, abs(PHI @ n2 @ PHI))
    for p, q, r, s in product(range(M), repeat=4):
        n4 = normal([("c", p), ("c", q), ("a", s), ("a", r)])
        n2 = lambda x, y: normal([("c", x), ("a", y)])  # noqa: E731
        rhs = (n4 + d(p, r) * OCC[p] * n2(q, s) - d(p, s) * OCC[p] * n2(q, r)
               - d(q, r) * OCC[q] * n2(p, s) + d(q, s) * OCC[q] * n2(p, r)
               + (d(p, r) * d(q, s) - d(p, s) * d(q, r)) * OCC[p] * OCC[q] * ID)
        err = max(err, np.abs(AD[p] @ AD[q] @ A[s] @ A[r] - rhs).max())
        vac = max(vac, abs(PHI @ n4 @ PHI))
    report("2. Wick expansion of a_p+ a_q and a_p+ a_q+ a_s a_r", err)
    report("3. <Phi|{normal-ordered string}|Phi> = 0", vac)

    rng = np.random.default_rng(2026)
    h = rng.normal(size=(M, M))
    h = h + h.T
    g = rng.normal(size=(M, M, M, M))  # chemists' (pq|rs) with 8-fold symmetry
    g = g + g.transpose(1, 0, 2, 3)
    g = g + g.transpose(0, 1, 3, 2)
    g = g + g.transpose(2, 3, 0, 1)
    V = g.transpose(0, 2, 1, 3)  # physicists' <pq|rs> = (pr|qs)
    W = V - V.transpose(0, 1, 3, 2)  # <pq||rs>
    H = sum(h[p, q] * AD[p] @ A[q] for p, q in product(range(M), repeat=2))
    H = H + 0.5 * sum(V[p, q, r, s] * AD[p] @ AD[q] @ A[s] @ A[r] for p, q, r, s in product(range(M), repeat=4))
    e_hf = sum(h[i, i] for i in HOLES) + 0.5 * sum(W[i, j, i, j] for i in HOLES for j in HOLES)
    f = h + sum(W[:, i, :, i] for i in HOLES)
    FN = sum(f[p, q] * normal([("c", p), ("a", q)]) for p, q in product(range(M), repeat=2))
    VN = 0.25 * sum(W[p, q, r, s] * normal([("c", p), ("c", q), ("a", s), ("a", r)])
                    for p, q, r, s in product(range(M), repeat=4))
    report("4. H = E_HF + F_N + V_N", np.abs(H - e_hf * ID - FN - VN).max())

    err = abs(PHI @ H @ PHI - e_hf)
    for i, a in product(HOLES, PARTS):
        err = max(err, abs(PHI @ H @ (AD[a] @ A[i] @ PHI) - f[i, a]))
    for i, j, a, b in product(HOLES, HOLES, PARTS, PARTS):
        err = max(err, abs(PHI @ H @ (AD[a] @ AD[b] @ A[j] @ A[i] @ PHI) - W[i, j, a, b]))
    report("5. Slater-Condon: <Phi|H|Phi>, <Phi|H|Phi_i^a>, <Phi|H|Phi_ij^ab>", err)

    err = 0.0
    for i, j, a, b in product(HOLES, HOLES, PARTS, PARTS):
        err = max(err, abs(PHI @ AD[i] @ A[a] @ AD[b] @ A[j] @ PHI - d(i, j) * d(a, b)))
    report("6. <Phi|a_i+ a_a a_b+ a_j|Phi> = delta_ij delta_ab", err)

    nspat = M // 2
    E = lambda p, q: AD[2 * p] @ A[2 * q] + AD[2 * p + 1] @ A[2 * q + 1]  # noqa: E731
    Sz = 0.5 * sum(AD[2 * p] @ A[2 * p] - AD[2 * p + 1] @ A[2 * p + 1] for p in range(nspat))
    Sp = sum(AD[2 * p] @ A[2 * p + 1] for p in range(nspat))
    S2 = Sp.T @ Sp + Sz @ Sz + Sz
    err = 0.0
    for p, q, r, s in product(range(nspat), repeat=4):
        err = max(err, np.abs(E(p, q) @ E(r, s) - E(r, s) @ E(p, q)
                              - d(q, r) * E(p, s) + d(p, s) * E(r, q)).max())
    for p, q in product(range(nspat), repeat=2):
        err = max(err, np.abs(S2 @ E(p, q) - E(p, q) @ S2).max())
    report("7. [E_pq,E_rs] = d_qr E_ps - d_ps E_rq, [S^2,E_pq] = 0", err)

    N = sum(AD[p] @ A[p] for p in range(M))
    report("8. [N, H] = 0", np.abs(N @ H - H @ N).max())


if __name__ == "__main__":
    main()
