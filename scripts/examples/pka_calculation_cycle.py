#!/usr/bin/env python3
"""Thermodynamic cycle for the pKa of formic and acetic acid (PySCF): gas-phase free energies + continuum water.

Evidence for the pka-calculation page.
Run without arguments:  python scripts/examples/pka_calculation_cycle.py
Output -> python/expected/pka_calculation_cycle.txt   (about 10 min CPU, single thread)

Level: B3LYP/6-31+G(d), grid level 3, closed shell (no density fitting), the same level as
scripts/examples/acid_base_chemistry_deprotonation.py. HA charge 0, A- charge -1.
1. Gas phase: geometry optimization (geomeTRIC) from hand-written starts (acid H syn to C=O), analytic Hessian,
   ideal-gas RRHO thermochemistry at 298.15 K and 1 atm with pyscf.hessian.thermo (no frequency scaling,
   no quasi-RRHO). G_gas includes the electronic energy.
2. Water: IEF-PCM and SMD single points at the gas-phase geometries (no re-optimization, gas-phase thermal terms
   kept). dG*_solv = E(solvent) - E(gas); for SMD this includes the CDS term. Both models use PySCF defaults.
3. H+ in the gas phase: translation only (Sackur-Tetrode), H = 5/2 RT, no electronic term.
4. Standard state: gas 1 atm -> 1 mol/L adds RT ln(24.465) per species (Delta n = +1 for HA -> A- + H+).
5. dG*_solv(H+) is NOT computed here: it is an input taken from the literature, so the absolute pKa is printed
   as a function of it. The proton-exchange reaction HCOOH + CH3COO- -> HCOO- + CH3COOH needs no H+ term.
No experimental pKa is used or printed.
"""
import math
import os
import shutil
import sys
import tempfile

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np  # noqa: E402
from pyscf import data, dft, gto, lib  # noqa: E402
from pyscf.geomopt import geometric_solver  # noqa: E402
from pyscf.hessian import thermo  # noqa: E402

lib.num_threads(1)
BASIS = "6-31+G(d)"
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
T = 298.15
P0 = 101325.0
KB, H, NA = data.nist.BOLTZMANN, data.nist.PLANCK, data.nist.AVOGADRO
RT = KB * T * NA / 4184.0  # kcal/mol
RTLN10 = RT * math.log(10)


def rks(mol, model=None):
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
    return mf


def quiet_optimize(mf):
    workdir = tempfile.mkdtemp(prefix="geomopt_")
    cwd = os.getcwd()
    sys.stdout.flush()
    sys.stderr.flush()
    saved = os.dup(1), os.dup(2)
    devnull = os.open(os.devnull, os.O_WRONLY)
    os.dup2(devnull, 1)
    os.dup2(devnull, 2)
    os.chdir(workdir)
    try:
        return geometric_solver.kernel(mf, maxsteps=100)
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        os.dup2(saved[0], 1)
        os.dup2(saved[1], 2)
        os.close(devnull)
        os.chdir(cwd)
        shutil.rmtree(workdir, ignore_errors=True)


ACETIC = [("H", 3.05, -1.0, 0.0), ("O", 2.1, -1.15, 0.0), ("C", 1.5, 0.0, 0.0), ("O", 2.1, 1.05, 0.0),
          ("C", 0.0, 0.0, 0.0), ("H", -0.37, 1.02, 0.0), ("H", -0.37, -0.51, 0.89), ("H", -0.37, -0.51, -0.89)]
FORMIC = [("H", 3.05, -1.0, 0.0), ("O", 2.1, -1.15, 0.0), ("C", 1.5, 0.0, 0.0), ("O", 2.1, 1.05, 0.0),
          ("H", 0.41, 0.0, 0.0)]


def species(atoms, charge):
    mol = gto.M(atom=atoms, basis=BASIS, charge=charge, verbose=0)
    conv, mol = quiet_optimize(rks(mol))
    if not conv:
        raise RuntimeError("optimization did not converge")
    mf = rks(mol)
    mf.kernel()
    hess = mf.Hessian().kernel()
    freq = thermo.harmonic_analysis(mol, hess)
    th = thermo.thermo(mf, freq["freq_au"], T, P0)
    wn = np.asarray(freq["freq_wavenumber"], dtype=complex)
    n_imag = int(np.sum(np.abs(wn.imag) > 1e-6))
    lowest = float(np.min(wn.real[np.abs(wn.imag) <= 1e-6]))
    e_pcm = rks(mol, "pcm").kernel()
    e_smd = rks(mol, "smd").kernel()
    return {"E": mf.e_tot, "G": th["G_tot"][0], "ZPE": th["ZPE"][0], "n_imag": n_imag, "lowest": lowest,
            "pcm": (e_pcm - mf.e_tot) * HA_TO_KCAL, "smd": (e_smd - mf.e_tot) * HA_TO_KCAL}


def proton_gas_G():
    m = data.nist.PROTON_MASS
    q_over_n = (2 * math.pi * m * KB * T / H ** 2) ** 1.5 * KB * T / P0
    s = KB * NA * (math.log(q_over_n) + 2.5) / 4184.0  # kcal/(mol K)
    h = 2.5 * RT
    return h, s * 1000, h - T * s


def main():
    print(f"B3LYP/{BASIS}, PySCF {__import__('pyscf').__version__}, closed shell; T = {T} K, gas 1 atm; "
          "water: IEF-PCM and SMD single points at gas geometries")
    print(f"RT = {RT:.4f} kcal/mol, RT ln 10 = {RTLN10:.4f} kcal/mol, 1 atm -> 1 mol/L: "
          f"RT ln(24.465) = {RT * math.log(24.465):.4f} kcal/mol per species")
    print()
    res = {}
    for name, atoms in (("HCOOH", FORMIC), ("CH3COOH", ACETIC)):
        res[name] = species(atoms, 0)
        res[name[:-1] + "-"] = species(atoms[1:], -1)
    names = ["HCOOH", "HCOO-", "CH3COOH", "CH3COO-"]
    print(f"{'species':<9}{'E_elec/Ha':>14}{'G_gas/Ha':>14}{'ZPE/kcal':>10}{'imag':>5}{'lowest/cm-1':>12}"
          f"{'dGsolv PCM':>11}{'dGsolv SMD':>11}")
    for n in names:
        r = res[n]
        print(f"{n:<9}{r['E']:14.6f}{r['G']:14.6f}{r['ZPE'] * HA_TO_KCAL:10.3f}{r['n_imag']:5d}{r['lowest']:12.1f}"
              f"{r['pcm']:11.2f}{r['smd']:11.2f}")
    h_p, s_p, g_p = proton_gas_G()
    print(f"H+ (gas, Sackur-Tetrode): H = {h_p:.3f} kcal/mol, S = {s_p:.3f} cal/(mol K), G = {g_p:.3f} kcal/mol")
    print()
    corr = RT * math.log(24.465)
    print("[absolute cycle]  HA(aq) -> A-(aq) + H+(aq), all in kcal/mol, 1 mol/L standard state")
    const = {}
    for acid, base in (("HCOOH", "HCOO-"), ("CH3COOH", "CH3COO-")):
        de = (res[base]["E"] - res[acid]["E"]) * HA_TO_KCAL
        dg_gas = (res[base]["G"] - res[acid]["G"]) * HA_TO_KCAL + g_p
        print(f"  {acid}: dE_elec = {de:.2f}, dG_gas(1 atm) = {dg_gas:.2f}, + standard state {corr:.3f}")
        for model in ("pcm", "smd"):
            ddg = res[base][model] - res[acid][model]
            rest = dg_gas + corr + ddg
            const[(acid, model)] = rest
            print(f"    {model.upper():<4} dGsolv(A-) - dGsolv(HA) = {ddg:7.2f};  dG_aq = {rest:.2f} + dGsolv(H+)"
                  f"  ->  pKa = {rest / RTLN10:.2f} + dGsolv(H+)/{RTLN10:.4f}")
    print(f"  1 kcal/mol error in dGsolv(H+) shifts every absolute pKa by {1 / RTLN10:.3f}")
    print()
    print("[proton exchange]  HCOOH + CH3COO- -> HCOO- + CH3COOH   (no H+ term, Delta n = 0)")
    de = ((res["HCOO-"]["E"] + res["CH3COOH"]["E"]) - (res["HCOOH"]["E"] + res["CH3COO-"]["E"])) * HA_TO_KCAL
    dg = ((res["HCOO-"]["G"] + res["CH3COOH"]["G"]) - (res["HCOOH"]["G"] + res["CH3COO-"]["G"])) * HA_TO_KCAL
    print(f"  gas: dE_elec = {de:.2f}, dG = {dg:.2f} kcal/mol  (thermal/ZPE part {dg - de:+.2f})")
    for model in ("pcm", "smd"):
        dsolv = (res["HCOO-"][model] + res["CH3COOH"][model]) - (res["HCOOH"][model] + res["CH3COO-"][model])
        dga = dg + dsolv
        print(f"  {model.upper():<4} solvation part {dsolv:+.2f}; dG_aq = {dga:.2f} kcal/mol  ->  "
              f"pKa(HCOOH) - pKa(CH3COOH) = {dga / RTLN10:+.2f}")
        assert abs((const[("HCOOH", model)] - const[("CH3COOH", model)]) - dga) < 1e-6


if __name__ == "__main__":
    main()
