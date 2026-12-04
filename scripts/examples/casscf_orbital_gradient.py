#!/usr/bin/env python3
"""Numerical check of the MCSCF orbital gradient  dE/dkappa_pq = 2 (F_pq - F_qp)  (PySCF + numpy).

Evidence for the L5 block of the casscf concept page (orbital rotation exp(-kappa),
generalized Fock matrix, generalized Brillouin condition).
Run without arguments:  python scripts/examples/casscf_orbital_gradient.py
Output -> python/expected/casscf_orbital_gradient.txt

System: LiH, R = 1.6 A, STO-3G (6 spatial orbitals), CAS(2,2) with one core orbital.
  1. CASCI(2,2) on RHF orbitals (orbitals NOT optimized) and CASSCF(2,2) (orbitals optimized).
  2. For each, the CAS wavefunction is written in the full 6-orbital space, the spin-summed
     1- and 2-RDMs D_pq, d_pqrs are built (E = sum h_pq D_pq + 1/2 sum (pq|rs) d_pqrs), and the
     generalized Fock matrix  F_pq = sum_r D_pr h_qr + sum_rst d_prst (qr|st)  is formed.
  3. The energy with rotated orbitals C' = C exp(-kappa) (kappa antisymmetric, CI vector fixed)
     is differentiated by central finite differences and compared with 2 (F_pq - F_qp).
Deterministic: single thread, fixed geometry, no random numbers.
"""
import os

for var in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[var] = "1"

import numpy as np  # noqa: E402
from scipy.linalg import expm  # noqa: E402
from pyscf import ao2mo, fci, gto, lib, mcscf, scf  # noqa: E402
from pyscf.fci import cistring  # noqa: E402

lib.num_threads(1)

NCORE, NCAS, NELECAS = 1, 2, (1, 1)
STEP = 1e-5


def full_space_rdms(ci, norb):
    """Embed a CAS(2,2) CI vector (core orbital 0 doubly occupied) in the full space; return D, d."""
    nalpha = NCORE + NELECAS[0]
    full = np.zeros((cistring.num_strings(norb, nalpha),) * 2)
    act = cistring.make_strings(range(NCAS), NELECAS[0])
    core_bits = (1 << NCORE) - 1
    for ia, sa in enumerate(act):
        for ib, sb in enumerate(act):
            a = cistring.str2addr(norb, nalpha, core_bits | (int(sa) << NCORE))
            b = cistring.str2addr(norb, nalpha, core_bits | (int(sb) << NCORE))
            full[a, b] = ci[ia, ib]
    return fci.direct_spin1.make_rdm12(full, norb, (nalpha, nalpha))


def check(mol, C, ci, label):
    n = C.shape[1]
    h = C.T @ scf.hf.get_hcore(mol) @ C
    g = ao2mo.restore(1, ao2mo.full(mol, C), n)
    D, d = full_space_rdms(ci, n)

    def energy(hh, gg):
        return float(np.einsum("pq,pq", hh, D) + 0.5 * np.einsum("pqrs,pqrs", gg, d))

    F = np.einsum("pr,qr->pq", D, h) + np.einsum("prst,qrst->pq", d, g)
    grad = 2.0 * (F - F.T)

    def rotated(K):
        U = expm(-K)
        return energy(U.T @ h @ U, np.einsum("pqrs,pa,qb,rc,sd->abcd", g, U, U, U, U))

    max_err, max_grad = 0.0, 0.0
    for p in range(n):
        for q in range(p):
            K = np.zeros((n, n))
            K[p, q], K[q, p] = STEP, -STEP
            fd = (rotated(K) - rotated(-K)) / (2 * STEP)
            max_err = max(max_err, abs(fd - grad[p, q]))
            max_grad = max(max_grad, abs(grad[p, q]))
    e_tot = energy(h, g) + mol.energy_nuc()
    print(f"{label:<28} E = {e_tot:.8f} Ha   max|2(F_pq - F_qp)| = {max_grad:.2e}   "
          f"max|finite diff - formula| = {max_err:.1e}")


def main():
    mol = gto.M(atom="Li 0 0 0; H 0 0 1.6", basis="sto-3g", unit="Angstrom", verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-12
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")
    print("LiH R = 1.6 A, STO-3G, CAS(2,2) + 1 core orbital; orbital gradient dE/dkappa_pq (p > q)")
    print(f"{'RHF':<28} E = {mf.e_tot:.8f} Ha")

    cas = mcscf.CASCI(mf, NCAS, sum(NELECAS))
    cas.kernel()
    check(mol, mf.mo_coeff, cas.ci, "CASCI(2,2), RHF orbitals")

    mc = mcscf.CASSCF(mf, NCAS, sum(NELECAS))
    mc.conv_tol = 1e-12
    mc.conv_tol_grad = 1e-7
    mc.kernel()
    if not mc.converged:
        raise RuntimeError("CASSCF did not converge")
    check(mol, mc.mo_coeff, mc.ci, "CASSCF(2,2), optimized")


if __name__ == "__main__":
    main()
