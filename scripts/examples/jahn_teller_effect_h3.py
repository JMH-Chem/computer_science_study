#!/usr/bin/env python3
"""Jahn-Teller splitting of the degenerate ground state of the H3 model (full CI, PySCF).

H3 is used as the smallest model with a spatially degenerate electronic state at a high-symmetry geometry:
at an equilateral triangle (D3h) the ground doublet is the degenerate pair 1 2E'. H3 is not a stable molecule
(it falls apart to H2 + H); here it only serves as a test case in which the electronic problem is solved exactly
within the basis set (full CI for 3 electrons), so no symmetry breaking of an approximate method can enter.

Method: full CI on ROHF orbitals, basis cc-pVDZ, charge 0, doublet (2S = 1), two lowest roots.
Geometry: model equilateral triangle with side R0 = 0.90 Angstrom (chosen for the demonstration, not optimized),
displaced along the two in-plane e' coordinates (Q_theta, Q_epsilon) or the a1' breathing coordinate.
Q is the norm of the Cartesian displacement vector of all three atoms, in Angstrom.

Run without arguments:  python scripts/examples/jahn_teller_effect_h3.py
Output -> python/expected/jahn_teller_effect_h3.txt
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import time

import numpy as np
from pyscf import fci, gto, lib, scf

lib.num_threads(1)

HARTREE_IN_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)
R0 = 0.90
BASIS = "cc-pVDZ"

# Equilateral triangle in the xy plane, centroid at the origin.
_r = R0 / np.sqrt(3.0)
REF = np.array([[_r * np.cos(a), _r * np.sin(a), 0.0] for a in np.radians([90.0, 210.0, 330.0])])


def in_plane_modes():
    """Orthonormal Cartesian displacement vectors (9-dim) for the a1' breathing and the e' pair.

    The e' pair is obtained by removing in-plane translations (2), the in-plane rotation (1) and the
    breathing mode (1) from the 6 in-plane displacements and orthonormalising the remainder.
    """
    unit = REF / np.linalg.norm(REF, axis=1, keepdims=True)
    tx = np.tile([1.0, 0.0, 0.0], 3)
    ty = np.tile([0.0, 1.0, 0.0], 3)
    rz = np.concatenate([[-p[1], p[0], 0.0] for p in REF])
    breathe = unit.reshape(-1)
    fixed = [v / np.linalg.norm(v) for v in (tx, ty, rz, breathe)]
    # Q_theta: atom 1 (on the y axis) moves along its radius, the other two compensate (isosceles distortion).
    raw_theta = np.zeros(9)
    raw_theta[0:3] = 2.0 * unit[0]
    raw_theta[3:6] = -unit[1]
    raw_theta[6:9] = -unit[2]
    raw_eps = np.zeros(9)
    raw_eps[3:6] = unit[1]
    raw_eps[6:9] = -unit[2]
    basis = list(fixed)
    out = []
    for v in (raw_theta, raw_eps):
        for b in basis:
            v = v - np.dot(v, b) * b
        v = v / np.linalg.norm(v)
        basis.append(v)
        out.append(v)
    return fixed[3], out[0], out[1]


BREATHE, Q_THETA, Q_EPS = in_plane_modes()


def geometry(disp):
    return REF + disp.reshape(3, 3)


def side_lengths(xyz):
    return [np.linalg.norm(xyz[i] - xyz[j]) for i, j in ((0, 1), (1, 2), (2, 0))]


def two_lowest(xyz):
    mol = gto.M(atom=[("H", p) for p in xyz], basis=BASIS, charge=0, spin=1, unit="Angstrom", verbose=0)
    mf = scf.ROHF(mol)
    mf.conv_tol = 1e-12
    mf.kernel()
    cis = fci.FCI(mf)
    cis.nroots = 4
    cis.conv_tol = 1e-12
    e, vecs = cis.kernel()
    # keep doublets only (FCI in the (2,1) determinant space can also return quartet roots)
    doublets = []
    for ei, ci in zip(e, vecs):
        s2, _ = cis.spin_square(ci, mol.nao, (2, 1))
        if abs(s2 - 0.75) < 1e-6:
            doublets.append(ei)
    return sorted(doublets)[:2]


t0 = time.time()
print(f"H3 model, full CI on ROHF orbitals, {BASIS}, charge 0, doublet (2S = 1), PySCF {__import__('pyscf').__version__}")
print(f"reference geometry: equilateral triangle, side R0 = {R0:.2f} A (model value, not optimized; H3 is not a stable molecule)")
print("Q = norm of the Cartesian displacement of all three atoms (A); energies relative to E(Q = 0) of the degenerate pair")

e0 = two_lowest(REF)
print(f"\nQ = 0 (D3h): E1 = {e0[0]:.8f} Ha, E2 = {e0[1]:.8f} Ha, E2 - E1 = {(e0[1] - e0[0]) * HARTREE_IN_KCAL:.6f} kcal/mol")
ref = 0.5 * (e0[0] + e0[1])

print("\n[1] along Q_theta (isosceles; + : apex atom moves outward)")
print("   Q/A   sides/A               E1-E0      E2-E0      split   split/Q   (kcal/mol, kcal/mol/A)")
for q in (-0.10, -0.05, -0.02, 0.02, 0.05, 0.10):
    xyz = geometry(q * Q_THETA)
    e = two_lowest(xyz)
    sides = " ".join(f"{s:.4f}" for s in side_lengths(xyz))
    d1, d2 = [(x - ref) * HARTREE_IN_KCAL for x in e]
    print(f" {q:+.2f}   {sides}  {d1:+9.4f}  {d2:+9.4f}  {d2 - d1:8.4f}  {(d2 - d1) / abs(q):8.2f}")

print("\n[2] fixed |Q| = 0.05 A, direction phi in the (Q_theta, Q_epsilon) plane")
print("  phi/deg   E1-E0      E2-E0   (kcal/mol)")
for phi in (0, 30, 60, 90, 120, 180):
    p = np.radians(phi)
    xyz = geometry(0.05 * (np.cos(p) * Q_THETA + np.sin(p) * Q_EPS))
    e = two_lowest(xyz)
    d1, d2 = [(x - ref) * HARTREE_IN_KCAL for x in e]
    print(f"  {phi:6d}  {d1:+9.4f}  {d2:+9.4f}")

print("\n[3] along the a1' breathing coordinate (symmetry stays D3h)")
print("   Q/A    E1-E0      E2-E0      split  (kcal/mol)")
for q in (-0.05, 0.05):
    e = two_lowest(geometry(q * BREATHE))
    d1, d2 = [(x - ref) * HARTREE_IN_KCAL for x in e]
    print(f" {q:+.2f}  {d1:+9.4f}  {d2:+9.4f}  {d2 - d1:9.6f}")

print(f"\nwall time {time.time() - t0:.0f} s (single thread)")
