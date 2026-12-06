#!/usr/bin/env python3
"""Screening in many-electron atoms (PySCF): helium variational Z_eff, HF orbital energies of Ne and Ar, and a
check of the aufbau (Madelung) filling order against PySCF's ground-state configuration table.

[He]       variational scan of E(zeta) = zeta^2 - 2 Z zeta + (5/8) zeta (hydrogen-like 1s trial function, exp(-zeta r)),
           compared with RHF and FCI energies in a large basis (cc-pV5Z).
[Z_eff]    RHF/cc-pVQZ orbital energies e of Ne and Ar and the orbital-energy effective charge Z_eff = n sqrt(-2 e),
           i.e. the nuclear charge of a hydrogen-like ion whose n-shell orbital has the same energy.
           (Not the same definition as the variational exponent zeta of [He].)
[aufbau]   Z = 1..36: electron counts per l from the Madelung rule (n + l, then n) versus pyscf.data.elements.CONFIGURATION.

Run without arguments:  python scripts/examples/many_electron_atom.py
Output -> python/expected/many_electron_atom.txt
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np
from pyscf import fci, gto, lib, scf
from pyscf.data.elements import CONFIGURATION, ELEMENTS

lib.num_threads(1)


def helium():
    print("[He] E(zeta) = zeta^2 - 2 Z zeta + 5/8 zeta, Z = 2, in Ha")
    z = 2.0
    zetas = np.linspace(1.0, 3.0, 2000001)
    e = zetas**2 - 2.0 * z * zetas + 0.625 * zetas
    i = int(np.argmin(e))
    print(f"  E(zeta = 2, no screening)  = {z**2 - 2.0 * z * z + 0.625 * z:.6f}")
    print(f"  minimum: zeta = {zetas[i]:.4f} (Z - 5/16 = {z - 5.0 / 16.0:.4f}),  E = {e[i]:.6f}")
    mol = gto.M(atom="He 0 0 0", basis="cc-pV5Z", verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-12
    e_hf = mf.kernel()
    cis = fci.FCI(mf)
    e_fci = cis.kernel()[0]
    print(f"  RHF/cc-pV5Z  E = {e_hf:.6f}   orbital energy 1s = {mf.mo_energy[0]:.6f} Ha")
    print(f"  FCI/cc-pV5Z  E = {e_fci:.6f}")


def zeff():
    print("[Z_eff] RHF/cc-pVQZ orbital energies e (Ha) and Z_eff = n sqrt(-2 e)")
    print("  atom  Z   orbital   e / Ha      Z_eff")
    for sym, z, labels in [
        ("Ne", 10, [("1s", 1, 0), ("2s", 2, 1), ("2p", 2, 2)]),
        ("Ar", 18, [("1s", 1, 0), ("2s", 2, 1), ("2p", 2, 2), ("3s", 3, 5), ("3p", 3, 6)]),
    ]:
        mol = gto.M(atom=f"{sym} 0 0 0", basis="cc-pVQZ", verbose=0)
        mf = scf.RHF(mol)
        mf.conv_tol = 1e-12
        mf.kernel()
        for name, n, idx in labels:
            e = float(mf.mo_energy[idx])
            print(f"  {sym:<3} {z:3d}   {name}      {e:10.4f}   {n * np.sqrt(-2.0 * e):6.3f}")


def madelung(zn):
    """Electron counts per l by filling subshells in (n + l, n) order, up to 2(2l+1) electrons each."""
    order = sorted(((n, l) for n in range(1, 8) for l in range(0, 4) if l < n), key=lambda t: (t[0] + t[1], t[0]))
    counts = [0, 0, 0, 0]
    left = zn
    for _n, l in order:
        take = min(left, 2 * (2 * l + 1))
        counts[l] += take
        left -= take
        if left == 0:
            break
    return counts


def aufbau():
    print("[aufbau] Z = 1..36: Madelung filling vs PySCF ground-state table (electrons in s, p, d, f)")
    diff = []
    for zn in range(1, 37):
        a, b = madelung(zn), list(CONFIGURATION[zn])
        if a != b:
            diff.append((zn, ELEMENTS[zn], a, b))
    print(f"  elements with the same s/p/d/f counts: {36 - len(diff)} of 36")
    for zn, sym, a, b in diff:
        print(f"  differs: Z = {zn} {sym}   Madelung {a}   table {b}")


if __name__ == "__main__":
    helium()
    print()
    zeff()
    print()
    aufbau()
