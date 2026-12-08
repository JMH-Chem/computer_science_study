#!/usr/bin/env python3
"""Bond lengths and angles behind hybridization and resonance (PySCF), RHF/def2-TZVP, geometries optimized with geomeTRIC.

[hybrid]   ethane, ethylene, acetylene: C-C length, C-H length and H-C-C angle (sp3, sp2, sp).
[resonance] formic acid (C=O and C-OH are different) vs formate anion (two C-O bonds equal);
            1,3-butadiene (the C2-C3 'single' bond vs ethane); benzene (starts from alternating C-C chords of about 1.34 and 1.46 A; all six C-C end up equal).
[water-MO] RHF/STO-3G water at the geometry of public/data/xyz/h2o.xyz: share of O 2s and O 2p in the two highest
            occupied orbitals (Loewdin weights), to compare with 'two equivalent sp3 lone pairs'.

Needs PySCF and geomeTRIC.  Run without arguments:  python scripts/examples/resonance_and_hybridization.py
Output -> python/expected/resonance_and_hybridization.txt
"""
import os
import shutil
import sys
import tempfile

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np
import scipy.linalg
from pyscf import gto, lib, scf
from pyscf.geomopt import geometric_solver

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


def relax(atom, charge=0):
    mol = gto.M(atom=atom, basis=BASIS, charge=charge, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-10
    conv, mol_eq = quiet_optimize(mf)
    assert conv
    return mol_eq.atom_coords() * BOHR_TO_ANG, [mol_eq.atom_symbol(i) for i in range(mol_eq.natm)]


def dist(c, i, j):
    return float(np.linalg.norm(c[i] - c[j]))


def angle(c, i, j, k):
    u, v = c[i] - c[j], c[k] - c[j]
    return float(np.degrees(np.arccos(u @ v / np.linalg.norm(u) / np.linalg.norm(v))))


ETHANE = """C 0 0 0.77; C 0 0 -0.77; H 1.0 0 1.16; H -0.5 0.87 1.16; H -0.5 -0.87 1.16;
H 1.0 0 -1.16; H -0.5 0.87 -1.16; H -0.5 -0.87 -1.16"""
ETHYLENE = "C 0 0 0.67; C 0 0 -0.67; H 0.93 0 1.24; H -0.93 0 1.24; H 0.93 0 -1.24; H -0.93 0 -1.24"
ACETYLENE = "C 0 0 0.6; C 0 0 -0.6; H 0 0 1.66; H 0 0 -1.66"
FORMIC = "C 0 0 0; O 1.2 0 0.3; O -0.9 1.0 0; H -0.6 -0.9 0; H -0.5 1.7 0.3"
FORMATE = "C 0 0 0; O 1.1 0.0 0.65; O -1.1 0.0 0.65; H 0 0 -1.1"
BUTADIENE = """C -1.9 0.3 0; C -0.67 -0.2 0; C 0.67 0.2 0; C 1.9 -0.3 0; H -2.8 -0.3 0; H -2.0 1.4 0;
H -0.7 -1.3 0; H 0.7 1.3 0; H 2.0 -1.4 0; H 2.8 0.3 0"""


def hybrid():
    print(f"[hybrid] RHF/{BASIS}")
    c, _ = relax(ETHANE)
    print(f"  ethane     C-C = {dist(c, 0, 1):.4f} A   C-H = {dist(c, 0, 2):.4f} A   H-C-C = {angle(c, 2, 0, 1):.2f} deg")
    c, _ = relax(ETHYLENE)
    print(f"  ethylene   C=C = {dist(c, 0, 1):.4f} A   C-H = {dist(c, 0, 2):.4f} A   H-C-C = {angle(c, 2, 0, 1):.2f} deg")
    c, _ = relax(ACETYLENE)
    print(f"  acetylene  C#C = {dist(c, 0, 1):.4f} A   C-H = {dist(c, 0, 2):.4f} A   H-C-C = {angle(c, 2, 0, 1):.2f} deg")


def resonance():
    print(f"[resonance] RHF/{BASIS}")
    c, _ = relax(FORMIC)
    print(f"  formic acid  C=O = {dist(c, 0, 1):.4f} A   C-OH = {dist(c, 0, 2):.4f} A")
    c, _ = relax(FORMATE, charge=-1)
    print(f"  formate      C-O = {dist(c, 0, 1):.4f} / {dist(c, 0, 2):.4f} A   O-C-O = {angle(c, 1, 0, 2):.2f} deg")
    c, _ = relax(BUTADIENE)
    print(f"  butadiene    C1=C2 = {dist(c, 0, 1):.4f} A   C2-C3 = {dist(c, 1, 2):.4f} A")
    # start from a Kekule-like geometry with alternating C-C chords of about 1.34 and 1.46 A (delta = 2.9 deg)
    r, delta = 1.39, np.radians(2.9)
    atoms = []
    for k in range(6):
        t = np.radians(60 * k) + (-1) ** k * delta
        atoms.append(f"C {r * np.cos(t):.4f} {r * np.sin(t):.4f} 0")
        atoms.append(f"H {(r + 1.08) * np.cos(t):.4f} {(r + 1.08) * np.sin(t):.4f} 0")
    c, _ = relax("; ".join(atoms))
    cc = [dist(c, 2 * k, 2 * ((k + 1) % 6)) for k in range(6)]
    c0 = np.array([[float(x) for x in a.split()[1:]] for a in atoms if a.startswith("C")])
    start = [float(np.linalg.norm(c0[k] - c0[(k + 1) % 6])) for k in range(6)]
    print("  benzene start C-C = " + " ".join(f"{x:.3f}" for x in start) + " A")
    print("  benzene final C-C = " + " ".join(f"{x:.4f}" for x in cc) + " A")


def water_mo():
    print("[water-MO] RHF/STO-3G at public/data/xyz/h2o.xyz, Loewdin weights of O 2s and O 2p")
    here = os.path.dirname(os.path.abspath(__file__))
    mol = gto.M(atom=os.path.join(here, "..", "..", "public", "data", "xyz", "h2o.xyz"), basis="sto-3g", verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-12
    mf.kernel()
    s_half = scipy.linalg.sqrtm(mf.get_ovlp()).real
    c_orth = s_half @ mf.mo_coeff
    labels = mol.ao_labels()
    o2s = [i for i, lab in enumerate(labels) if lab.split()[0] == "0" and "2s" in lab]
    o2p = [i for i, lab in enumerate(labels) if lab.split()[0] == "0" and "2p" in lab]
    print("  orbital   energy / Ha   O 2s    O 2p")
    for idx, name in [(3, "HOMO-1"), (4, "HOMO")]:
        w = c_orth[:, idx] ** 2
        print(f"  {name:<7}   {mf.mo_energy[idx]:9.5f}   {w[o2s].sum():5.3f}   {w[o2p].sum():5.3f}")


if __name__ == "__main__":
    hybrid()
    print()
    resonance()
    print()
    water_mo()
