#!/usr/bin/env python3
"""Equilibrium bond length of CO (B3LYP/6-31G(d), PySCF + geomeTRIC) and the rigid-rotor constant B derived from it.

The bond length is a computed value, not an experimental one. B follows from r through the moment of inertia
I = mu r^2 and B = hbar^2 / (2 I), evaluated in atomic units (B in Ha, then converted to cm^-1).

Run without arguments:  python scripts/examples/rigid_rotor_co.py
Output -> python/expected/rigid_rotor_co.txt
"""
import os

# Single-threaded arithmetic so that the optimization (and every printed digit) is reproducible.
for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import shutil
import sys
import tempfile

import numpy as np
from pyscf import dft, gto, lib
from pyscf.data.elements import COMMON_ISOTOPE_MASSES
from pyscf.geomopt import geometric_solver

lib.num_threads(1)

BOHR_IN_ANGSTROM = 0.529177210903  # src/lib/units.ts (CODATA 2018)
HARTREE_IN_WAVENUMBER = 219474.6313632  # src/lib/units.ts (CODATA 2018)
AMU_IN_ME = 1822.888486209  # m_u / m_e (CODATA 2018)


def quiet_optimize(mf):
    """Run geomeTRIC in a scratch directory and silence its own log on stdout/stderr."""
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
        os.close(saved[0])
        os.close(saved[1])
        os.close(devnull)
        os.chdir(cwd)
        shutil.rmtree(workdir, ignore_errors=True)


def main():
    mol0 = gto.M(atom="C 0 0 0; O 0 0 1.13", unit="Angstrom", basis="6-31G(d)", verbose=0)
    mf = dft.RKS(mol0)
    mf.xc = "b3lyp"
    mf.grids.level = 3
    mf.conv_tol = 1e-10
    conv, mol_eq = quiet_optimize(mf)
    xyz = mol_eq.atom_coords()  # bohr
    r_bohr = float(np.linalg.norm(xyz[1] - xyz[0]))
    r_ang = r_bohr * BOHR_IN_ANGSTROM

    m_c, m_o = COMMON_ISOTOPE_MASSES[6], COMMON_ISOTOPE_MASSES[8]  # amu, most abundant isotopes
    mu = m_c * m_o / (m_c + m_o) * AMU_IN_ME  # reduced mass in m_e
    inertia = mu * r_bohr**2  # m_e bohr^2
    b_ha = 1.0 / (2.0 * inertia)  # hbar = 1 in atomic units
    b_cm = b_ha * HARTREE_IN_WAVENUMBER

    print("B3LYP/6-31G(d), 12C16O")
    print(f"optimization converged = {conv}")
    print(f"r_e = {r_ang:.4f} A = {r_bohr:.4f} bohr")
    print(f"masses = {m_c} amu, {m_o} amu (pyscf.data.elements.COMMON_ISOTOPE_MASSES)")
    print(f"mu = {mu / AMU_IN_ME:.6f} amu = {mu:.3f} m_e")
    print(f"I = {inertia:.2f} m_e bohr^2")
    print(f"B = {b_ha:.4e} Ha = {b_cm:.4f} cm^-1")


if __name__ == "__main__":
    main()
