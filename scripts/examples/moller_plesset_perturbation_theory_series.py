#!/usr/bin/env python3
"""Moller-Plesset series to high order for H2O at three O-H bond lengths (PySCF + FCI-space recursion).

Evidence for the moller-plesset-perturbation-theory page.
Run without arguments:  python scripts/examples/moller_plesset_perturbation_theory_series.py
Output -> python/expected/moller_plesset_perturbation_theory_series.txt

Same molecule, geometry and frozen core as scripts/examples/posthf_h2o_hierarchy.py
(H2O, O 1s frozen, H-O-H 104.5 deg) but the smaller 6-31G basis (no d functions), so that
the frozen-core FCI space (12 orbitals, 8 electrons) stays small enough for a high-order series.
Both O-H bonds are scaled by 1.0, 1.5 and 2.0 from 0.958 A (symmetric stretch).

Method (Rayleigh-Schrodinger perturbation theory in the frozen-core FCI space):
  H0 = sum of canonical RHF orbital energies (Moller-Plesset partitioning), diagonal in the
       determinant basis: H0 |D> = (sum of eps over occupied spin orbitals of D) |D>
  V  = H - H0
  intermediate normalisation, psi(0) = HF determinant,
    psi(n) = R0 [ V psi(n-1) - sum_{k=1..n} E(k) psi(n-k) ],  R0 = Q (E(0) - H0)^-1 Q
    E(n+1) = <psi(0)| V |psi(n)>
The FCI energy in the same space is the exact answer the series should converge to.
MP2 from the recursion is checked against pyscf.mp.MP2(frozen=1).
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import ao2mo, fci, gto, lib, mp, scf  # noqa: E402
from pyscf.fci import cistring  # noqa: E402

lib.num_threads(1)

BASIS = "6-31G"
NCORE = 1  # frozen O 1s
R0_OH = 0.958  # Angstrom
THETA = np.deg2rad(104.5)
SCALES = (1.0, 1.5, 2.0)
NMAX = 15  # highest order
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)


def geometry(scale):
    r = R0_OH * scale
    x = r * np.sin(THETA / 2)
    y = r * np.cos(THETA / 2)
    return f"O 0 0 0; H {x:.6f} {y:.6f} 0; H {-x:.6f} {y:.6f} 0"


def series(scale):
    mol = gto.M(atom=geometry(scale), unit="Angstrom", basis=BASIS, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")

    norb = mol.nao - NCORE
    nelec = (mol.nelectron // 2 - NCORE, mol.nelectron // 2 - NCORE)
    c_core = mf.mo_coeff[:, :NCORE]
    c_act = mf.mo_coeff[:, NCORE:]
    eps = mf.mo_energy

    # frozen-core effective Hamiltonian over the active orbitals
    dm_core = 2 * c_core @ c_core.T
    vhf_core = mf.get_veff(mol, dm_core)
    hcore_ao = mf.get_hcore()
    ecore = mol.energy_nuc() + np.einsum("ij,ji", dm_core, hcore_ao + 0.5 * vhf_core)
    h1 = c_act.T @ (hcore_ao + vhf_core) @ c_act
    eri = ao2mo.restore(1, ao2mo.full(mol, c_act), norb)
    h2e = fci.direct_spin1.absorb_h1e(h1, eri, norb, nelec, 0.5)

    def hop(c):
        return fci.direct_spin1.contract_2e(h2e, c, norb, nelec) + ecore * c

    # H0 diagonal: sum of occupied orbital energies (core counted twice)
    occ_a = cistring.gen_occslst(range(norb), nelec[0])
    ea = eps[NCORE:][occ_a].sum(axis=1)
    d0 = ea[:, None] + ea[None, :] + 2 * eps[:NCORE].sum()
    na = len(occ_a)

    psi = [np.zeros((na, na))]
    psi[0][0, 0] = 1.0  # address 0 = lowest orbitals occupied = HF determinant
    e = [d0[0, 0]]  # E(0)
    hpsi0 = hop(psi[0])
    vpsi0 = hpsi0 - d0 * psi[0]
    e.append(vpsi0[0, 0])  # E(1)
    denom = e[0] - d0
    denom[0, 0] = np.inf  # Q projector: no component along psi(0)
    vprev = vpsi0
    for n in range(1, NMAX):
        rhs = vprev.copy()
        for k in range(1, n + 1):
            rhs -= e[k] * psi[n - k]
        rhs[0, 0] = 0.0
        psi.append(rhs / denom)
        vprev = hop(psi[n]) - d0 * psi[n]
        e.append(vprev[0, 0])  # E(n+1)

    e_fci, _ = fci.direct_spin1.kernel(h1, eri, norb, nelec, ecore=ecore, conv_tol=1e-12, max_cycle=300)
    e_mp2_pyscf = mp.MP2(mf, frozen=NCORE).run().e_corr
    homo, lumo = eps[mol.nelectron // 2 - 1], eps[mol.nelectron // 2]
    return mf.e_tot, e, e_fci, e_mp2_pyscf, homo, lumo, na * na


def main():
    print(f"H2O symmetric O-H stretch, {BASIS}, frozen O 1s, RHF reference, PySCF {__import__('pyscf').__version__}")
    print("MPn = E(0) + E(1) + ... + E(n) (partial sums); exact = frozen-core FCI in the same basis")
    results = {}
    for s in SCALES:
        results[s] = series(s)
    for s in SCALES:
        e_hf, e, e_fci, e_mp2_pyscf, homo, lumo, ndet = results[s]
        print()
        print(f"R(O-H) = {s:.1f} x {R0_OH} A = {s * R0_OH:.3f} A, determinants = {ndet}")
        print(f"  E(0) = {e[0]:.8f} Ha (sum of occupied orbital energies)")
        print(f"  E(0) + E(1) = {e[0] + e[1]:.8f} Ha,  E(RHF) = {e_hf:.8f} Ha,  difference = {e[0] + e[1] - e_hf:.1e}")
        print(f"  HOMO = {homo:.6f} Ha, LUMO = {lumo:.6f} Ha, gap = {lumo - homo:.6f} Ha")
        print(f"  E(2) from recursion = {e[2]:.8f} Ha,  pyscf MP2 e_corr = {e_mp2_pyscf:.8f} Ha")
        print(f"  E(FCI) = {e_fci:.8f} Ha,  E_corr(FCI) = {e_fci - e_hf:.8f} Ha")
        print(f"  {'n':>3} {'E(n) / Ha':>14} {'MPn / Ha':>15} {'MPn - FCI / kcal/mol':>22}")
        tot = e[0]
        for n in range(1, NMAX + 1):
            tot += e[n]
            if n >= 2:
                print(f"  {n:3d} {e[n]:14.8f} {tot:15.8f} {(tot - e_fci) * HA_TO_KCAL:22.3f}")


if __name__ == "__main__":
    main()
