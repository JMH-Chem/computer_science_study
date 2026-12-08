#!/usr/bin/env python3
"""Stereochemistry in coordinates (PySCF + NumPy): enantiomers, diastereomers, signed volume and dihedral.

Needs PySCF and geomeTRIC.
[enantiomers]    bromochlorofluoromethane CHFClBr, B3LYP/def2-TZVP optimized. The mirror image (x -> -x) has the same energy.
                 The sign of the triple product a.(b x c) of the bond vectors to the three highest-priority substituents
                 (Br > Cl > F; H is lowest) tells R (negative) from S (positive).
[diastereomers]  (Z)- and (E)-2-butene, B3LYP/def2-TZVP optimized: energy difference and C-C=C-C dihedral.
The optimized coordinates are printed so that the PyRunner example in the concept page can embed them.

Run without arguments:  python scripts/examples/stereochemistry.py
Output -> python/expected/stereochemistry.txt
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
BASIS = "def2-TZVP"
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


def relax(atom):
    mol = gto.M(atom=atom, basis=BASIS, verbose=0)
    conv, mol_eq = quiet_optimize(rks(mol))
    assert conv
    e = rks(mol_eq).kernel()
    return mol_eq, e


def xyz_block(mol):
    c = mol.atom_coords() * BOHR_TO_ANG
    return "\n".join(f"  {mol.atom_symbol(i):<2} {x:9.4f} {y:9.4f} {z:9.4f}" for i, (x, y, z) in enumerate(c))


def signed_volume(c, center, a, b, d):
    va, vb, vd = c[a] - c[center], c[b] - c[center], c[d] - c[center]
    return float(va @ np.cross(vb, vd))


def dihedral(c, i, j, k, l):
    b0, b1, b2 = c[i] - c[j], c[k] - c[j], c[l] - c[k]
    b1 = b1 / np.linalg.norm(b1)
    v = b0 - (b0 @ b1) * b1
    w = b2 - (b2 @ b1) * b1
    return float(np.degrees(np.arctan2(np.cross(b1, v) @ w, v @ w)))


def main():
    print(f"[enantiomers] B3LYP/{BASIS}, CHFClBr (atoms: C H F Cl Br)")
    mol, e1 = relax("C 0 0 0; H 0.63 0.63 0.63; F 0.8 -0.8 -0.8; Cl -1.0 1.0 -1.0; Br -1.1 -1.1 1.1")
    print(f"  E(optimized)        = {e1:.8f} Ha")
    print(xyz_block(mol))
    c = mol.atom_coords() * BOHR_TO_ANG
    vol = signed_volume(c, 0, 4, 3, 2)  # Br, Cl, F
    print(f"  signed volume Br, Cl, F = {vol:+.4f} A^3  ->  {'R' if vol < 0 else 'S'}")
    mirror = "; ".join(f"{mol.atom_symbol(i)} {-x:.8f} {y:.8f} {z:.8f}" for i, (x, y, z) in enumerate(c))
    mol_m = gto.M(atom=mirror, basis=BASIS, verbose=0)
    e2 = rks(mol_m).kernel()
    cm = mol_m.atom_coords() * BOHR_TO_ANG
    vol_m = signed_volume(cm, 0, 4, 3, 2)
    print(f"  mirror image: E     = {e2:.8f} Ha   E(mirror) - E = {abs(e2 - e1):.1e} Ha")
    print(f"  signed volume Br, Cl, F = {vol_m:+.4f} A^3  ->  {'R' if vol_m < 0 else 'S'}")
    print()

    print(f"[diastereomers] B3LYP/{BASIS}, 2-butene (atoms: C1 C2 C3 C4 H2 H3, then methyl H)")
    zbut = ("C -1.4 1.2 0; C -0.67 0 0; C 0.67 0 0; C 1.4 1.2 0; H -1.2 -0.9 0; H 1.2 -0.9 0;"
            "H -1.9 1.2 0.9; H -1.9 1.2 -0.9; H -1.4 2.2 0; H 1.9 1.2 0.9; H 1.9 1.2 -0.9; H 1.4 2.2 0")
    ebut = ("C -1.4 1.2 0; C -0.67 0 0; C 0.67 0 0; C 1.4 -1.2 0; H -1.2 -0.9 0; H 1.2 0.9 0;"
            "H -1.9 1.2 0.9; H -1.9 1.2 -0.9; H -1.4 2.2 0; H 1.9 -1.2 0.9; H 1.9 -1.2 -0.9; H 1.4 -2.2 0")
    mz, ez = relax(zbut)
    me, ee = relax(ebut)
    cz, ce = mz.atom_coords() * BOHR_TO_ANG, me.atom_coords() * BOHR_TO_ANG
    print(f"  (Z)-2-butene  E = {ez:.8f} Ha   C1-C2=C3-C4 dihedral = {dihedral(cz, 0, 1, 2, 3):8.2f} deg")
    print(xyz_block(mz))
    print(f"  (E)-2-butene  E = {ee:.8f} Ha   C1-C2=C3-C4 dihedral = {dihedral(ce, 0, 1, 2, 3):8.2f} deg")
    print(xyz_block(me))
    print(f"  E(Z) - E(E) = {(ez - ee) * HA_TO_KCAL:.2f} kcal/mol (electronic energy, no zero-point or thermal correction)")


if __name__ == "__main__":
    main()
