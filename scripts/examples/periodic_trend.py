#!/usr/bin/env python3
"""Periodic trends from atomic calculations (PySCF), all-electron aug-cc-pVTZ, atoms H-Ar.

[IE/EA]   Delta-SCF ionization energies and electron affinities: E(cation) - E(atom) and E(atom) - E(anion).
          UHF, and UCCSD(T) (frozen core: 1s for Li-Ne, 1s2s2p for Na-Ar, none for H, He) on the UHF reference. Ground-state spin from Hund's rule (aufbau filling).
          An electron affinity < 0 means that the anion is not bound in this calculation.
          chi_M = (IE + EA) / 2 is a Mulliken-type electronegativity (only where EA > 0).
[orbital] UHF valence orbital (highest occupied spin orbital, alpha or beta): orbital energy e, Z_eff = n sqrt(-2 e), and the
          root-mean-square radius sqrt(<r^2>) of that orbital (a measure of orbital size, not a fitted atomic radius).
[ions]    Ne-like series F-, Ne, Na+, Mg2+, Al3+ and Na/Na+, Cl/Cl-: same quantities for the highest occupied orbital.

Run without arguments:  python scripts/examples/periodic_trend.py
Output -> python/expected/periodic_trend.txt
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np
from pyscf import cc, gto, lib, scf

lib.num_threads(1)
BASIS = "aug-cc-pVTZ"
HA_TO_EV = 27.211386245988  # src/lib/units.ts
SYMBOLS = ["H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne", "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar"]
SHELLS = [(1, 0, 2), (2, 0, 2), (2, 1, 6), (3, 0, 2), (3, 1, 6), (4, 0, 2)]  # (n, l, capacity): aufbau order up to 4s


def unpaired(nel):
    """Unpaired electrons by aufbau + Hund (Z <= 18): fill (n, l) subshells, spread spins over 2l+1 orbitals."""
    left, u = nel, 0
    for _n, l, cap in SHELLS:
        k = min(left, cap)
        if k:
            u = k if k <= 2 * l + 1 else cap - k
        left -= k
        if left == 0:
            break
    return u


def valence_n(nel):
    left = nel
    for n, _l, cap in SHELLS:
        left -= min(left, cap)
        if left == 0:
            return n
    return 3


def run_uhf(sym, charge):
    z = SYMBOLS.index(sym) + 1
    nel = z - charge
    mol = gto.M(atom=f"{sym} 0 0 0", basis=BASIS, charge=charge, spin=unpaired(nel), verbose=0)
    mf = scf.UHF(mol)
    mf.conv_tol = 1e-11
    mf.level_shift = 0.2
    mf.max_cycle = 300
    mf.kernel()
    if not mf.converged:
        mf = scf.newton(mf)
        mf.kernel()
    return mol, mf, nel


def ccsdt_energy(mol, mf, nel, z):
    """UCCSD(T) with the same number of frozen core orbitals for atom, cation and anion (set by Z, not by N)."""
    ncore = 0 if z <= 2 else (1 if z <= 10 else 5)
    na, nb = (nel + mol.spin) // 2, (nel - mol.spin) // 2
    if nb <= ncore and na <= ncore or nel <= 1:
        return mf.e_tot  # nothing left to correlate (e.g. Li+ with a frozen 1s core)
    mycc = cc.UCCSD(mf)
    mycc.frozen = ncore
    mycc.conv_tol = 1e-9
    mycc.kernel()
    return mf.e_tot + mycc.e_corr + (mycc.ccsd_t() if nel > 2 else 0.0)


def energies(sym, charge):
    z = SYMBOLS.index(sym) + 1
    if z - charge == 0:
        return 0.0, 0.0
    mol, mf, nel = run_uhf(sym, charge)
    et = ccsdt_energy(mol, mf, nel, z)
    return mf.e_tot, et


def valence_orbital(sym, charge):
    """Highest occupied spin orbital (alpha or beta, whichever has the higher energy): the one Koopmans removes."""
    mol, mf, nel = run_uhf(sym, charge)
    nb = (nel - mol.spin) // 2
    na = nel - nb
    best = max(((mf.mo_energy[0][na - 1], 0, na - 1), (mf.mo_energy[1][nb - 1], 1, nb - 1)) if nb > 0
               else ((mf.mo_energy[0][na - 1], 0, na - 1),))
    e, spin, idx = best
    c = mf.mo_coeff[spin][:, idx]
    r2 = mol.intor("int1e_r2")
    rms = float(np.sqrt(c @ r2 @ c))
    n = valence_n(nel)
    return n, float(e), n * np.sqrt(-2.0 * e), rms * 0.529177210903


def ie_ea():
    print(f"[IE/EA] atoms H-Ar, aug-cc-pVTZ, energies in eV (1 Ha = {HA_TO_EV} eV)")
    print("  Z  atom  IE(UHF)  IE(CCSD(T))  EA(UHF)  EA(CCSD(T))  (IE+EA)/2 [CCSD(T), EA > 0 only]")
    for z, sym in enumerate(SYMBOLS, start=1):
        e0 = energies(sym, 0)
        ec = energies(sym, +1)
        ea = energies(sym, -1)
        ie_h = (ec[0] - e0[0]) * HA_TO_EV
        ie_c = (ec[1] - e0[1]) * HA_TO_EV
        ea_h = (e0[0] - ea[0]) * HA_TO_EV
        ea_c = (e0[1] - ea[1]) * HA_TO_EV
        chi = f"{(ie_c + ea_c) / 2:8.3f}" if ea_c > 0 else "     ---"
        note = ""
        print(f"  {z:2d}  {sym:<3} {ie_h:8.3f}  {ie_c:9.3f}  {ea_h:9.3f}  {ea_c:9.3f}     {chi}{note}")


def orbital():
    print(f"[orbital] UHF/{BASIS}: highest occupied spin orbital of the neutral atom")
    print("  Z  atom  n   e / Ha    Z_eff    sqrt(<r^2>) / A")
    for z, sym in enumerate(SYMBOLS, start=1):
        n, e, zeff, rms = valence_orbital(sym, 0)
        print(f"  {z:2d}  {sym:<3} {n}  {e:8.4f}  {zeff:6.3f}   {rms:7.3f}")


def ions():
    print(f"[ions] UHF/{BASIS}: highest occupied orbital")
    print("  species   n   e / Ha    Z_eff    sqrt(<r^2>) / A")
    for sym, ch in [("F", -1), ("Ne", 0), ("Na", +1), ("Mg", +2), ("Al", +3), ("Na", 0), ("Cl", 0), ("Cl", -1)]:
        n, e, zeff, rms = valence_orbital(sym, ch)
        name = f"{sym}{'+' * ch if ch > 0 else ''}{'-' * (-ch) if ch < 0 else ''}"
        if ch > 1:
            name = f"{sym}{ch}+"
        print(f"  {name:<8}  {n}  {e:8.4f}  {zeff:6.3f}   {rms:7.3f}")


if __name__ == "__main__":
    ie_ea()
    print()
    orbital()
    print()
    ions()
