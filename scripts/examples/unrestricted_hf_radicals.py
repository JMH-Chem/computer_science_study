#!/usr/bin/env python3
"""ROHF vs UHF vs UB3LYP for small open-shell molecules (PySCF): total energy and <S^2>.

Evidence for the unrestricted-hartree-fock page.
Run without arguments:  python scripts/examples/unrestricted_hf_radicals.py
Output -> python/expected/unrestricted_hf_radicals.txt

All molecules use FIXED illustrative geometries written below (not optimized, not
experimental structures); only differences between methods at the same geometry are meant
to be read. Basis 6-31G(d), all electrons.
  <S^2> : expectation value of S^2 for the single determinant (hbar^2 = 1); the exact value
          for a pure spin state is S(S+1) = 0.75 (doublet) or 2.00 (triplet).
  UHF / UKS solutions are checked with PySCF's internal stability analysis and re-optimized
  from the unstable direction until stable, so the printed UHF is the lowest stable solution
  reached from the default guess.
  dE(U-RO) = E(UHF) - E(ROHF) in kcal/mol (negative: the unrestricted determinant is lower).
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import math  # noqa: E402

from pyscf import dft, gto, lib, scf  # noqa: E402

lib.num_threads(1)

HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)
BASIS = "6-31G(d)"

# (label, atoms in Angstrom, 2S, description)
SYSTEMS = [
    ("CH3", "C 0 0 0; H 1.080 0 0; H -0.540 {y:.6f} 0; H -0.540 {my:.6f} 0".format(
        y=1.080 * math.sin(math.radians(120)), my=-1.080 * math.sin(math.radians(120))), 1,
     "methyl radical, planar, C-H 1.080 A"),
    ("NH2", "N 0 0 0; H {x:.6f} {y:.6f} 0; H {mx:.6f} {y:.6f} 0".format(
        x=1.020 * math.sin(math.radians(103.3 / 2)), mx=-1.020 * math.sin(math.radians(103.3 / 2)),
        y=1.020 * math.cos(math.radians(103.3 / 2))), 1,
     "amino radical, N-H 1.020 A, H-N-H 103.3 deg"),
    ("O2", "O 0 0 0; O 0 0 1.210", 2, "dioxygen, triplet ground state, O-O 1.210 A"),
    ("CN", "C 0 0 0; N 0 0 1.170", 1, "cyano radical, C-N 1.170 A"),
]


def stable(mf, max_cycle=5):
    """Run, then follow internal instabilities until the solution is stable."""
    mf.kernel()
    for _ in range(max_cycle):
        mo, _, stab, _ = mf.stability(return_status=True)
        if stab:
            return mf, True
        dm = mf.make_rdm1(mo, mf.mo_occ)
        mf.kernel(dm0=dm)
    return mf, False


def main():
    print(f"open-shell molecules, basis {BASIS}, PySCF {__import__('pyscf').__version__}, fixed geometries")
    print(f"{'mol':4} {'2S+1':>4} {'S(S+1)':>6} {'E(ROHF)/Ha':>14} {'E(UHF)/Ha':>14} {'dE(U-RO)':>9} "
          f"{'<S2>ROHF':>8} {'<S2>UHF':>8} {'<S2>UB3LYP':>10}  stable(UHF,UKS)")
    for label, atoms, two_s, desc in SYSTEMS:
        mol = gto.M(atom=atoms, basis=BASIS, spin=two_s, verbose=0)
        ro = scf.ROHF(mol)
        ro.conv_tol = 1e-10
        ro.kernel()
        uhf, ok_u = stable(scf.UHF(mol).set(conv_tol=1e-10))
        uks = dft.UKS(mol).set(xc="b3lyp", conv_tol=1e-10)
        uks.grids.level = 3
        uks, ok_k = stable(uks)
        s = two_s / 2
        ss_ro = ro.spin_square()[0]
        ss_u = uhf.spin_square()[0]
        ss_k = uks.spin_square()[0]
        de = (uhf.e_tot - ro.e_tot) * HA_TO_KCAL
        print(f"{label:4} {two_s + 1:4d} {s * (s + 1):6.2f} {ro.e_tot:14.8f} {uhf.e_tot:14.8f} {de:9.2f} "
              f"{ss_ro:8.4f} {ss_u:8.4f} {ss_k:10.4f}  {ok_u},{ok_k}")
    print("dE(U-RO) in kcal/mol; <S2> of the single determinant (UB3LYP: Kohn-Sham determinant)")
    for label, _, _, desc in SYSTEMS:
        print(f"  {label}: {desc}")


if __name__ == "__main__":
    main()
