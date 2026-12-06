#!/usr/bin/env python3
"""Ar2 potential curve: which methods bind a rare-gas dimer? (PySCF)

Evidence for the dispersion-correction page.
Run without arguments:  python scripts/examples/dispersion_ar2.py
Output -> python/expected/dispersion_ar2.txt

Counterpoise-corrected interaction energy dE(R) = E(Ar2) - 2 E(Ar with ghost partner) for
  HF, PBE (GGA), B3LYP (hybrid), wB97M-V with and without its VV10 nonlocal correlation term,
  MP2 and CCSD(T) (all electrons),
in the aug-cc-pVDZ basis. This basis is far from complete for Ar2, so the numbers show
trends between methods, not an accurate Ar2 potential. "wB97M-V without VV10" is the same
functional with the nonlocal term switched off (mf.nlc = False); it is not a published
functional and only shows how much of the binding the VV10 term supplies.
No D3/D4 numbers are given: the PySCF dispersion add-on (pyscf-dispersion / simple-dftd3 /
dftd4) is not installed in this environment.
Last block: long-range check of the R^-6 law, C6(eff) = -[dE_CCSD(T) - dE_HF] * R^6.
Energies in micro-Hartree (uHa) unless marked; R in Angstrom. DFT grid level 3 (VV10 grid level 1).
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

from pyscf import cc, dft, gto, lib, mp, scf  # noqa: E402

lib.num_threads(1)
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)
ANG_TO_BOHR = 1.0 / 0.529177210903  # CODATA 2018 bohr radius
BASIS = "aug-cc-pVDZ"
R_GRID = [3.4, 3.6, 3.8, 4.0, 4.3, 5.0, 6.0, 7.0]
METHODS = ["HF", "PBE", "B3LYP", "wB97M-V", "wB97M-V(noVV10)", "MP2", "CCSD(T)"]


def energies(mol):
    out = {}
    mf = scf.RHF(mol).set(conv_tol=1e-12).run()
    out["HF"] = mf.e_tot
    out["MP2"] = mp.MP2(mf).run().e_tot
    mycc = cc.CCSD(mf).set(conv_tol=1e-10).run()
    out["CCSD(T)"] = mycc.e_tot + mycc.ccsd_t()
    for label, xc, nlc in (("PBE", "pbe", ""), ("B3LYP", "b3lyp", ""),
                           ("wB97M-V", "wb97m_v", ""), ("wB97M-V(noVV10)", "wb97m_v", False)):
        ks = dft.RKS(mol).set(xc=xc, nlc=nlc, conv_tol=1e-12)
        ks.grids.level = 3
        ks.nlcgrids.level = 1  # coarse grid for the VV10 double integral (used only by wB97M-V)
        out[label] = ks.run().e_tot
    return out


def main():
    print(f"Ar2, {BASIS}, counterpoise-corrected, PySCF {__import__('pyscf').__version__}")
    rows = []
    for r in R_GRID:
        dimer = gto.M(atom=f"Ar 0 0 0; Ar 0 0 {r}", basis=BASIS, verbose=0)
        mono = gto.M(atom=f"Ar 0 0 0; ghost-Ar 0 0 {r}", basis=BASIS, verbose=0)
        ed, em = energies(dimer), energies(mono)
        rows.append((r, {k: round((ed[k] - 2 * em[k]) * 1e6, 1) + 0.0 for k in METHODS}))
    print("dE(R) / uHa")
    print(f"{'R/A':>5} " + " ".join(f"{m:>15}" for m in METHODS))
    for r, d in rows:
        print(f"{r:5.2f} " + " ".join(f"{d[m]:15.1f}" for m in METHODS))
    print("lowest point on the grid (R / A, dE / uHa, dE / kcal/mol); 'none' if no dE < -1 uHa")
    for m in METHODS:
        r, d = min(rows, key=lambda x: x[1][m])
        if d[m] < -1.0:
            print(f"  {m:16} R = {r:4.2f}  dE = {d[m]:8.1f} uHa = {d[m] * 1e-6 * HA_TO_KCAL:7.4f} kcal/mol")
        else:
            print(f"  {m:16} none (no point below -1 uHa on the grid)")
    print("VV10 share at each R: dE(wB97M-V) - dE(wB97M-V without VV10) / uHa")
    print("  " + "  ".join(f"{r:.2f}:{d['wB97M-V'] - d['wB97M-V(noVV10)']:.1f}" for r, d in rows))
    print("long range: C6(eff) = -[dE_CCSD(T) - dE_HF] * R^6 (atomic units, R in bohr)")
    for r, d in rows:
        if r >= 5.0:
            rb = r * ANG_TO_BOHR
            print(f"  R = {r:4.2f} A ({rb:6.3f} bohr): C6(eff) = {-(d['CCSD(T)'] - d['HF']) * 1e-6 * rb ** 6:7.2f}")


if __name__ == "__main__":
    main()
