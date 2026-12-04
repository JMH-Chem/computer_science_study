#!/usr/bin/env python3
"""N2 bond stretching: RHF vs CASSCF(6,6) energies, natural orbital occupation numbers (NOON),
weight of the leading configuration, and NEVPT2 on top of CASSCF (PySCF, cc-pVDZ).

Evidence for the casscf concept page.
Run without arguments:  python scripts/examples/casscf_n2_natocc.py
Output -> python/expected/casscf_n2_natocc.txt

Determinism
  * single thread (OMP/MKL/OpenBLAS threads fixed to 1 before numpy/pyscf are imported)
  * every geometry is computed independently from its own RHF orbitals; the active orbitals are
    picked by D2h irreducible representation (not by orbital-energy order), so the choice does not
    depend on the order of the canonical RHF orbitals at stretched geometries:
      core (doubly occupied, 8 electrons): 1sg 1su 2sg 2su   -> Ag x2, B1u x2
      active (6 electrons in 6 orbitals) : 3sg, 1pu(x,y), 1pg(x,y), 3su
                                            -> Ag, B2u, B3u, B2g, B3g, B1u
  * the CASSCF wavefunction is restricted to the 1Sigma_g+ ground state (wfnsym Ag, singlet)
  * convergence is checked (RHF and CASSCF); the script stops if anything fails

NOON: eigenvalues of the CASSCF one-particle density matrix in the active space
(PySCF returns natural active orbitals with canonicalization, i.e. mc.mo_coeff active block
diagonalizes the active 1-RDM; we diagonalize it explicitly to be safe).
c0^2: squared largest CI coefficient in the determinant basis (all 400 Ms = 0 determinants).
NEVPT2: strongly contracted NEVPT2 (PySCF mrpt.NEVPT) on the converged CASSCF.
"""
import os

for var in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[var] = "1"

import numpy as np  # noqa: E402
from pyscf import gto, lib, mcscf, mrpt, scf  # noqa: E402

lib.num_threads(1)

BASIS = "cc-pVDZ"
DISTANCES = [1.1, 1.5, 2.0, 2.5]  # Angstrom
NCAS, NELECAS = 6, 6
CORE_IRREPS = {"Ag": 2, "B1u": 2}
CAS_IRREPS = {"Ag": 1, "B1u": 1, "B2u": 1, "B3u": 1, "B2g": 1, "B3g": 1}
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts


def run(R):
    mol = gto.M(atom=[("N", (0.0, 0.0, 0.0)), ("N", (0.0, 0.0, R))], basis=BASIS, unit="Angstrom",
                symmetry="D2h", verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    mf.max_cycle = 200
    mf.kernel()
    if not mf.converged:
        raise RuntimeError(f"RHF did not converge at R = {R}")

    mc = mcscf.CASSCF(mf, NCAS, NELECAS)
    mc.conv_tol = 1e-10
    mc.conv_tol_grad = 1e-6
    mc.max_cycle_macro = 200
    mc.fcisolver.wfnsym = "Ag"
    mc.fcisolver.spin = 0
    mo = mc.sort_mo_by_irrep(CAS_IRREPS, CORE_IRREPS)
    mc.kernel(mo)
    if not mc.converged:
        raise RuntimeError(f"CASSCF did not converge at R = {R}")

    dm1 = mc.fcisolver.make_rdm1(mc.ci, NCAS, NELECAS)
    noon = np.sort(np.linalg.eigvalsh(dm1))[::-1]
    c0sq = float(np.max(np.abs(mc.ci)) ** 2)
    ss, mult = mc.fcisolver.spin_square(mc.ci, NCAS, NELECAS)
    e_nevpt2 = float(mrpt.NEVPT(mc).kernel())
    return mf.e_tot, mc.e_tot, noon, c0sq, mult, e_nevpt2


def main():
    print(f"N2, RHF and CASSCF(6,6) / {BASIS}, PySCF (D2h symmetry, ground state 1Sigma_g+)")
    print("active space: 3sg, 1pu x2, 1pg x2, 3su (6 electrons in 6 orbitals)")
    print(f"{'R/A':>4} {'E_RHF/Ha':>14} {'E_CASSCF/Ha':>14} {'CAS-RHF/(kcal/mol)':>19} "
          f"{'c0^2':>6} {'2S+1':>5}")
    rows = []
    for R in DISTANCES:
        e_rhf, e_cas, noon, c0sq, mult, e_pt2 = run(R)
        rows.append((R, e_rhf, e_cas, noon, c0sq, mult, e_pt2))
        print(f"{R:4.1f} {e_rhf:14.8f} {e_cas:14.8f} {(e_cas - e_rhf) * HA_TO_KCAL:19.2f} "
              f"{c0sq:6.3f} {mult:5.2f}")
    print()
    print("natural orbital occupation numbers in the active space (largest first)")
    for R, *_rest in rows:
        noon = _rest[2]
        print(f"{R:4.1f}  " + "  ".join(f"{x:.4f}" for x in noon) + f"   sum = {noon.sum():.4f}")
    print()
    print("dynamic correlation added on top of CASSCF(6,6): strongly contracted NEVPT2")
    print(f"{'R/A':>4} {'E_CASSCF/Ha':>14} {'E_NEVPT2/Ha':>14} {'E_corr(NEVPT2)/Ha':>18}")
    for R, e_rhf, e_cas, noon, c0sq, mult, e_pt2 in rows:
        print(f"{R:4.1f} {e_cas:14.8f} {e_cas + e_pt2:14.8f} {e_pt2:18.6f}")


if __name__ == "__main__":
    main()
