#!/usr/bin/env python3
"""Statistical thermochemistry of water in the RRHO approximation, B3LYP/6-31G(d) (PySCF + geomeTRIC).

Same level and start geometry as scripts/examples/first_calculation_3_opt_freq.py:
optimize -> analytic Hessian -> harmonic frequencies -> pyscf.hessian.thermo.thermo at 298.15 K, 1 atm.
Prints E_elec, ZPE, thermal corrections, H, S (translational / rotational / vibrational / electronic) and G.

Run without arguments:  python scripts/examples/thermo_h2o.py
Output -> python/expected/thermo_h2o.txt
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
from pyscf.geomopt import geometric_solver
from pyscf.hessian import thermo

lib.num_threads(1)

GEOM = """
O   0.000000  0.000000  0.000000
H   0.757481  0.586504  0.000000
H  -0.757481  0.586504  0.000000
"""
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
T = 298.15  # K
P = 101325.0  # Pa (1 atm)


def rks(mol):
    mf = dft.RKS(mol)
    mf.xc = "b3lyp"
    mf.grids.level = 3
    mf.conv_tol = 1e-10
    return mf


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
    mol0 = gto.M(atom=GEOM, unit="Angstrom", charge=0, spin=0, basis="6-31G(d)", verbose=0)
    conv, mol_eq = quiet_optimize(rks(mol0))
    mf = rks(mol_eq)
    mf.kernel()

    hess = mf.Hessian().kernel()
    ha = thermo.harmonic_analysis(mol_eq, hess)
    freq_cm = ha["freq_wavenumber"]
    res = thermo.thermo(mf, ha["freq_au"], T, P)

    def v(key):
        return float(res[key][0])

    e0 = v("E0")
    zpe = v("ZPE")
    e_thermal = v("E_tot") - e0  # ZPE + thermal (trans + rot + vib) energy
    h_corr = v("H_tot") - e0     # E_thermal + pV (= RT for an ideal gas)
    g_corr = v("G_tot") - e0
    ts_term = T * v("S_tot")

    def kc(x):
        return x * HA_TO_KCAL

    def cal(s):  # Eh/K -> cal/(mol K)
        return s * HA_TO_KCAL * 1000.0

    print(f"B3LYP/6-31G(d), H2O, RRHO thermochemistry at T = {T} K, p = {P:.0f} Pa (1 atm)")
    print(f"optimization converged = {conv}; rotational symmetry number = {int(res['sym_number'][0])}")
    print("harmonic frequencies / cm-1 : " + "  ".join(f"{complex(f).real:.1f}" for f in freq_cm))
    print("[energies]                          Ha            kcal/mol")
    print(f"  E_elec (0 K, nuclei at rest)  {e0:14.8f}")
    print(f"  ZPE                           {zpe:14.8f}   {kc(zpe):9.4f}")
    print(f"  E_elec + ZPE                  {e0 + zpe:14.8f}")
    print(f"  thermal correction to U       {e_thermal:14.8f}   {kc(e_thermal):9.4f}   (ZPE included)")
    print(f"  thermal correction to H       {h_corr:14.8f}   {kc(h_corr):9.4f}   (U + RT)")
    print(f"  H = E_elec + corr(H)          {v('H_tot'):14.8f}")
    print(f"  -T*S                          {-ts_term:14.8f}   {kc(-ts_term):9.4f}")
    print(f"  thermal correction to G       {g_corr:14.8f}   {kc(g_corr):9.4f}")
    print(f"  G = E_elec + corr(G)          {v('G_tot'):14.8f}")
    print("[entropy / cal/(mol K)]")
    for part in ("trans", "rot", "vib", "elec"):
        print(f"  S_{part:<5} = {cal(v('S_' + part)):8.3f}")
    print(f"  S_total = {cal(v('S_tot')):8.3f}")
    print("[parts of the thermal energy / kcal/mol]")
    print(f"  E_trans = {kc(v('E_trans')):.4f}   E_rot = {kc(v('E_rot')):.4f}   "
          f"E_vib = {kc(v('E_vib')):.4f} (of which ZPE {kc(zpe):.4f})")


if __name__ == "__main__":
    main()
