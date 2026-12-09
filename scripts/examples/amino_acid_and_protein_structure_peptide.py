#!/usr/bin/env python3
"""Peptide-bond planarity from a real calculation (PySCF): N-methylacetamide (NMA) vs methylamine.

NMA, CH3-C(=O)-NH-CH3, is the usual one-bond model of a peptide link. B3LYP/6-31G(d), neutral closed-shell singlet,
gas phase, geometries optimized with geomeTRIC from rough hand-made starting structures that are deliberately twisted out of plane at N (single thread).
Reported: C-N bond lengths, the sum of the three bond angles at N (360 deg = planar, about 328 deg = pyramidal),
the dihedral omega = C(alpha)-C-N-C for trans and cis NMA, and the cis-trans electronic energy difference.
Energies are electronic only (no zero-point or thermal correction, no solvent).

Run without arguments:  python scripts/examples/amino_acid_and_protein_structure_peptide.py
Output -> python/expected/amino_acid_and_protein_structure_peptide.txt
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
BASIS = "6-31G(d)"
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
        return geometric_solver.kernel(mf, maxsteps=150)
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        os.dup2(saved[0], 1)
        os.dup2(saved[1], 2)
        os.close(devnull)
        os.chdir(cwd)
        shutil.rmtree(workdir, ignore_errors=True)


def methyl_h(x, y, bond=1.09):
    """Three H positions on carbon x, tetrahedral around the axis pointing away from atom y."""
    x, y = np.array(x), np.array(y)
    a = (x - y) / np.linalg.norm(x - y)
    e1 = np.cross(a, [0.0, 0.0, 1.0])
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(a, e1)
    t = np.radians(70.5)
    return [x + bond * (np.cos(t) * a + np.sin(t) * (np.cos(p) * e1 + np.sin(p) * e2))
            for p in np.radians([0.0, 120.0, 240.0])]


def nma(cis):
    """Planar start: atoms C(carbonyl)=0, O=1, C(alpha)=2, N=3, C(N-methyl)=4, H(N)=5, then methyl H's."""
    c, o = np.array([0.0, 0.0, 0.0]), np.array([0.0, 1.23, 0.0])
    ca, n = np.array([-1.303, -0.783, 0.0]), np.array([1.145, -0.715, 0.0])
    up, down = np.array([0.883, 0.469, 0.0]), np.array([-0.035, -0.999, 0.0])
    cn, hn = (down, up) if cis else (up, down)
    # Out-of-plane kicks break the Cs symmetry of the start, so a planar result is found by the optimizer, not imposed.
    cm, h = n + 1.46 * cn + np.array([0.0, 0.0, 0.35]), n + 1.01 * hn + np.array([0.0, 0.0, -0.25])
    atoms = [("C", c), ("O", o), ("C", ca), ("N", n), ("C", cm), ("H", h)]
    atoms += [("H", p) for p in methyl_h(ca, c)] + [("H", p) for p in methyl_h(cm, n)]
    return atoms


def methylamine():
    c, n = np.array([0.0, 0.0, 0.0]), np.array([1.47, 0.0, 0.0])
    atoms = [("C", c), ("N", n), ("H", n + 1.01 * np.array([0.33, 0.85, 0.35])), ("H", n + 1.01 * np.array([0.33, -0.85, 0.35]))]
    atoms += [("H", p) for p in methyl_h(c, n)]
    return atoms


def relax(atoms):
    mol = gto.M(atom=[(s, tuple(p)) for s, p in atoms], basis=BASIS, verbose=0)
    conv, mol_eq = quiet_optimize(rks(mol))
    assert conv
    return mol_eq, rks(mol_eq).kernel()


def coords(mol):
    return mol.atom_coords() * BOHR_TO_ANG


def angle(c, i, j, k):
    u, v = c[i] - c[j], c[k] - c[j]
    return float(np.degrees(np.arccos(u @ v / np.linalg.norm(u) / np.linalg.norm(v))))


def dihedral(c, i, j, k, l):
    b0, b1, b2 = c[i] - c[j], c[k] - c[j], c[l] - c[k]
    b1 = b1 / np.linalg.norm(b1)
    v, w = b0 - (b0 @ b1) * b1, b2 - (b2 @ b1) * b1
    return float(np.degrees(np.arctan2(np.cross(b1, v) @ w, v @ w)))


def d(c, i, j):
    return float(np.linalg.norm(c[i] - c[j]))


def main():
    print(f"B3LYP/{BASIS}, PySCF, neutral closed-shell singlet, gas phase; geometries optimized with geomeTRIC")
    mt, et = relax(nma(cis=False))
    mc, ec = relax(nma(cis=True))
    ma, ea = relax(methylamine())
    ct, cc, ca = coords(mt), coords(mc), coords(ma)
    print()
    print("N-methylacetamide, trans  (atoms: 0 C(=O), 1 O, 2 C(alpha), 3 N, 4 C(N-methyl), 5 H(N))")
    print(f"  E = {et:.6f} Ha")
    print(f"  C=O = {d(ct, 0, 1):.3f} A   C-N (amide) = {d(ct, 0, 3):.3f} A   N-CH3 = {d(ct, 3, 4):.3f} A")
    s = angle(ct, 0, 3, 4) + angle(ct, 0, 3, 5) + angle(ct, 4, 3, 5)
    print(f"  sum of the three angles at N = {s:.1f} deg")
    print(f"  omega = C(alpha)-C-N-C = {dihedral(ct, 2, 0, 3, 4):.1f} deg")
    print("N-methylacetamide, cis")
    print(f"  E = {ec:.6f} Ha")
    print(f"  omega = C(alpha)-C-N-C = {dihedral(cc, 2, 0, 3, 4):.1f} deg   C-N (amide) = {d(cc, 0, 3):.3f} A")
    print(f"  E(cis) - E(trans) = {(ec - et) * HA_TO_KCAL:.2f} kcal/mol (electronic energy only)")
    print()
    print("methylamine  (atoms: 0 C, 1 N, 2-3 H(N), 4-6 H(C))")
    print(f"  E = {ea:.6f} Ha")
    print(f"  C-N = {d(ca, 0, 1):.3f} A")
    s = angle(ca, 0, 1, 2) + angle(ca, 0, 1, 3) + angle(ca, 2, 1, 3)
    print(f"  sum of the three angles at N = {s:.1f} deg")
    print()
    print(f"C-N(amide, NMA) - C-N(methylamine) = {d(ct, 0, 3) - d(ca, 0, 1):+.3f} A")


if __name__ == "__main__":
    main()
