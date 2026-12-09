#!/usr/bin/env python3
"""Gas-phase deprotonation energies of a few acids (PySCF), B3LYP/6-31+G(d), closed-shell, charge 0 -> -1.

Delta E_deprot = E(A-) - E(HA), electronic energy at each optimized geometry.
No zero-point or thermal correction, no solvent: this is NOT a pKa and must not be read as one.
Starting geometries are rough hand-written Cartesian guesses; geomeTRIC optimizes them (single thread).

Run without arguments:  python scripts/examples/acid_base_chemistry_deprotonation.py
Output -> python/expected/acid_base_chemistry_deprotonation.txt
"""
import os
import shutil
import sys
import tempfile

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np
from pyscf import dft, gto, lib
from pyscf.geomopt import geometric_solver

lib.num_threads(1)
BASIS = "6-31+G(d)"
BOHR_TO_ANG = 0.529177210903  # src/lib/units.ts
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts


def rks(mol):
    mf = dft.RKS(mol)
    mf.xc = "b3lyp"
    mf.grids.level = 3
    mf.conv_tol = 1e-10
    return mf


def quiet_optimize(mf):
    workdir = tempfile.mkdtemp(prefix="geomopt_")
    cwd = os.getcwd()
    sys.stdout.flush()
    sys.stderr.flush()
    saved = os.dup(1), os.dup(2)
    devnull = os.open(os.devnull, os.O_WRONLY)
    os.dup2(devnull, 1)
    os.dup2(devnull, 2)
    os.chdir(workdir)
    try:
        return geometric_solver.kernel(mf, maxsteps=100)
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        os.dup2(saved[0], 1)
        os.dup2(saved[1], 2)
        os.close(devnull)
        os.chdir(cwd)
        shutil.rmtree(workdir, ignore_errors=True)


def relax(atoms, charge):
    """atoms: list of (symbol, x, y, z) in Angstrom. Single atoms are not optimized."""
    mol = gto.M(atom=atoms, basis=BASIS, charge=charge, verbose=0)
    if len(atoms) == 1:
        return mol, rks(mol).kernel()
    conv, mol_eq = quiet_optimize(rks(mol))
    assert conv
    return mol_eq, rks(mol_eq).kernel()


# (name, start geometry with the acidic H FIRST in the list)
ACIDS = [
    ("CH3CH3  ethane", [("H", -0.36, 1.03, 0.0), ("C", 0.0, 0.0, 0.0), ("C", 1.53, 0.0, 0.0),
                        ("H", -0.36, -0.51, 0.89), ("H", -0.36, -0.51, -0.89),
                        ("H", 1.89, -1.03, 0.0), ("H", 1.89, 0.51, -0.89), ("H", 1.89, 0.51, 0.89)]),
    ("CH3OH   methanol", [("H", 1.75, 0.9, 0.0), ("O", 1.43, 0.0, 0.0), ("C", 0.0, 0.0, 0.0),
                          ("H", -0.36, 1.03, 0.0), ("H", -0.36, -0.51, 0.89), ("H", -0.36, -0.51, -0.89)]),
    ("CH3COOH acetic acid", [("H", 3.05, -1.0, 0.0), ("O", 2.1, -1.15, 0.0), ("C", 1.5, 0.0, 0.0),
                             ("O", 2.1, 1.05, 0.0), ("C", 0.0, 0.0, 0.0),
                             ("H", -0.37, 1.02, 0.0), ("H", -0.37, -0.51, 0.89), ("H", -0.37, -0.51, -0.89)]),
    ("H2O     water", [("H", 0.96, 0.0, 0.0), ("O", 0.0, 0.0, 0.0), ("H", -0.24, 0.93, 0.0)]),
    ("H2S     hydrogen sulfide", [("H", 1.34, 0.0, 0.0), ("S", 0.0, 0.0, 0.0), ("H", -0.06, 1.34, 0.0)]),
    ("HF      hydrogen fluoride", [("H", 0.0, 0.0, 0.0), ("F", 0.0, 0.0, 0.92)]),
    ("HCl     hydrogen chloride", [("H", 0.0, 0.0, 0.0), ("Cl", 0.0, 0.0, 1.27)]),
]


def dist(mol, i, j):
    c = mol.atom_coords() * BOHR_TO_ANG
    return float(np.linalg.norm(c[i] - c[j]))


def main():
    print(f"B3LYP/{BASIS}, PySCF, closed-shell; HA charge 0, A- charge -1; geometries optimized with geomeTRIC")
    print("Delta E_deprot = E(A-) - E(HA), electronic only (no ZPE, no thermal, no solvent)")
    print()
    print(f"{'acid HA':<26}{'E(HA)/Ha':>14}{'E(A-)/Ha':>14}{'dE_deprot/kcal/mol':>20}")
    rows = {}
    for name, atoms in ACIDS:
        mol_a, e_a = relax(atoms, 0)
        mol_b, e_b = relax(atoms[1:], -1)
        d = (e_b - e_a) * HA_TO_KCAL
        rows[name] = (mol_a, mol_b)
        print(f"{name:<26}{e_a:14.6f}{e_b:14.6f}{d:20.1f}")
    print()
    ma, mb = rows["CH3COOH acetic acid"]
    print("acetic acid  C=O  = {:.3f} A, C-OH = {:.3f} A".format(dist(ma, 2, 3), dist(ma, 2, 1)))
    print("acetate      C-O  = {:.3f} A and {:.3f} A".format(dist(mb, 1, 2), dist(mb, 1, 3)))
    ma, mb = rows["CH3OH   methanol"]
    print("methanol     C-O  = {:.3f} A;  methoxide C-O = {:.3f} A".format(dist(ma, 1, 2), dist(mb, 0, 1)))


if __name__ == "__main__":
    main()
