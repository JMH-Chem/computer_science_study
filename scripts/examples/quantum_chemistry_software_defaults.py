#!/usr/bin/env python3
"""Same "method/basis" label, different numbers: hidden settings of a B3LYP/6-31G(d) and MP2/6-31G(d) run (PySCF).

Evidence for the quantum-chemistry-software page.
Run without arguments:  python scripts/examples/quantum_chemistry_software_defaults.py
Output -> python/expected/quantum_chemistry_software_defaults.txt

Molecule : H2O, charge 0, singlet, fixed geometry of public/data/xyz/h2o.xyz
           (O-H 0.958 A, H-O-H 104.5 deg; the geometry of the first-calculation page).
Reference: RKS B3LYP/6-31G(d) as in scripts/examples/first_calculation_2_sp_b3lyp.py
           (xc "b3lyp", spherical d functions, grid level 3, conv_tol 1e-10, no density fitting).
Each line changes ONE setting and reports dE = E - E_ref in micro-Hartree (uHa), and the energy
difference Gap = E(linear H2O, same O-H length) - E(bent) in kcal/mol with that setting.
  cart=True     : Cartesian d shells (6 functions per d shell instead of 5)
  xc            : "b3lypg" and "b3lyp5" (the VWN form inside B3LYP; see pyscf/dft/libxc.py aliases)
  grids.level   : DFT integration grid
  conv_tol      : SCF energy convergence threshold (loose 1e-5 vs reference 1e-10)
  density_fit() : RI/density-fitting approximation of the Coulomb and exchange integrals
MP2 part : RHF/6-31G(d) then MP2 with all electrons correlated (PySCF default, frozen=None)
           and with the O 1s orbital frozen (frozen=1).
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import pyscf  # noqa: E402
from pyscf import dft, gto, lib, mp, scf  # noqa: E402
from pyscf.dft import libxc  # noqa: E402

lib.num_threads(1)

ATOMS = [
    ("O", (0.000000, 0.000000, 0.000000)),
    ("H", (0.757481, 0.586504, 0.000000)),
    ("H", (-0.757481, 0.586504, 0.000000)),
]
# Linear H-O-H with the same O-H length (0.958 A), used only for an energy difference
LINEAR = [("O", (0.0, 0.0, 0.0)), ("H", (0.958, 0.0, 0.0)), ("H", (-0.958, 0.0, 0.0))]
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts


def b3lyp(cart=False, xc="b3lyp", level=3, conv_tol=1e-10, dfit=False, atoms=ATOMS):
    mol = gto.M(atom=atoms, unit="Angstrom", basis="6-31G(d)", charge=0, spin=0, cart=cart, verbose=0)
    mf = dft.RKS(mol)
    if dfit:
        mf = mf.density_fit()
    mf.xc = xc
    mf.grids.level = level
    mf.conv_tol = conv_tol
    mf.kernel()
    assert mf.converged
    return mol.nao, mf.e_tot


def main():
    print(f"PySCF {pyscf.__version__}, libxc {libxc.libxc_version()}; H2O at public/data/xyz/h2o.xyz, charge 0, singlet")
    print("[B3LYP/6-31G(d)] reference: xc='b3lyp', spherical d, grids.level=3, conv_tol=1e-10, no density fitting")
    nbf, e_ref = b3lyp()
    gap_ref = (b3lyp(atoms=LINEAR)[1] - e_ref) * HA_TO_KCAL
    print("  dGap = change of Gap = E(linear, O-H 0.958 A) - E(bent input geometry), kcal/mol")
    print(f"  {'setting changed':<34} {'nbf':>4} {'E / Ha':>15} {'dE / uHa':>10} {'Gap':>8} {'dGap':>8}")
    print(f"  {'(reference)':<34} {nbf:>4} {e_ref:>15.8f} {0.0:>10.2f} {gap_ref:>8.4f} {0.0:>8.4f}")
    cases = [
        ("cart=True (6 Cartesian d)", dict(cart=True)),
        ("xc='b3lypg'", dict(xc="b3lypg")),
        ("xc='b3lyp5' (VWN5 form)", dict(xc="b3lyp5")),
        ("grids.level=1", dict(level=1)),
        ("grids.level=5", dict(level=5)),
        ("conv_tol=1e-5", dict(conv_tol=1e-5)),
        ("density_fit() (auxiliary basis)", dict(dfit=True)),
    ]
    for label, kw in cases:
        nbf, e = b3lyp(**kw)
        gap = (b3lyp(atoms=LINEAR, **kw)[1] - e) * HA_TO_KCAL
        print(f"  {label:<34} {nbf:>4} {e:>15.8f} {(e - e_ref) * 1e6:>10.2f} {gap:>8.4f} {gap - gap_ref:>8.4f}")

    print("[MP2/6-31G(d)] RHF reference, conv_tol=1e-10")
    mol = gto.M(atom=ATOMS, unit="Angstrom", basis="6-31G(d)", charge=0, spin=0, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-10
    mf.kernel()
    e_all = mp.MP2(mf).kernel()[0]
    e_fc = mp.MP2(mf, frozen=1).kernel()[0]
    print(f"  E(RHF)                       = {mf.e_tot:.8f} Ha")
    print(f"  E_corr all electrons (default) = {e_all:.8f} Ha")
    print(f"  E_corr frozen O 1s (frozen=1)  = {e_fc:.8f} Ha")
    print(f"  difference                     = {(e_fc - e_all) * 1e3:.3f} mHa")


if __name__ == "__main__":
    main()
