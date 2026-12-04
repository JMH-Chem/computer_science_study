#!/usr/bin/env python3
"""One property of H2O along the rungs of Jacob's ladder (PySCF): the vertical ionization
energy by DeltaSCF, together with -e_HOMO and the neutral dipole moment.

Evidence for the xc-functionals page.
Run without arguments:  python scripts/examples/xc_ladder_h2o.py
Output -> python/expected/xc_ladder_h2o.txt

Same fixed geometry, basis (6-31G(d)), grid level (3) and SCF settings as
scripts/examples/dft_vs_hf_h2o.py, so the HF / LDA / PBE / B3LYP rows reproduce that file.
  IP_dSCF : E(H2O+, doublet, unrestricted) - E(H2O) at the same geometry (eV)
  -e_HOMO : minus the HOMO orbital energy of neutral H2O (eV)
  dipole  : |dipole moment| of neutral H2O (Debye)
B2PLYP (double hybrid) is not a named functional in this PySCF/libxc build, so it is built
by hand from its definition: 0.53 HF exchange + 0.47 B88 exchange, 0.73 LYP correlation,
plus 0.27 x second-order (MP2-type) correlation evaluated with the Kohn-Sham orbitals.
Its -e_HOMO is the HOMO energy of the hybrid (SCF) part only.
A grid check repeats PBE and SCAN at grid level 5 (meta-GGAs such as SCAN are grid sensitive).
CCSD(T) in the same basis (all electrons; UHF reference for the cation) is printed as a
wavefunction comparison row, not as an experimental reference.
Only differences between methods are meant to be read; no experimental values are used.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import cc, dft, gto, lib, mp, scf  # noqa: E402
from pyscf.dft import libxc  # noqa: E402

lib.num_threads(1)

GEOM = """
O   0.000000  0.000000  0.000000
H   0.757481  0.586504  0.000000
H  -0.757481  0.586504  0.000000
"""
BASIS = "6-31G(d)"
HA_TO_EV = 27.211386245988  # src/lib/units.ts (CODATA 2018)
B2PLYP_XC = "0.53*HF + 0.47*B88, 0.73*LYP"
B2PLYP_PT2 = 0.27

# (rung label, method label, xc string or None for HF)
METHODS = [
    ("-", "HF", None),
    ("1 LDA", "SVWN", "lda,vwn"),
    ("2 GGA", "BLYP", "blyp"),
    ("2 GGA", "PBE", "pbe"),
    ("3 meta-GGA", "TPSS", "tpss"),
    ("3 meta-GGA", "SCAN", "scan"),
    ("4 hybrid", "B3LYP", "b3lyp"),
    ("4 hybrid", "PBE0", "pbe0"),
    ("4 RSH", "CAM-B3LYP", "cam-b3lyp"),
    ("5 double", "B2PLYP", B2PLYP_XC),
]


def make(mol, xc, open_shell, grid_level=3):
    if xc is None:
        mf = scf.UHF(mol) if open_shell else scf.RHF(mol)
    else:
        mf = dft.UKS(mol) if open_shell else dft.RKS(mol)
        mf.xc = xc
        mf.grids.level = grid_level
    mf.conv_tol = 1e-10
    mf.kernel()
    if not mf.converged:
        raise RuntimeError(f"SCF did not converge ({xc}, open_shell={open_shell})")
    return mf


def pt2(mf, open_shell):
    """Second-order correlation energy with the (KS) orbitals and orbital energies of mf."""
    m = mp.UMP2(mf) if open_shell else mp.MP2(mf)
    m.kernel()
    return m.e_corr


def main():
    neutral = gto.M(atom=GEOM, unit="Angstrom", basis=BASIS, charge=0, spin=0, verbose=0)
    cation = gto.M(atom=GEOM, unit="Angstrom", basis=BASIS, charge=1, spin=1, verbose=0)
    print(f"H2O, fixed geometry (O-H 0.958 A, H-O-H 104.5 deg), basis {BASIS}, grid level 3, PySCF {__import__('pyscf').__version__}")
    print(f"{'rung':<11} {'method':<10} {'E_total / Ha':>14} {'dipole / D':>10} {'-e_HOMO / eV':>12} {'IP_dSCF / eV':>12}")
    ips = []
    for rung, name, xc in METHODS:
        mf = make(neutral, xc, open_shell=False)
        mfc = make(cation, xc, open_shell=True)
        e0, e1 = mf.e_tot, mfc.e_tot
        if name == "B2PLYP":
            e0 += B2PLYP_PT2 * pt2(mf, False)
            e1 += B2PLYP_PT2 * pt2(mfc, True)
        dip = float(np.linalg.norm(mf.dip_moment(unit="Debye", verbose=0)))
        homo = float(mf.mo_energy[mf.mo_occ > 0].max())
        ip = (e1 - e0) * HA_TO_EV
        if xc is not None:
            ips.append(ip)
        print(f"{rung:<11} {name:<10} {e0:14.8f} {dip:10.4f} {-homo * HA_TO_EV:12.3f} {ip:12.3f}")

    # wavefunction comparison row
    mf = make(neutral, None, open_shell=False)
    mfc = make(cation, None, open_shell=True)
    c0 = cc.CCSD(mf)
    c0.conv_tol = 1e-10
    c0.kernel()
    c1 = cc.UCCSD(mfc)
    c1.conv_tol = 1e-10
    c1.kernel()
    if not (c0.converged and c1.converged):
        raise RuntimeError("CCSD did not converge")
    e0 = c0.e_tot + c0.ccsd_t()
    e1 = c1.e_tot + c1.ccsd_t()
    print(f"{'(WFT)':<11} {'CCSD(T)':<10} {e0:14.8f} {'-':>10} {'-':>12} {(e1 - e0) * HA_TO_EV:12.3f}")
    print("integration-grid check (grid level 3 -> 5): change in E_total and IP_dSCF")
    for name, xc in (("PBE", "pbe"), ("SCAN", "scan")):
        d0, d1 = [], []
        for lv in (3, 5):
            a = make(neutral, xc, open_shell=False, grid_level=lv)
            b = make(cation, xc, open_shell=True, grid_level=lv)
            d0.append(a.e_tot)
            d1.append((b.e_tot - a.e_tot) * HA_TO_EV)
        print(f"  {name:<5} dE_total = {(d0[1] - d0[0]) * 1000:+.4f} mHa, dIP = {d1[1] - d1[0]:+.4f} eV")
    print("exact (HF) exchange fraction a_x as defined in this PySCF/libxc build (short range / long range):")
    for rung, name, xc in METHODS[1:]:
        omega, alpha, beta = libxc.rsh_coeff(xc)
        sr, lr = (alpha + beta, alpha) if omega else (alpha, alpha)
        tag = f", omega = {omega:.2f} bohr^-1" if omega else ""
        print(f"  {name:<10} {libxc.xc_type(xc):<5} a_x = {sr:.2f} / {lr:.2f}{tag}")
    print(f"  B2PLYP PT2 correlation fraction = {B2PLYP_PT2:.2f}")
    print(f"spread of IP_dSCF over the {len(ips)} functionals: {min(ips):.3f} to {max(ips):.3f} eV "
          f"(range {max(ips) - min(ips):.3f} eV)")


if __name__ == "__main__":
    main()
