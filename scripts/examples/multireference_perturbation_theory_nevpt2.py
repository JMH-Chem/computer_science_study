#!/usr/bin/env python3
"""CASSCF vs NEVPT2 vs FCI (PySCF): H2 dissociation in cc-pVDZ, water symmetric stretch in 6-31G
with two active spaces, and a size-consistency check.

Evidence for the multireference-perturbation-theory concept page.
Run without arguments:  python scripts/examples/multireference_perturbation_theory_nevpt2.py
Output -> python/expected/multireference_perturbation_theory_nevpt2.txt  (a few minutes, single thread)

NEVPT2 = strongly contracted NEVPT2 as implemented in PySCF (mrpt.NEVPT), on top of a converged
CASSCF; all non-active orbitals (including core) are correlated. FCI correlates all electrons too.

1. H2, cc-pVDZ, singlet, R in Angstrom. Same basis, grid points and convergence settings as
   scripts/gen_h2_dissociation.py, so RHF, CASSCF(2,2) and FCI must equal public/data/h2_dissociation.json;
   the script checks this (|diff| < 2e-8 Ha after rounding to 1e-8). RMP2 is added for comparison
   (same numbers as python/expected/moller_plesset_perturbation_theory_h2_mp2.txt).
2. H2O, 6-31G, singlet, C2v. Geometry: O-H length and H-O-H angle from public/data/h2o_normal_modes.json
   (meta.geometry, B3LYP/6-31G(d) minimum); both O-H bonds are scaled by the factor f (angle fixed).
   Active spaces: CAS(4,4) = the two O-H sigma bonding orbitals (a1, b2) and their antibonding
   partners (a1, b2); CAS(8,6) = full valence (O 2s/2p + two H 1s). Orbitals picked by irrep.
3. Size consistency: two H2 molecules (R = 1.5 A each) 100 A apart, CAS(4,4) + NEVPT2, compared with
   2 x [CAS(2,2) + NEVPT2] of one H2.
Determinism: single thread; tight convergence; all SCF/CASSCF/FCI runs are checked for convergence.
"""
import json
import os
from pathlib import Path

for var in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[var] = "1"

import numpy as np  # noqa: E402
from pyscf import fci, gto, lib, mcscf, mp, mrpt, scf  # noqa: E402

lib.num_threads(1)
ROOT = Path(__file__).resolve().parents[2]
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
MEM = 1500  # MB


def rhf(mol):
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    mf.max_cycle = 200
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")
    return mf


def casscf(mf, ncas, nelecas, mo=None, wfnsym=None):
    mc = mcscf.CASSCF(mf, ncas, nelecas)
    mc.conv_tol = 1e-10
    mc.verbose = 0
    if wfnsym is not None:
        mc.fcisolver.wfnsym = wfnsym
    mc.kernel(mo)
    if not mc.converged:
        raise RuntimeError("CASSCF did not converge")
    return mc


def nevpt2(mc):
    return float(mrpt.NEVPT(mc).kernel())


def fci_energy(mf):
    cis = fci.FCI(mf)
    cis.conv_tol = 1e-12
    e, _ = cis.kernel()
    if not np.all(cis.converged):
        raise RuntimeError("FCI did not converge")
    return float(e)


def part_h2():
    data = json.loads((ROOT / "public" / "data" / "h2_dissociation.json").read_text())
    grid = [round(x, 2) for x in data["R"]]
    print("1. H2, cc-pVDZ, singlet ground state (energies in Ha; differences from FCI in kcal/mol)")
    print("   RHF, CASSCF(2,2), FCI checked against public/data/h2_dissociation.json")
    print(f"   {'R/A':>4} {'E_CASSCF':>12} {'E_NEVPT2':>12} {'E_FCI':>12}"
          f" {'RMP2-FCI':>9} {'CAS-FCI':>8} {'NEV-FCI':>8}")
    for R in [0.75, 1.0, 1.5, 2.0, 3.0, 4.0]:
        mol = gto.M(atom=[("H", (0, 0, 0)), ("H", (0, 0, R))], basis="cc-pVDZ", unit="Angstrom",
                    verbose=0, symmetry=False, max_memory=MEM)
        mf = rhf(mol)
        mc = casscf(mf, 2, 2)
        e_cas = float(mc.e_tot)
        e_nev = e_cas + nevpt2(mc)
        e_fci = fci_energy(mf)
        e_mp2 = float(mp.MP2(mf).run().e_tot)
        i = grid.index(R)
        for name, val in (("RHF", mf.e_tot), ("CASSCF(2,2)", e_cas), ("FCI", e_fci)):
            if abs(round(float(val), 8) - data["curves"][name][i]) > 2e-8:
                raise RuntimeError(f"{name} at R = {R} differs from h2_dissociation.json")
        k = HA_TO_KCAL
        print(f"   {R:4.2f} {e_cas:12.8f} {e_nev:12.8f} {e_fci:12.8f} {(e_mp2 - e_fci) * k:9.3f}"
              f" {(e_cas - e_fci) * k:8.3f} {(e_nev - e_fci) * k:8.3f}")
    print("   all RHF / CASSCF(2,2) / FCI values agree with h2_dissociation.json")
    print()


def water(f):
    g = json.loads((ROOT / "public" / "data" / "h2o_normal_modes.json").read_text())["meta"]["geometry"]
    r = g["OH"] * f
    half = np.deg2rad(g["HOH"]) / 2
    atom = [("O", (0.0, 0.0, 0.0)),
            ("H", (0.0, r * np.sin(half), r * np.cos(half))),
            ("H", (0.0, -r * np.sin(half), r * np.cos(half)))]
    return gto.M(atom=atom, basis="6-31G", unit="Angstrom", symmetry="C2v", verbose=0,
                 max_memory=MEM), g


def part_water():
    _, g = water(1.0)
    print(f"2. H2O, 6-31G, singlet 1A1, C2v; r(O-H) = f x {g['OH']} A, angle {g['HOH']} deg fixed")
    print("   (geometry: public/data/h2o_normal_modes.json meta.geometry)")
    print("   CAS(4,4): O-H sigma, sigma* (a1, b2 pairs);  CAS(8,6): full valence")
    print(f"   {'f':>4} {'E_FCI/Ha':>13} | {'CAS(4,4)-FCI':>12} {'NEV(4,4)-FCI':>12} |"
          f" {'CAS(8,6)-FCI':>12} {'NEV(8,6)-FCI':>12} | {'RMP2-FCI':>9}   (kcal/mol)")
    for f in [1.0, 1.5, 2.0, 2.5]:
        mol, _ = water(f)
        mf = rhf(mol)
        e_fci = fci_energy(mf)
        e_mp2 = float(mp.MP2(mf).run().e_tot)
        row = []
        # (4,4): core = 1a1, 2a1, 1b1 doubly occupied (O 1s, O 2s-like, out-of-plane lone pair)
        mc0 = mcscf.CASSCF(mf, 4, 4)
        mo44 = mc0.sort_mo_by_irrep({"A1": 2, "B2": 2}, {"A1": 2, "B1": 1})
        mc = casscf(mf, 4, 4, mo44, wfnsym="A1")
        row += [mc.e_tot - e_fci, mc.e_tot + nevpt2(mc) - e_fci]
        # (8,6): core = 1a1 (O 1s); active 2a1 3a1 4a1, 1b1, 1b2 2b2
        mc0 = mcscf.CASSCF(mf, 6, 8)
        mo86 = mc0.sort_mo_by_irrep({"A1": 3, "B1": 1, "B2": 2}, {"A1": 1})
        mc = casscf(mf, 6, 8, mo86, wfnsym="A1")
        row += [mc.e_tot - e_fci, mc.e_tot + nevpt2(mc) - e_fci]
        k = HA_TO_KCAL
        print(f"   {f:4.1f} {e_fci:13.8f} | {row[0] * k:12.3f} {row[1] * k:12.3f} |"
              f" {row[2] * k:12.3f} {row[3] * k:12.3f} | {(e_mp2 - e_fci) * k:9.3f}")
    print()


def part_size_consistency():
    R, D = 1.5, 100.0
    one = gto.M(atom=[("H", (0, 0, 0)), ("H", (0, 0, R))], basis="cc-pVDZ", unit="Angstrom",
                verbose=0, symmetry=False, max_memory=MEM)
    mc1 = casscf(rhf(one), 2, 2)
    e1_cas = float(mc1.e_tot)
    e1_nev = e1_cas + nevpt2(mc1)
    two = gto.M(atom=[("H", (0, 0, 0)), ("H", (0, 0, R)), ("H", (D, 0, 0)), ("H", (D, 0, R))],
                basis="cc-pVDZ", unit="Angstrom", verbose=0, symmetry=False, max_memory=MEM)
    mc2 = casscf(rhf(two), 4, 4)
    e2_cas = float(mc2.e_tot)
    e2_nev = e2_cas + nevpt2(mc2)
    print(f"3. size consistency: (H2)2 with R(H-H) = {R} A, molecules {D} A apart, cc-pVDZ")
    print(f"   CASSCF(4,4) dimer        {e2_cas:16.10f}   2 x CASSCF(2,2) monomer {2 * e1_cas:16.10f}"
          f"   diff {e2_cas - 2 * e1_cas: .2e}")
    print(f"   NEVPT2 on CAS(4,4) dimer {e2_nev:16.10f}   2 x NEVPT2 monomer      {2 * e1_nev:16.10f}"
          f"   diff {e2_nev - 2 * e1_nev: .2e}")


def main():
    print(f"PySCF {__import__('pyscf').__version__}; NEVPT2 = strongly contracted NEVPT2 (mrpt.NEVPT)")
    print()
    part_h2()
    part_water()
    part_size_consistency()


if __name__ == "__main__":
    main()
