#!/usr/bin/env python3
"""Implicit (continuum) solvation of H2O, NH4+ and Na+ in water with PySCF: IEF-PCM and SMD.

Evidence for the solvation-models page.
Run without arguments:  python scripts/examples/solvation_pcm_h2o.py
Output -> python/expected/solvation_pcm_h2o.txt

B3LYP/6-31G(d), grid level 3, fixed geometries (no re-optimization in solution):
  H2O  : O-H 0.958 A, H-O-H 104.5 deg (same as scripts/examples/dft_vs_hf_h2o.py)
  NH4+ : regular tetrahedron, N-H 1.025 A (chosen, not optimized)
  Na+  : single ion
  dE(PCM) : E(IEF-PCM, eps of water) - E(gas). Electrostatic part only (no cavity/dispersion
            terms); it includes the cost of polarizing the solute.
  dE(SMD) : E(SMD, water) - E(gas). SMD adds a non-electrostatic CDS term (cavity,
            dispersion, solvent structure), printed separately; PySCF's e_tot includes it,
            so the SMD electrostatic part is dE(SMD) - CDS (last line).
PySCF PCM cavity: union of atom-centred spheres, radius = 1.2 x (modified Bondi vdW radius).
The Na+ cavity radii (PCM and SMD) are printed so that they can be compared with the Born model.
Only differences between models / species are meant to be read; no experimental values.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import dft, gto, lib  # noqa: E402
from pyscf.data import radii  # noqa: E402
from pyscf.solvent import pcm  # noqa: E402
from pyscf.solvent.smd import smd_radii, solvent_db  # noqa: E402

lib.num_threads(1)

HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)
BOHR_IN_ANGSTROM = 0.529177210903  # src/lib/units.ts (CODATA 2018)
BASIS = "6-31G(d)"
_d = 1.025 / 3**0.5
SPECIES = [
    ("H2O", "O 0 0 0; H 0.757481 0.586504 0; H -0.757481 0.586504 0", 0),
    ("NH4+", f"N 0 0 0; H {_d} {_d} {_d}; H {-_d} {-_d} {_d}; H {-_d} {_d} {-_d}; H {_d} {-_d} {-_d}", 1),
    ("Na+", "Na 0 0 0", 1),
]


def run(mol, model=None):
    mf = dft.RKS(mol)
    mf.xc = "b3lyp"
    mf.grids.level = 3
    mf.conv_tol = 1e-10
    if model == "pcm":
        mf = mf.PCM()
        mf.with_solvent.method = "IEF-PCM"
    elif model == "smd":
        mf = mf.SMD()
        mf.with_solvent.solvent = "water"
    mf.kernel()
    if not mf.converged:
        raise RuntimeError(f"SCF did not converge ({mol.atom}, {model})")
    return mf


def main():
    eps = pcm.PCM(gto.M(atom="He 0 0 0", basis="sto-3g", verbose=0)).eps
    print(f"B3LYP/{BASIS}, fixed gas-phase geometries, water eps = {eps}, PySCF {__import__('pyscf').__version__}")
    print(f"{'species':<6} {'E_gas / Ha':>14} {'E_PCM / Ha':>14} {'dE(PCM) / kcal/mol':>19} "
          f"{'dE(SMD) / kcal/mol':>19} {'SMD CDS part / kcal/mol':>24}")
    dip = {}
    smd_elec = []
    for name, atom, charge in SPECIES:
        mol = gto.M(atom=atom, unit="Angstrom", basis=BASIS, charge=charge, spin=0, verbose=0)
        g = run(mol)
        p = run(mol, "pcm")
        s = run(mol, "smd")
        cds = s.with_solvent.get_cds()
        print(f"{name:<6} {g.e_tot:14.8f} {p.e_tot:14.8f} {(p.e_tot - g.e_tot) * HA_TO_KCAL:19.2f} "
              f"{(s.e_tot - g.e_tot) * HA_TO_KCAL:19.2f} {cds * HA_TO_KCAL:24.2f}")
        smd_elec.append((name, (s.e_tot - g.e_tot - cds) * HA_TO_KCAL))  # e_tot includes e_cds
        if name == "H2O":
            dip = {k: float(np.linalg.norm(m.dip_moment(unit="Debye", verbose=0))) for k, m in
                   (("gas", g), ("PCM", p), ("SMD", s))}
    print(f"H2O dipole moment / D: gas {dip['gas']:.4f}, IEF-PCM {dip['PCM']:.4f}, SMD {dip['SMD']:.4f}")
    r_na = 1.2 * radii.VDW[11] * BOHR_IN_ANGSTROM
    print(f"PCM cavity radius of Na+ = 1.2 x vdW = {r_na:.4f} A = {r_na / BOHR_IN_ANGSTROM:.4f} bohr")
    r_smd = smd_radii(solvent_db["water"][2])[11] * BOHR_IN_ANGSTROM
    print(f"SMD cavity radius of Na+ (water) = {r_smd:.4f} A")
    print("SMD electrostatic part = dE(SMD) - CDS / kcal/mol: "
          + ", ".join(f"{n} {v:.2f}" for n, v in smd_elec))


if __name__ == "__main__":
    main()
