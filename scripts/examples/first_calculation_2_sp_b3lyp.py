#!/usr/bin/env python3
"""First calculation, step 2: the same water geometry with B3LYP/6-31G(d) (PySCF).

Run without arguments:  python scripts/examples/first_calculation_2_sp_b3lyp.py
Output -> python/expected/first_calc_2_sp_b3lyp.txt
Only the method and the basis set differ from step 1.
"""
from pyscf import dft, gto

GEOM = """
O   0.000000  0.000000  0.000000
H   0.757481  0.586504  0.000000
H  -0.757481  0.586504  0.000000
"""

mol = gto.M(atom=GEOM, unit="Angstrom", charge=0, spin=0, basis="6-31G(d)", verbose=0)
mf = dft.RKS(mol)
mf.xc = "b3lyp"
mf.grids.level = 3
mf.conv_tol = 1e-10
mf.kernel()

HA_TO_EV = 27.211386245988  # src/lib/units.ts
homo = mf.mo_energy[mf.mo_occ > 0].max()
lumo = mf.mo_energy[mf.mo_occ == 0].min()
print("B3LYP/6-31G(d) single point, H2O (same geometry as step 1)")
print(f"electrons        = {mol.nelectron}  (charge {mol.charge}, multiplicity {mol.spin + 1})")
print(f"basis functions  = {mol.nao}")
print(f"SCF converged    = {mf.converged}")
print(f"E_total          = {mf.e_tot:.8f} Ha")
print(f"HOMO / LUMO      = {homo:.5f} / {lumo:.5f} Ha  ({homo * HA_TO_EV:.3f} / {lumo * HA_TO_EV:.3f} eV)")
