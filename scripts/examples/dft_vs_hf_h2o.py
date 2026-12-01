#!/usr/bin/env python3
"""HF vs DFT (LDA, PBE, B3LYP) for H2O at one fixed geometry and one basis set (PySCF).

Evidence for the density-functional-theory and hartree-fock concept pages.
Run without arguments:  python scripts/examples/dft_vs_hf_h2o.py
Output -> python/expected/dft_vs_hf_h2o.txt

Only differences between methods are meant to be read from this table;
no experimental or literature reference values are involved.
  E_total : total energy of neutral H2O
  dipole  : magnitude of the dipole moment (Debye)
  -e_HOMO : minus the HOMO orbital energy (eV)  (Koopmans-type estimate of the ionization energy)
  IP_dSCF : E(H2O+, doublet, unrestricted) - E(H2O) at the same geometry (eV)
"""
import numpy as np
from pyscf import dft, gto, scf

GEOM = """
O   0.000000  0.000000  0.000000
H   0.757481  0.586504  0.000000
H  -0.757481  0.586504  0.000000
"""
BASIS = "6-31G(d)"
HA_TO_EV = 27.211386245988  # src/lib/units.ts (CODATA 2018)
METHODS = [("HF", None), ("LDA (SVWN)", "lda,vwn"), ("PBE", "pbe"), ("B3LYP", "b3lyp")]


def make(mol, xc, open_shell):
    if xc is None:
        mf = scf.UHF(mol) if open_shell else scf.RHF(mol)
    else:
        mf = dft.UKS(mol) if open_shell else dft.RKS(mol)
        mf.xc = xc
        mf.grids.level = 3
    mf.conv_tol = 1e-10
    mf.kernel()
    if not mf.converged:
        raise RuntimeError(f"SCF did not converge ({xc}, open_shell={open_shell})")
    return mf


def main():
    neutral = gto.M(atom=GEOM, unit="Angstrom", basis=BASIS, charge=0, spin=0, verbose=0)
    cation = gto.M(atom=GEOM, unit="Angstrom", basis=BASIS, charge=1, spin=1, verbose=0)
    print(f"H2O, fixed geometry (O-H 0.958 A, H-O-H 104.5 deg), basis {BASIS}, PySCF")
    print(f"{'method':<11} {'E_total / Ha':>15} {'dipole / D':>11} {'-e_HOMO / eV':>13} {'IP_dSCF / eV':>13}")
    for name, xc in METHODS:
        mf = make(neutral, xc, open_shell=False)
        dip = float(np.linalg.norm(mf.dip_moment(unit="Debye", verbose=0)))
        homo = float(mf.mo_energy[mf.mo_occ > 0].max())
        mfc = make(cation, xc, open_shell=True)
        ip = (mfc.e_tot - mf.e_tot) * HA_TO_EV
        print(f"{name:<11} {mf.e_tot:15.8f} {dip:11.4f} {-homo * HA_TO_EV:13.3f} {ip:13.3f}")


if __name__ == "__main__":
    main()
