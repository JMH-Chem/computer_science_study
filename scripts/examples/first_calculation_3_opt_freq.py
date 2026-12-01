#!/usr/bin/env python3
"""First calculation, step 3: B3LYP/6-31G(d) geometry optimization of water, then harmonic frequencies.

Needs PySCF and geomeTRIC (pip install geometric).
Run without arguments:  python scripts/examples/first_calculation_3_opt_freq.py
Output -> python/expected/first_calc_3_opt_freq.txt
"""
import os
import shutil
import sys
import tempfile

import numpy as np
from pyscf import dft, gto
from pyscf.geomopt import geometric_solver
from pyscf.hessian import thermo

GEOM = """
O   0.000000  0.000000  0.000000
H   0.757481  0.586504  0.000000
H  -0.757481  0.586504  0.000000
"""
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
BOHR_TO_ANG = 0.529177210903  # src/lib/units.ts


def rks(mol):
    mf = dft.RKS(mol)
    mf.xc = "b3lyp"
    mf.grids.level = 3
    mf.conv_tol = 1e-10
    return mf


def geometry_report(mol):
    xyz = mol.atom_coords() * BOHR_TO_ANG  # atom_coords() is in bohr
    r1 = np.linalg.norm(xyz[1] - xyz[0])
    r2 = np.linalg.norm(xyz[2] - xyz[0])
    cosang = np.dot(xyz[1] - xyz[0], xyz[2] - xyz[0]) / (r1 * r2)
    return r1, r2, np.degrees(np.arccos(cosang))


def frequencies(mf):
    hess = mf.Hessian().kernel()
    freq = thermo.harmonic_analysis(mf.mol, hess)["freq_wavenumber"]
    # imaginary modes come back as complex numbers; print them as e.g. "123.4i"
    out = []
    for f in np.atleast_1d(freq):
        f = complex(f)
        out.append(f"{f.real:.1f}" if abs(f.imag) < 1e-6 else f"{f.imag:.1f}i")
    return out


def quiet_optimize(mf):
    """Run geomeTRIC in a scratch directory and silence its own (long) log on stdout/stderr."""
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
        return geometric_solver.kernel(mf, maxsteps=50)
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        os.dup2(saved[0], 1)
        os.dup2(saved[1], 2)
        os.close(devnull)
        os.chdir(cwd)
        shutil.rmtree(workdir, ignore_errors=True)


def main():
    mol0 = gto.M(atom=GEOM, unit="Angstrom", charge=0, spin=0, basis="6-31G(d)", verbose=0)
    mf0 = rks(mol0)
    e0 = mf0.kernel()
    g0 = mf0.nuc_grad_method().kernel()

    conv, mol_eq = quiet_optimize(rks(mol0))

    mf1 = rks(mol_eq)
    e1 = mf1.kernel()
    g1 = mf1.nuc_grad_method().kernel()

    print("B3LYP/6-31G(d), H2O")
    print("[start geometry = step 1 geometry]")
    r1, r2, ang = geometry_report(mol0)
    print(f"  O-H = {r1:.4f} / {r2:.4f} A   H-O-H = {ang:.2f} deg")
    print(f"  E_total = {e0:.8f} Ha   max |gradient| = {np.abs(g0).max():.2e} Ha/bohr")
    print(f"[geometry optimization (geomeTRIC)] converged = {conv}")
    r1, r2, ang = geometry_report(mol_eq)
    print(f"  O-H = {r1:.4f} / {r2:.4f} A   H-O-H = {ang:.2f} deg")
    print(f"  E_total = {e1:.8f} Ha   max |gradient| = {np.abs(g1).max():.2e} Ha/bohr")
    print(f"  E_opt - E_start = {e1 - e0:.8f} Ha = {(e1 - e0) * HA_TO_KCAL:.3f} kcal/mol")
    print("[harmonic frequencies / cm-1]")
    print("  at optimized geometry : " + "  ".join(frequencies(mf1)))
    print("  at start geometry     : " + "  ".join(frequencies(mf0)) + "   (not a stationary point: do not use)")


if __name__ == "__main__":
    main()
