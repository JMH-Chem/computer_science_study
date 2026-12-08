#!/usr/bin/env python3
"""A Lewis structure does not tell the spin: O2 (O=O, all electrons paired in the Lewis picture), PySCF.

B3LYP/def2-TZVP single points at one fixed O-O distance of 1.21 A for
  - spin = 0 (closed-shell singlet, restricted Kohn-Sham)
  - spin = 2 (triplet, two unpaired electrons, unrestricted Kohn-Sham)
The distance is a fixed model value (not optimized separately for each state), so only the sign and rough size of the
difference are meaningful.

Run without arguments:  python scripts/examples/chemical_bonding_and_lewis_structure_o2.py
Output -> python/expected/chemical_bonding_and_lewis_structure_o2.txt
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

from pyscf import dft, gto, lib

lib.num_threads(1)
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts


def energy(spin):
    mol = gto.M(atom="O 0 0 0; O 0 0 1.21", basis="def2-TZVP", spin=spin, verbose=0)
    mf = dft.RKS(mol) if spin == 0 else dft.UKS(mol)
    mf.xc = "b3lyp"
    mf.grids.level = 3
    mf.conv_tol = 1e-10
    e = mf.kernel()
    s2 = 0.0 if spin == 0 else mf.spin_square()[0]
    return e, s2


if __name__ == "__main__":
    print("O2, B3LYP/def2-TZVP, R(O-O) = 1.21 A (fixed)")
    e0, _ = energy(0)
    e2, s2 = energy(2)
    print(f"  closed-shell RKS (2S = 0)  E = {e0:.6f} Ha")
    print(f"  spin = 2 (triplet, 2S = 2)  E = {e2:.6f} Ha   <S^2> = {s2:.4f}")
    print(f"  E(closed-shell RKS) - E(triplet) = {(e0 - e2) * HA_TO_KCAL:.1f} kcal/mol")
