#!/usr/bin/env python3
"""CISD for N non-interacting H2 molecules (cc-pVDZ): how truncated CI loses correlation as N grows.

Evidence for the configuration-interaction page (and the coupled-cluster-theory page, CCSD column).
Run without arguments:  python scripts/examples/configuration_interaction_size_extensivity.py
Output -> python/expected/configuration_interaction_size_extensivity.txt

Each H2 has R = 0.75 A (the FCI minimum on the grid of public/data/h2_dissociation.json,
same cc-pVDZ basis). Neighbouring molecules are 100 A apart on a line, so they do not interact.
For one H2 (2 electrons) CISD = FCI, hence the exact correlation energy of N molecules is
N x E_corr(CISD, N = 1). Davidson correction: dE_Q = (1 - c0^2) E_corr(CISD), with c0 the
coefficient of the HF determinant in the normalised CISD vector.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import cc, ci, gto, lib, scf  # noqa: E402

lib.num_threads(1)

BASIS = "cc-pVDZ"
R_HH = 0.75  # Angstrom
GAP = 100.0  # Angstrom between molecules
NS = (1, 2, 3, 4, 6, 8, 10)
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)


def run(n):
    atoms = []
    for k in range(n):
        x = k * GAP
        atoms.append(f"H {x:.4f} 0 0")
        atoms.append(f"H {x:.4f} 0 {R_HH}")
    mol = gto.M(atom="; ".join(atoms), unit="Angstrom", basis=BASIS, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-12
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")
    myci = ci.CISD(mf)
    myci.conv_tol = 1e-12
    myci.kernel()
    if not myci.converged:
        raise RuntimeError("CISD did not converge")
    c0 = float(myci.ci[0] / np.linalg.norm(myci.ci))
    mycc = cc.CCSD(mf)
    mycc.conv_tol = 1e-12
    mycc.conv_tol_normt = 1e-9
    mycc.kernel()
    if not mycc.converged:
        raise RuntimeError("CCSD did not converge")
    return mf.e_tot, myci.e_corr, c0, mycc.e_corr


def main():
    print(f"N non-interacting H2 (R = {R_HH} A, {GAP:.0f} A apart), {BASIS}, all electrons, PySCF {__import__('pyscf').__version__}")
    rows = [(n, *run(n)) for n in NS]
    e1 = rows[0][2]  # CISD = FCI for one H2
    print(f"one H2: E(RHF) = {rows[0][1]:.8f} Ha, E_corr(CISD = FCI) = {e1:.8f} Ha")
    print(f"{'N':>3} {'N x E_corr(exact)':>18} {'E_corr(CISD)':>13} {'CISD/exact %':>13} "
          f"{'CISD error kcal/mol':>20} {'c0^2':>7} {'E_corr(CISD+Q)':>15} {'E_corr(CCSD)':>13} {'CCSD - exact':>13}")
    for n, ehf, ecisd, c0, eccsd in rows:
        exact = n * e1
        q = (1 - c0**2) * ecisd
        print(f"{n:3d} {exact:18.8f} {ecisd:13.8f} {100 * ecisd / exact:13.2f} "
              f"{(ecisd - exact) * HA_TO_KCAL:20.3f} {c0**2:7.4f} {ecisd + q:15.8f} {eccsd:13.8f} "
              f"{round(eccsd - exact, 9) + 0.0:13.1e}")


if __name__ == "__main__":
    main()
