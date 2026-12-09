#!/usr/bin/env python3
"""AgH and AuH bond lengths: def2 effective core potential vs all-electron non-relativistic vs all-electron
scalar-relativistic X2C (PySCF).

Evidence for the effective-core-potential page.
Run without arguments:  python scripts/examples/effective_core_potential_mh.py   (about 6 CPU-minutes, 1 thread)
Output (stdout) -> python/expected/effective_core_potential_mh.txt

Settings (all fixed by this script, not taken from experiment):
  * Molecules: diatomic AgH and AuH, charge 0, singlet, closed-shell RHF (no electron correlation).
  * Three Hamiltonian/basis combinations for the metal; hydrogen always def2-SVP:
      ECP : def2-SVP valence basis + the def2 effective core potential that PySCF attaches to it
            (Ag: 28 core electrons, Au: 60 core electrons; printed below from mol.atom_nelec_core).
            The def2 ECPs of these elements are scalar-relativistic (fitted to relativistic atomic data).
      NR  : all electrons, dyall-v2z basis, non-relativistic Schroedinger Hamiltonian.
      X2C : all electrons, the same dyall-v2z basis, spin-free exact two-component Hamiltonian
            (PySCF scf.RHF(mol).x2c(); scalar relativistic, no spin-orbit coupling).
  * Bond length: 3-point parabola on a coarse grid (1.50, 1.70, 1.90 A), then a quadratic fit to 5 points
    spaced 0.01 A around the current estimate, repeated until the estimate moves less than 0.002 A.
  * SCF conv_tol 1e-10; each point starts from the previous density.
The point is the DIFFERENCE between the three treatments, not agreement with experiment (HF only).
Single thread for reproducibility.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np  # noqa: E402
from pyscf import gto, lib, scf  # noqa: E402

lib.num_threads(1)


def build(el, R, mode):
    atom = f"{el} 0 0 0; H 0 0 {R:.6f}"
    if mode == "ECP":
        mol = gto.M(atom=atom, basis="def2-svp", ecp={el: "def2-svp"}, verbose=0)
        mf = scf.RHF(mol)
    else:
        mol = gto.M(atom=atom, basis={el: "dyall-v2z", "H": "def2-svp"}, verbose=0)
        mf = scf.RHF(mol)
        if mode == "X2C":
            mf = mf.x2c()
    mf.conv_tol = 1e-10
    return mol, mf


class Scan:
    def __init__(self, el, mode):
        self.el, self.mode, self.dm, self.n = el, mode, None, 0

    def energy(self, R):
        mol, mf = build(self.el, R, self.mode)
        e = mf.kernel(dm0=self.dm)
        if not mf.converged:
            raise RuntimeError(f"SCF not converged: {self.el} {self.mode} R={R}")
        self.dm, self.n = mf.make_rdm1(), self.n + 1
        return e


def parabola_min(Rs, Es):
    c = np.polyfit(Rs, Es, 2)
    return -c[1] / (2 * c[0])


def bond_length(el, mode):
    s = Scan(el, mode)
    Rs = [1.50, 1.70, 1.90]
    R = parabola_min(Rs, [s.energy(r) for r in Rs])
    for _ in range(6):
        Rs = [R + d for d in (-0.02, -0.01, 0.0, 0.01, 0.02)]
        Es = [s.energy(r) for r in Rs]
        R_new = parabola_min(Rs, Es)
        if abs(R_new - R) < 0.002:
            return R_new, min(Es), s.n
        R = R_new
    raise RuntimeError("bond length search did not settle")


def main():
    print(f"PySCF {__import__('pyscf').__version__}; RHF, charge 0, singlet; H basis def2-SVP")
    print("ECP = def2-SVP + def2 ECP (scalar-relativistic); NR / X2C = all-electron dyall-v2z, "
          "non-relativistic / spin-free X2C")
    print()
    print("[def2 ECP core sizes reported by PySCF]")
    for el in ("Kr", "Rb", "Ag", "I", "Cs", "Au", "Pb"):
        mol = gto.M(atom=f"{el} 0 0 0", basis="def2-svp", ecp={el: "def2-svp"},
                    spin=gto.charge(el) % 2, verbose=0)
        z = gto.charge(el)
        nc = mol.atom_nelec_core(0)
        print(f"  {el:2s} Z = {z:2d}: core electrons in ECP = {nc:2d}, explicit electrons = {z - nc:2d}")
    print()
    print("[size of one calculation]")
    for el in ("Ag", "Au"):
        for mode in ("ECP", "NR"):
            mol, _ = build(el, 1.6, mode)
            label = "ECP" if mode == "ECP" else "NR/X2C"
            print(f"  {el}H {label:6s}: electrons treated = {mol.nelectron:2d}, basis functions = {mol.nao}")
    print()
    print("[bond length r_e / A]")
    results = {}
    for el in ("Ag", "Au"):
        for mode in ("ECP", "NR", "X2C"):
            r, e, n = bond_length(el, mode)
            results[(el, mode)] = r
            print(f"  {el}H {mode:3s}: r_e = {r:.3f}   E(min point) = {e:.6f} Ha   ({n} SCF points)")
    print()
    print("[differences / A]")
    for el in ("Ag", "Au"):
        nr, x2c, ecp = results[(el, "NR")], results[(el, "X2C")], results[(el, "ECP")]
        print(f"  {el}H: X2C - NR = {x2c - nr:+.3f}   ECP - X2C = {ecp - x2c:+.3f}   ECP - NR = {ecp - nr:+.3f}")
    print("Total energies of ECP and all-electron runs are NOT comparable (different numbers of electrons).")


if __name__ == "__main__":
    main()
