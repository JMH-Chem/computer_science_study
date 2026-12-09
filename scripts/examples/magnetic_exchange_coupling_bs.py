#!/usr/bin/env python3
"""Exchange coupling constant J of two-spin model systems from broken-symmetry (BS) calculations vs full CI.

Convention used throughout (and in the concept page): H = -2 J S_A.S_B.
  For two S = 1/2 centres: E(T) - E(S) = -2 J, so J = (E_S - E_T) / 2.
  J > 0: triplet lower (ferromagnetic), J < 0: singlet lower (antiferromagnetic).
BS estimates (S_A = S_B = 1/2, S_max = 1):
  Noodleman (weak-overlap limit):  J = (E_BS - E_HS) / S_max^2          = E_BS - E_HS
  strong-overlap limit:            J = (E_BS - E_HS) / (S_max(S_max+1)) = (E_BS - E_HS) / 2
  Yamaguchi:                       J = (E_BS - E_HS) / (<S^2>_HS - <S^2>_BS)

Model systems (geometries are model values chosen for the demonstration, not optimized):
  H...H    : stretched H2, R(H-H) given in Angstrom
  H-He-H   : linear, both He-H distances equal to R (Angstrom); a minimal "superexchange" model in which
             the two H 1s spins interact through the closed-shell He atom
Basis cc-pVDZ, charge 0. HS = triplet (2S = 2, unrestricted), BS = Ms = 0 unrestricted determinant with the
alpha magnetic orbital on one H and the beta magnetic orbital on the other. Methods: UHF and UKS with
a_x * HF + (1 - a_x) * PBE exchange + PBE correlation (a_x = 0: PBE, 0.25: PBE0, 0.5). Reference: full CI
singlet and triplet in the same basis (exact within the basis); also state-specific CASSCF(2,2) (two magnetic
orbitals, two electrons) for comparison.

Run without arguments:  python scripts/examples/magnetic_exchange_coupling_bs.py
Output -> python/expected/magnetic_exchange_coupling_bs.txt
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import time

import numpy as np
import pyscf
from pyscf import ao2mo, dft, fci, gto, lib, mcscf, scf

lib.num_threads(1)

HARTREE_IN_CM = 219474.6313632  # src/lib/units.ts
HARTREE_IN_KCAL = 627.5094740631  # src/lib/units.ts
BASIS = "cc-pVDZ"
METHODS = [("UHF", None), ("PBE", 0.0), ("PBE0", 0.25), ("PBE50", 0.5)]


def atoms(system, R):
    if system == "H2":
        return [("H", (0.0, 0.0, 0.0)), ("H", (0.0, 0.0, R))]
    return [("H", (0.0, 0.0, -R)), ("He", (0.0, 0.0, 0.0)), ("H", (0.0, 0.0, R))]


def make_mf(mol, a_x):
    if a_x is None:
        mf = scf.UHF(mol)
    else:
        mf = dft.UKS(mol)
        mf.xc = f"{a_x:.2f}*HF + {1 - a_x:.2f}*PBE, PBE"
        mf.grids.level = 5
    mf.conv_tol = 1e-10
    mf.max_cycle = 200
    return mf


def converge_stable(mf, dm0):
    """SCF, then internal stability analysis; re-optimize from the unstable direction up to 5 times.

    Returns the SCF object, the final internal-stability status and the number of re-optimizations.
    """
    mf.kernel(dm0=dm0)
    n_reopt = 0
    while True:
        mo_new, _, stable, _ = mf.stability(internal=True, external=False, return_status=True)
        if stable or n_reopt == 5:
            return mf, bool(stable), n_reopt
        mf.kernel(dm0=mf.make_rdm1(mo_new, mf.mo_occ))
        n_reopt += 1


def bs_guess(mol_bs, mf_hs):
    """Localize the two magnetic (highest occupied alpha) HS orbitals; alpha on the first H, beta on the last."""
    ca = mf_hs.mo_coeff[0][:, mf_hs.mo_occ[0] > 0]
    core, mag = ca[:, :-2], ca[:, -2:]
    p, q = mag[:, 0], mag[:, 1]
    left, right = (p + q) / np.sqrt(2), (p - q) / np.sqrt(2)
    # which combination sits on the first H atom? compare Mulliken-like weight on atom 0 basis functions
    s = mol_bs.intor("int1e_ovlp")
    first = [i for i, lab in enumerate(mol_bs.ao_labels(fmt=False)) if lab[0] == 0]
    w = lambda c: float(c[first] @ (s @ c)[first])
    if w(right) > w(left):
        left, right = right, left
    da = core @ core.T + np.outer(left, left)
    db = core @ core.T + np.outer(right, right)
    return np.array([da, db])


def spin_densities_on_H(mf):
    """Mulliken spin populations (alpha - beta Mulliken populations) summed on the two terminal H atoms."""
    mol = mf.mol
    s = mol.intor("int1e_ovlp")
    dma, dmb = mf.make_rdm1()
    pop = np.einsum("ij,ji->i", dma - dmb, s)
    labels = mol.ao_labels(fmt=False)
    natm = mol.natm
    out = []
    for a in (0, natm - 1):
        out.append(sum(pop[i] for i, lab in enumerate(labels) if lab[0] == a))
    return out


def fci_gap(mol):
    """Lowest singlet (Ms = 0 sector, checked by <S2>) and lowest triplet (Ms = 1 sector: no singlet there)."""
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-12
    mf.kernel()
    norb, nelec = mf.mo_coeff.shape[1], mol.nelectron
    h1 = mf.mo_coeff.T @ mf.get_hcore() @ mf.mo_coeff
    eri = ao2mo.kernel(mol, mf.mo_coeff)
    res = {}
    for label, ne in (("S", (nelec // 2, nelec // 2)), ("T", (nelec // 2 + 1, nelec // 2 - 1))):
        cis = fci.direct_spin1.FCI(mol)
        cis.conv_tol = 1e-12
        cis.nroots = 3
        es, cs = cis.kernel(h1, eri, norb, ne, ecore=mol.energy_nuc())
        target = 0.0 if label == "S" else 2.0
        for e, c in sorted(zip(es, cs), key=lambda x: x[0]):
            s2, _ = cis.spin_square(c, norb, ne)
            if abs(s2 - target) < 1e-6:
                res[label] = (e, s2)
                break
    return res


def casscf_gap(mol_s, mol_t):
    """State-specific CASSCF(2,2): singlet from RHF orbitals, triplet (Ms = 1) from ROHF orbitals."""
    rhf = scf.RHF(mol_s)
    rhf.conv_tol = 1e-12
    rhf.kernel()
    mc_s = mcscf.CASSCF(rhf, 2, 2)
    mc_s.fix_spin_(ss=0)
    mc_s.conv_tol = 1e-11
    mc_s.kernel()
    rohf = scf.ROHF(mol_t)
    rohf.conv_tol = 1e-12
    rohf.kernel()
    mc_t = mcscf.CASSCF(rohf, 2, (2, 0))
    mc_t.conv_tol = 1e-11
    mc_t.kernel()
    assert mc_s.converged and mc_t.converged
    return mc_s.e_tot, mc_t.e_tot


t0 = time.time()
print(f"Exchange coupling J from broken-symmetry calculations vs full CI, {BASIS}, charge 0, PySCF {pyscf.__version__}")
print("convention: H = -2J S_A.S_B ; J = (E_S - E_T)/2 ; J < 0 antiferromagnetic ; J in cm-1")
print("geometries are model values (not optimized); HS = unrestricted triplet, BS = unrestricted Ms = 0 broken-symmetry")
print("UKS exchange: a_x*HF + (1-a_x)*PBE, correlation PBE (PBE a_x=0, PBE0 a_x=0.25, PBE50 a_x=0.5)")

for system, Rs in (("H2", (1.5, 2.0, 2.5, 3.0)), ("H-He-H", (1.25, 1.5, 1.75))):
    print()
    print(f"[{system}]  R/A = {'H-H distance' if system == 'H2' else 'He-H distance (linear, symmetric)'}")
    for R in Rs:
        print()
        mol_hs = gto.M(atom=atoms(system, R), basis=BASIS, charge=0, spin=2, unit="Angstrom", verbose=0)
        mol_bs = gto.M(atom=atoms(system, R), basis=BASIS, charge=0, spin=0, unit="Angstrom", verbose=0)
        ref = fci_gap(mol_bs)
        (eS, s2S), (eT, s2T) = ref["S"], ref["T"]
        J_fci = (eS - eT) / 2 * HARTREE_IN_CM
        print(f" R = {R:.2f}  FCI: E_S = {eS:.8f}  E_T = {eT:.8f} Ha  <S2> {s2S:.4f}/{s2T:.4f}"
              f"  E_T - E_S = {(eT - eS) * HARTREE_IN_CM:9.1f} cm-1  J_FCI = {J_fci:9.1f} cm-1")
        cS, cT = casscf_gap(mol_bs, mol_hs)
        print(f"          CASSCF(2,2): E_S = {cS:.8f}  E_T = {cT:.8f} Ha  J_CASSCF = {(cS - cT) / 2 * HARTREE_IN_CM:9.1f} cm-1")
        print("   method   E_HS/Ha         E_BS/Ha        <S2>HS  <S2>BS  MullikenSpin(H1,H2)BS  "
              "J_Noodleman  J_strong  J_Yamaguchi  (cm-1)  stable(HS,BS) reopt(HS,BS)")
        for name, a_x in METHODS:
            hs = make_mf(mol_hs, a_x)
            hs, st_hs, nr_hs = converge_stable(hs, None)
            bs = make_mf(mol_bs, a_x)
            bs, st_bs, nr_bs = converge_stable(bs, bs_guess(mol_bs, hs))
            assert hs.converged and bs.converged
            s2hs = hs.spin_square()[0]
            s2bs = bs.spin_square()[0]
            dE = bs.e_tot - hs.e_tot
            jn = dE * HARTREE_IN_CM
            js = dE / 2 * HARTREE_IN_CM
            jy = dE / (s2hs - s2bs) * HARTREE_IN_CM if s2hs - s2bs > 1e-6 else float("nan")
            sp = spin_densities_on_H(bs)
            print(f"   {name:6s} {hs.e_tot:14.8f} {bs.e_tot:14.8f}  {s2hs:6.4f}  {s2bs:6.4f}  "
                  f"{sp[0]:+.3f} {sp[1]:+.3f}   {jn:11.1f} {js:9.1f} {jy:11.1f}          {st_hs!s:5s},{st_bs!s:5s}  {nr_hs},{nr_bs}")

print(f"\n1 Ha = {HARTREE_IN_CM} cm-1 = {HARTREE_IN_KCAL} kcal/mol")
print(f"wall time {time.time() - t0:.0f} s (single thread)")
