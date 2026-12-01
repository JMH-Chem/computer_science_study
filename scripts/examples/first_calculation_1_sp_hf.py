#!/usr/bin/env python3
"""First calculation, step 1: single-point RHF/STO-3G energy of water (PySCF).

Run without arguments:  python scripts/examples/first_calculation_1_sp_hf.py
Output -> python/expected/first_calc_1_sp_hf.txt
The five inputs: geometry (xyz, Angstrom), charge, spin multiplicity, method, basis set.
"""
from pyscf import gto, scf

# (1) geometry: element symbol + x y z in Angstrom (same as public/data/xyz/h2o.xyz)
GEOM = """
O   0.000000  0.000000  0.000000
H   0.757481  0.586504  0.000000
H  -0.757481  0.586504  0.000000
"""

mol = gto.M(
    atom=GEOM,
    unit="Angstrom",  # (1) coordinate unit
    charge=0,         # (2) total charge
    spin=0,           # (3) PySCF takes 2S = (multiplicity - 1); 0 means singlet
    basis="STO-3G",   # (5) basis set
    verbose=0,
)
mf = scf.RHF(mol)     # (4) method: restricted Hartree-Fock
mf.conv_tol = 1e-10
mf.kernel()

HA_TO_EV = 27.211386245988  # src/lib/units.ts
homo = mf.mo_energy[mf.mo_occ > 0].max()
lumo = mf.mo_energy[mf.mo_occ == 0].min()
print("RHF/STO-3G single point, H2O")
print(f"electrons        = {mol.nelectron}  (charge {mol.charge}, multiplicity {mol.spin + 1})")
print(f"basis functions  = {mol.nao}")
print(f"SCF converged    = {mf.converged}")
print(f"E_nuc            = {mf.energy_nuc():.8f} Ha")
print(f"E_total          = {mf.e_tot:.8f} Ha")
print(f"HOMO / LUMO      = {homo:.5f} / {lumo:.5f} Ha  ({homo * HA_TO_EV:.3f} / {lumo * HA_TO_EV:.3f} eV)")
