#!/usr/bin/env python3
"""CCSD, CCSD(T) and FCI for H2O at three O-H bond lengths, 6-31G, frozen O 1s (PySCF).

Evidence for the coupled-cluster-theory page.
Run without arguments:  python scripts/examples/coupled_cluster_theory_h2o_stretch.py
Output -> python/expected/coupled_cluster_theory_h2o_stretch.txt

Same molecule, geometry and frozen core as scripts/examples/posthf_h2o_hierarchy.py, but the
smaller 6-31G basis (no d functions) so that three FCI calculations take minutes, and the same
basis as scripts/examples/moller_plesset_perturbation_theory_series.py. Both O-H bonds are scaled by 1.0, 1.5 and 2.0 from 0.958 A
(H-O-H 104.5 deg kept). All methods use the RHF reference. FCI = CASCI over all 12
non-core orbitals with 8 electrons (frozen-core FCI, exact in this basis).
T1 diagnostic = ||t1|| / sqrt(N_corr), N_corr = number of correlated electrons (here 8).
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import cc, gto, lib, mcscf, scf  # noqa: E402

lib.num_threads(1)

BASIS = "6-31G"
NCORE = 1
R0_OH = 0.958
THETA = np.deg2rad(104.5)
SCALES = (1.0, 1.5, 2.0)
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)


def geometry(scale):
    r = R0_OH * scale
    x = r * np.sin(THETA / 2)
    y = r * np.cos(THETA / 2)
    return f"O 0 0 0; H {x:.6f} {y:.6f} 0; H {-x:.6f} {y:.6f} 0"


def run(scale):
    mol = gto.M(atom=geometry(scale), unit="Angstrom", basis=BASIS, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")
    mycc = cc.CCSD(mf, frozen=NCORE)
    mycc.conv_tol = 1e-10
    mycc.conv_tol_normt = 1e-8
    mycc.max_cycle = 200
    mycc.kernel()
    if not mycc.converged:
        raise RuntimeError("CCSD did not converge")
    e_t = mycc.ccsd_t()
    t1diag = float(np.linalg.norm(mycc.t1) / np.sqrt(2 * mycc.nocc))
    cas = mcscf.CASCI(mf, mol.nao - NCORE, mol.nelectron - 2 * NCORE)
    cas.fcisolver.conv_tol = 1e-10
    cas.fcisolver.max_cycle = 300
    e_fci = cas.kernel()[0]
    c0 = float(cas.ci[0, 0])  # coefficient of the HF determinant in the FCI vector
    return {
        "hf": mf.e_tot,
        "ccsd": mycc.e_tot,
        "ccsdt": mycc.e_tot + e_t,
        "t": e_t,
        "fci": e_fci,
        "t1diag": t1diag,
        "maxt1": float(np.abs(mycc.t1).max()),
        "maxt2": float(np.abs(mycc.t2).max()),
        "c0sq": c0**2,
    }


def main():
    print(f"H2O symmetric O-H stretch, {BASIS}, frozen O 1s, RHF reference, PySCF {__import__('pyscf').__version__}")
    res = {s: run(s) for s in SCALES}
    print(f"{'R(O-H)/A':>8} {'E(RHF)/Ha':>14} {'E(CCSD)/Ha':>14} {'E(CCSD(T))/Ha':>14} {'E(FCI)/Ha':>14} {'(T)/Ha':>11}")
    for s in SCALES:
        r = res[s]
        print(f"{s * R0_OH:8.3f} {r['hf']:14.8f} {r['ccsd']:14.8f} {r['ccsdt']:14.8f} {r['fci']:14.8f} {r['t']:11.8f}")
    print()
    print("errors relative to FCI (kcal/mol) and single-reference diagnostics")
    print(f"{'R(O-H)/A':>8} {'RHF':>9} {'CCSD':>9} {'CCSD(T)':>9} {'T1 diag':>8} {'max|t1|':>8} {'max|t2|':>8} {'c0^2(FCI)':>10}")
    for s in SCALES:
        r = res[s]
        f = r["fci"]
        print(f"{s * R0_OH:8.3f} {(r['hf'] - f) * HA_TO_KCAL:9.2f} {(r['ccsd'] - f) * HA_TO_KCAL:9.2f} "
              f"{(r['ccsdt'] - f) * HA_TO_KCAL:9.2f} {r['t1diag']:8.4f} {r['maxt1']:8.4f} {r['maxt2']:8.4f} {r['c0sq']:10.4f}")


if __name__ == "__main__":
    main()
