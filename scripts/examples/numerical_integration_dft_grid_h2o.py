#!/usr/bin/env python3
"""How the DFT integration grid level changes the energy and the integrated electron number of H2O (PySCF).

Evidence for the numerical-integration page.
Run without arguments:  python scripts/examples/numerical_integration_dft_grid_h2o.py
Output -> python/expected/numerical_integration_dft_grid_h2o.txt

Same fixed geometry, basis (6-31G(d)) and SCF settings as scripts/examples/dft_vs_hf_h2o.py
(B3LYP at grid level 3 there reproduces the level-3 row here).
For every grid level 0-5 (and 9 as the reference) an RKS/B3LYP SCF is run with that grid:
  points    : total number of grid points (after pruning; PySCF defaults: Treutler-Ahlrichs radial
              grid, Lebedev angular grid, Becke partitioning, NWChem-style pruning)
  rad x ang : radial shells x largest angular (Lebedev) grid, per element, before pruning
  E_total   : converged total energy
  dE        : E_total - E_total(level 9)  (micro-Hartree)
  N_grid    : sum_g w_g rho(r_g) with the converged density on that grid (should be 10)
A second check rotates the whole molecule by a fixed rotation: the exact energy does not change,
but the grid (attached to the atoms with a fixed orientation of the angular grids) does, so the
energy changes by an amount that measures the grid error.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import dft, gto, lib  # noqa: E402
from pyscf.dft import gen_grid  # noqa: E402

lib.num_threads(1)

ATOMS = [
    ("O", (0.000000, 0.000000, 0.000000)),
    ("H", (0.757481, 0.586504, 0.000000)),
    ("H", (-0.757481, 0.586504, 0.000000)),
]
BASIS = "6-31G(d)"
XC = "b3lyp"
LEVELS = [0, 1, 2, 3, 4, 5]
REF_LEVEL = 9


def molecule(rot=None):
    atoms = []
    for el, xyz in ATOMS:
        v = np.array(xyz)
        if rot is not None:
            v = rot @ v
        atoms.append((el, tuple(v)))
    return gto.M(atom=atoms, unit="Angstrom", basis=BASIS, verbose=0)


def rotation():
    """Rotation by 37 deg about z followed by 23 deg about x (arbitrary, fixed)."""
    a, b = np.radians(37.0), np.radians(23.0)
    rz = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    rx = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]])
    return rx @ rz


def run(mol, level):
    mf = dft.RKS(mol)
    mf.xc = XC
    mf.grids.level = level
    mf.conv_tol = 1e-10
    mf.kernel()
    if not mf.converged:
        raise RuntimeError(f"SCF did not converge (level {level})")
    dm = mf.make_rdm1()
    ao = dft.numint.eval_ao(mol, mf.grids.coords)
    rho = dft.numint.eval_rho(mol, ao, dm)
    n_grid = float(np.dot(mf.grids.weights, rho))
    return mf.e_tot, mf.grids.weights.size, n_grid


def main():
    mol = molecule()
    print(f"H2O, fixed geometry (O-H 0.958 A, H-O-H 104.5 deg), RKS/B3LYP/{BASIS}, PySCF, 10 electrons")
    e_ref, n_ref, ne_ref = run(mol, REF_LEVEL)
    print(f"reference: grid level {REF_LEVEL}, {n_ref} points, E_total = {e_ref:.10f} Ha")
    print()
    print(f"{'level':>5} {'O rad x ang':>12} {'H rad x ang':>12} {'points':>7} {'E_total / Ha':>16} {'dE / uHa':>11} {'N_grid - 10':>12}")
    rows = {}
    for lev in LEVELS + [REF_LEVEL]:
        if lev == REF_LEVEL:
            e, npts, ne = e_ref, n_ref, ne_ref
        else:
            e, npts, ne = run(mol, lev)
        rows[lev] = e
        o = f"{gen_grid._default_rad(8, lev)} x {gen_grid._default_ang(8, lev)}"
        h = f"{gen_grid._default_rad(1, lev)} x {gen_grid._default_ang(1, lev)}"
        print(f"{lev:>5} {o:>12} {h:>12} {npts:>7} {e:16.10f} {(e - e_ref) * 1e6:11.3f} {ne - 10:12.3e}")
    print()
    print("rotation test: E(rotated molecule) - E(original), same grid level (micro-Hartree)")
    molr = molecule(rotation())
    for lev in [0, 3, 5]:
        er, _, _ = run(molr, lev)
        print(f"  level {lev}: {(er - rows[lev]) * 1e6:10.3f}")


if __name__ == "__main__":
    main()
