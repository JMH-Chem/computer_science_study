#!/usr/bin/env python3
"""H2O RHF energy as the basis set grows (PySCF). Evidence for the basis-sets concept page.

Run without arguments:  python scripts/examples/basis_convergence_h2o.py
Fixed geometry = public/data/xyz/h2o.xyz (O-H 0.958 A, H-O-H 104.5 deg), not optimized.
Spherical (pure) d/f functions, PySCF default. Output -> python/expected/basis_convergence_h2o.txt
"""
from pyscf import gto, scf

GEOM = """
O   0.000000  0.000000  0.000000
H   0.757481  0.586504  0.000000
H  -0.757481  0.586504  0.000000
"""
BASES = ["STO-3G", "6-31G", "6-31G(d)", "cc-pVDZ", "cc-pVTZ"]
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)


def run(basis):
    mol = gto.M(atom=GEOM, unit="Angstrom", basis=basis, charge=0, spin=0, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    e = mf.kernel()
    if not mf.converged:
        raise RuntimeError(f"SCF did not converge for {basis}")
    return mol.nao, e


def main():
    rows = [(b, *run(b)) for b in BASES]
    e_ref = rows[-1][2]
    print("H2O RHF, fixed geometry (O-H 0.958 A, H-O-H 104.5 deg), PySCF")
    print(f"{'basis':<10} {'n_basis':>7} {'E_RHF / Ha':>16} {'E - E(cc-pVTZ) / kcal/mol':>27}")
    for b, nao, e in rows:
        print(f"{b:<10} {nao:>7d} {e:16.8f} {(e - e_ref) * HA_TO_KCAL:27.2f}")


if __name__ == "__main__":
    main()
