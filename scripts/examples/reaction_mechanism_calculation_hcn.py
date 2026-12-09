#!/usr/bin/env python3
"""HCN -> HNC as a worked mechanism workflow: stationary points, frequencies, free-energy profile, solvent (PySCF).

Evidence for the reaction-mechanism-calculation page.
Run without arguments:  python scripts/examples/reaction_mechanism_calculation_hcn.py
Output -> python/expected/reaction_mechanism_calculation_hcn.txt   (under a minute, single thread)

Structures from public/data/hcn_isomerization.json (RHF/6-31G(d), PySCF + geomeTRIC, coordinates stored to 1e-5 A):
  meta.reactant (HCN), meta.ts (saddle point, see python/expected/ts_hcn_irc.txt for the TS search and IRC),
  meta.product (HNC), and the relaxed-scan point at 75 deg (meta.maxPoint, NOT a stationary point).
1. RHF/6-31G(d) energy, gradient and analytic Hessian at each structure; number of imaginary frequencies.
2. Ideal-gas RRHO thermochemistry at 298.15 K, 1 atm (pyscf.hessian.thermo; the imaginary mode is left out).
3. Water: IEF-PCM (eps 78.3553) single points at the gas-phase structures, electrostatic term only,
   no re-optimization; gas-phase thermal terms are kept.
4. Eyring k for the unimolecular step (transmission coefficient 1) and K = exp(-dG/RT).
Closed-shell singlets, charge 0. Same level as the transition-state pages; not a quantitative prediction.
"""
import json
import math
import os
from pathlib import Path

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np  # noqa: E402
from pyscf import data, gto, lib, scf  # noqa: E402
from pyscf.hessian import thermo  # noqa: E402

lib.num_threads(1)
ROOT = Path(__file__).resolve().parent.parent.parent
DATA = ROOT / "public" / "data" / "hcn_isomerization.json"
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
T, P0 = 298.15, 101325.0
KB, H, NA = data.nist.BOLTZMANN, data.nist.PLANCK, data.nist.AVOGADRO
RT = KB * T * NA / 4184.0


def mol_from(xyz):
    return gto.M(atom=[(e, (x, y, z)) for e, x, y, z in xyz], unit="Angstrom", basis="6-31G(d)", verbose=0)


def analyse(xyz):
    mf = scf.RHF(mol_from(xyz))
    mf.conv_tol = 1e-11
    mf.kernel()
    g = mf.nuc_grad_method().kernel()
    ha = thermo.harmonic_analysis(mf.mol, mf.Hessian().kernel())
    freq = np.asarray(ha["freq_wavenumber"], dtype=complex)
    th = thermo.thermo(mf, ha["freq_au"], T, P0)
    pcm = scf.RHF(mf.mol).PCM()
    pcm.with_solvent.method = "IEF-PCM"
    pcm.conv_tol = 1e-11
    e_pcm = pcm.kernel()
    return {"E": mf.e_tot, "gmax": float(np.abs(g).max()), "freq": freq, "G": th["G_tot"][0],
            "ZPE": th["ZPE"][0], "solv": (e_pcm - mf.e_tot) * HA_TO_KCAL}


def fmt(f):
    return f"{f.imag:.1f}i" if abs(f.imag) > 1e-6 else f"{f.real:.1f}"


def main():
    d = json.loads(DATA.read_text(encoding="utf-8"))
    meta = d["meta"]
    scan75 = next(p for p in d["points"] if abs(p["angle"] - 75.0) < 1e-6)
    print(f"HCN -> HNC, RHF/6-31G(d), PySCF {__import__('pyscf').__version__}; structures from "
          "public/data/hcn_isomerization.json; T = 298.15 K, 1 atm; water = IEF-PCM single points")
    res = {}
    for name, xyz in (("HCN", meta["reactant"]["xyz"]), ("TS", meta["ts"]["xyz"]), ("HNC", meta["product"]["xyz"]),
                      ("scan 75 deg", scan75["xyz"])):
        r = analyse(xyz)
        res[name] = r
        n_im = int(np.sum(np.abs(r["freq"].imag) > 1e-6))
        print(f"[{name}] E = {r['E']:.8f} Ha  max|g| = {r['gmax']:.1e} Ha/bohr  imaginary = {n_im}  "
              f"freq/cm-1: {'  '.join(fmt(f) for f in r['freq'])}")
    print()
    ref = res["HCN"]
    print(f"{'point':<6}{'dE':>9}{'dZPE':>8}{'dG gas':>9}{'dGsolv':>9}{'dG water':>10}   (kcal/mol, relative to HCN)")
    rel = {}
    for name in ("HCN", "TS", "HNC"):
        r = res[name]
        de = (r["E"] - ref["E"]) * HA_TO_KCAL
        dz = (r["ZPE"] - ref["ZPE"]) * HA_TO_KCAL
        dg = (r["G"] - ref["G"]) * HA_TO_KCAL
        ds = r["solv"] - ref["solv"]
        rel[name] = (dg, dg + ds)
        print(f"{name:<6}{de:9.3f}{dz:8.3f}{dg:9.3f}{ds:9.3f}{dg + ds:10.3f}")
    print(f"dGsolv of HCN itself (PCM - gas) = {ref['solv']:.3f} kcal/mol")
    print()
    for label, i in (("gas", 0), ("water", 1)):
        barrier, rxn = rel["TS"][i], rel["HNC"][i]
        k_f = KB * T / H * math.exp(-barrier / RT)
        k_r = KB * T / H * math.exp(-(barrier - rxn) / RT)
        print(f"{label:<6} dG(TS) = {barrier:.3f}, dG(HNC) = {rxn:.3f} kcal/mol; k(HCN->HNC) = {k_f:.3e} s^-1, "
              f"k(HNC->HCN) = {k_r:.3e} s^-1, K = [HNC]/[HCN] = {math.exp(-rxn / RT):.3e}")


if __name__ == "__main__":
    main()
