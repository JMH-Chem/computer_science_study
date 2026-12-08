#!/usr/bin/env python3
"""Bond polarity and molecular shape (PySCF): how ionic or covalent a bond is, and what VSEPR predicts.

Needs PySCF and geomeTRIC.  RHF/def2-TZVP, geometries optimized with geomeTRIC.
[polarity]  diatomics H2, Cl2, HCl, HF, LiH, LiF, NaCl: optimized bond length, dipole moment (Debye) and
            IAO (intrinsic atomic orbital) partial charge of the more electropositive atom.
[shape]     CH4, NH3, H2O, BF3, CO2: optimized X-H (X-F, C=O) distance and bond angle, to compare with VSEPR.

Run without arguments:  python scripts/examples/chemical_bonding_and_lewis_structure.py
Output -> python/expected/chemical_bonding_and_lewis_structure.txt
"""
import os
import shutil
import sys
import tempfile

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np
from pyscf import gto, lib, scf
from pyscf.geomopt import geometric_solver
from pyscf.lo import iao, orth

lib.num_threads(1)
BASIS = "def2-TZVP"
BOHR_TO_ANG = 0.529177210903  # src/lib/units.ts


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


def relax(atom, charge=0, spin=0):
    mol = gto.M(atom=atom, basis=BASIS, charge=charge, spin=spin, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    conv, mol_eq = quiet_optimize(mf)
    assert conv
    mf = scf.RHF(mol_eq)
    mf.conv_tol = 1e-11
    mf.kernel()
    return mol_eq, mf


def iao_charges(mol, mf):
    """Partial atomic charges from intrinsic atomic orbitals (weakly basis-set dependent)."""
    occ = mf.mo_coeff[:, mf.mo_occ > 0]
    a = iao.iao(mol, occ)
    a = orth.vec_lowdin(a, mf.get_ovlp())
    mo = a.T @ mf.get_ovlp() @ occ
    dm = 2.0 * mo @ mo.T
    pmol = iao.reference_mol(mol)
    charges = []
    for i in range(mol.natm):
        p0, p1 = pmol.aoslice_by_atom()[i, 2:]
        charges.append(mol.atom_charge(i) - np.trace(dm[p0:p1, p0:p1]))
    return np.array(charges)


def xyz_block(mol):
    c = mol.atom_coords() * BOHR_TO_ANG
    return "\n".join(f"    {mol.atom_symbol(i):<2} {x:9.4f} {y:9.4f} {z:9.4f}" for i, (x, y, z) in enumerate(c))


def dist(c, i, j):
    return float(np.linalg.norm(c[i] - c[j])) * BOHR_TO_ANG


def angle(c, i, j, k):
    u, v = c[i] - c[j], c[k] - c[j]
    return float(np.degrees(np.arccos(u @ v / np.linalg.norm(u) / np.linalg.norm(v))))


def polarity():
    print(f"[polarity] RHF/{BASIS}, optimized bond length R, dipole moment, IAO charge on the first atom")
    print("  molecule   R / A    dipole / D    q(first atom)")
    for name, a, b in [("H2", "H", "H"), ("Cl2", "Cl", "Cl"), ("HCl", "H", "Cl"), ("HF", "H", "F"),
                       ("LiH", "Li", "H"), ("LiF", "Li", "F"), ("NaCl", "Na", "Cl")]:
        mol, mf = relax(f"{a} 0 0 0; {b} 0 0 1.5")
        c = mol.atom_coords()
        q = iao_charges(mol, mf)
        d = float(np.linalg.norm(mf.dip_moment(verbose=0)))
        print(f"  {name:<6}   {dist(c, 0, 1):5.3f}   {d:8.3f}      {q[0]:+7.3f}   ({a} first)")


def shape():
    print(f"[shape] RHF/{BASIS}, optimized geometries")
    mol, _ = relax("C 0 0 0; H 0.63 0.63 0.63; H -0.63 -0.63 0.63; H -0.63 0.63 -0.63; H 0.63 -0.63 -0.63")
    c = mol.atom_coords()
    print(f"  CH4  C-H = {dist(c, 0, 1):.4f} A   H-C-H = {angle(c, 1, 0, 2):.2f} deg")
    mol, _ = relax("N 0 0 0.1; H 0.94 0 -0.3; H -0.47 0.81 -0.3; H -0.47 -0.81 -0.3")
    c = mol.atom_coords()
    print(f"  NH3  N-H = {dist(c, 0, 1):.4f} A   H-N-H = {angle(c, 1, 0, 2):.2f} deg")
    print(xyz_block(mol))
    mol, _ = relax("O 0 0 0; H 0.76 0.59 0; H -0.76 0.59 0")
    c = mol.atom_coords()
    print(f"  H2O  O-H = {dist(c, 0, 1):.4f} A   H-O-H = {angle(c, 1, 0, 2):.2f} deg")
    mol, _ = relax("B 0 0 0; F 1.3 0 0; F -0.65 1.13 0; F -0.65 -1.13 0")
    c = mol.atom_coords()
    print(f"  BF3  B-F = {dist(c, 0, 1):.4f} A   F-B-F = {angle(c, 1, 0, 2):.2f} deg")
    print(xyz_block(mol))
    mol, _ = relax("C 0 0 0; O 0 0 1.2; O 0 0 -1.2")
    c = mol.atom_coords()
    print(f"  CO2  C-O = {dist(c, 0, 1):.4f} A   O-C-O = {angle(c, 1, 0, 2):.2f} deg")


if __name__ == "__main__":
    polarity()
    print()
    shape()
