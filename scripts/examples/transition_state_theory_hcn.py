#!/usr/bin/env python3
"""HCN -> HNC: transition-state-theory rate constant from partition functions, HF/6-31G(d) (PySCF).

Evidence for the transition-state-theory page.
Run without arguments:  python scripts/examples/transition_state_theory_hcn.py
Output -> python/expected/transition_state_theory_hcn.txt

Structures: meta.reactant (HCN minimum) and meta.ts (saddle point from the transition-state optimization,
see python/expected/ts_hcn_irc.txt) of public/data/hcn_isomerization.json. Not the relaxed-scan maximum.
1. RHF/6-31G(d) energy, gradient and analytic Hessian at both structures; harmonic frequencies.
2. Ideal-gas RRHO partition functions per molecule at T and p = 1 atm: translational (per molecule, V = kT/p),
   rotational (linear HCN: kT/(sigma h B); bent TS: the asymmetric-top expression), vibrational
   (energy zero at v = 0 of every mode; the imaginary mode of the TS is left out) and electronic (singlets, 1).
3. k_TST = (k_B T / h) (q_TS / q_HCN) exp(-dE0 / k_B T), dE0 = electronic barrier + ZPE difference.
4. The same number from Delta G(double dagger) of pyscf.hessian.thermo.thermo and the Eyring equation.
5. Wigner's tunnelling factor kappa = 1 + (1/24) (h |nu_imag| / k_B T)^2 at the same temperatures.
Isotope-averaged masses (PySCF default in thermo). Single thread for reproducibility.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import json  # noqa: E402
import math  # noqa: E402
from pathlib import Path  # noqa: E402

import numpy as np  # noqa: E402
from pyscf import data, gto, lib, scf  # noqa: E402
from pyscf.hessian import thermo  # noqa: E402

lib.num_threads(1)

ROOT = Path(__file__).resolve().parent.parent.parent
DATA = ROOT / "public" / "data" / "hcn_isomerization.json"
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
KB = data.nist.BOLTZMANN          # J/K
H = data.nist.PLANCK              # J s
C_CM = data.nist.LIGHT_SPEED_SI * 100  # cm/s
NA = data.nist.AVOGADRO
P0 = 101325.0                     # Pa
TEMPS = (298.15, 1000.0)


def mol_from(xyz):
    return gto.M(atom=[(e, (x, y, z)) for e, x, y, z in xyz], unit="Angstrom", basis="6-31G(d)",
                 verbose=0, symmetry=False)


def analyse(xyz):
    mf = scf.RHF(mol_from(xyz))
    mf.conv_tol = 1e-11
    mf.kernel()
    g = mf.nuc_grad_method().kernel()
    hess = mf.Hessian().kernel()
    ha = thermo.harmonic_analysis(mf.mol, hess)
    freq = np.asarray(ha["freq_wavenumber"], dtype=complex)
    mf.freq_au = ha["freq_au"]
    return mf, g, hess, freq


def partition(mf, freq, T):
    mol = mf.mol
    mass = mol.atom_mass_list(isotope_avg=True)
    coords = mol.atom_coords()
    com = mass @ coords / mass.sum()
    rot = thermo.rotation_const(mass, coords - com, "GHz")
    m = mass.sum() * data.nist.ATOMIC_MASS
    q_tr = (2 * math.pi * m * KB * T / H ** 2) ** 1.5 * KB * T / P0
    sigma = thermo.rotational_symmetry_number(mol)
    if thermo._get_rotor_type(rot) == "LINEAR":
        b_cm = rot[1] * 1e9 / C_CM
        q_rot = KB * T / (sigma * H * rot[1] * 1e9)
        rot_cm = [b_cm]
    else:
        abc = rot * 1e9
        q_rot = math.sqrt(math.pi) / sigma * (KB * T / H) ** 1.5 / math.sqrt(np.prod(abc))
        rot_cm = list(abc / C_CM)
    real = freq.real[np.abs(freq.imag) < 1e-6]
    real = real[real > 0]
    x = H * C_CM * real / (KB * T)
    q_vib = float(np.prod(1 / (1 - np.exp(-x))))
    zpe = 0.5 * H * C_CM * real.sum() * NA / 4184.0  # kcal/mol
    return {"mass": mass.sum(), "q_tr": q_tr, "q_rot": q_rot, "q_vib": q_vib, "zpe": zpe, "sigma": sigma,
            "rot_cm": rot_cm, "real": real}


def fmt_freq(f):
    return f"{f.imag:.1f}i" if abs(f.imag) > 1e-6 else f"{f.real:.1f}"


def main():
    meta = json.loads(DATA.read_text(encoding="utf-8"))["meta"]
    print("HCN -> HNC, RHF/6-31G(d), PySCF 2.15.1; structures meta.reactant and meta.ts of public/data/hcn_isomerization.json")
    res = {}
    for name, key in (("HCN", "reactant"), ("TS", "ts")):
        mf, g, hess, freq = analyse(meta[key]["xyz"])
        res[name] = (mf, freq)
        print(f"[{name}] E = {mf.e_tot:.8f} Ha   max |gradient| = {np.abs(g).max():.1e} Ha/bohr")
        print(f"  harmonic frequencies / cm-1: {'  '.join(fmt_freq(f) for f in freq)}")
    mf_r, fr = res["HCN"]
    mf_t, ft = res["TS"]
    de = (mf_t.e_tot - mf_r.e_tot) * HA_TO_KCAL
    print(f"electronic barrier dE = {de:.4f} kcal/mol (data file meta.ts.relEnergy = {meta['ts']['relEnergy']})")
    nu_imag = float(np.abs(ft.imag).max())
    print(f"imaginary frequency of the TS: {nu_imag:.1f}i cm-1")
    print()

    for T in TEMPS:
        pr, pt = partition(mf_r, fr, T), partition(mf_t, ft, T)
        rt = KB * T * NA / 4184.0  # kcal/mol
        de0 = de + pt["zpe"] - pr["zpe"]
        print(f"=== T = {T:.2f} K, p = 1 atm, RT = {rt:.4f} kcal/mol, k_B T/h = {KB * T / H:.4e} s^-1")
        if T == TEMPS[0]:
            for nm, p in (("HCN", pr), ("TS", pt)):
                rc = ", ".join(f"{v:.4f}" for v in p["rot_cm"])
                print(f"  {nm}: mass {p['mass']:.4f} amu, symmetry number {p['sigma']}, rotational constant(s)/cm-1 {rc}, "
                      f"ZPE {p['zpe']:.4f} kcal/mol")
        print(f"  {'':6}{'q_trans':>12} {'q_rot':>10} {'q_vib':>9}")
        for nm, p in (("HCN", pr), ("TS", pt)):
            print(f"  {nm:6}{p['q_tr']:12.5e} {p['q_rot']:10.3f} {p['q_vib']:9.5f}")
        ratio = {k: pt[k] / pr[k] for k in ("q_tr", "q_rot", "q_vib")}
        qq = ratio["q_tr"] * ratio["q_rot"] * ratio["q_vib"]
        print(f"  ratio TS/HCN: trans {ratio['q_tr']:.5f}  rot {ratio['q_rot']:.4f}  vib {ratio['q_vib']:.5f}  "
              f"product {qq:.4f}")
        k_tst = KB * T / H * qq * math.exp(-de0 / rt)
        print(f"  dE0 = dE + dZPE = {de:.4f} + ({pt['zpe']:.4f} - {pr['zpe']:.4f}) = {de0:.4f} kcal/mol")
        print(f"  k_TST = (k_B T/h) * {qq:.4f} * exp(-dE0/RT) = {k_tst:.3e} s^-1")
        th_r = thermo.thermo(mf_r, mf_r.freq_au, T, P0)
        th_t = thermo.thermo(mf_t, mf_t.freq_au, T, P0)
        dh = (th_t["H_tot"][0] - th_r["H_tot"][0]) * HA_TO_KCAL
        ds = (th_t["S_tot"][0] - th_r["S_tot"][0]) * HA_TO_KCAL * 1000
        dg = (th_t["G_tot"][0] - th_r["G_tot"][0]) * HA_TO_KCAL
        k_ey = KB * T / H * math.exp(-dg / rt)
        print(f"  pyscf thermo: dH = {dh:.4f} kcal/mol, dS = {ds:.3f} cal/(mol K), dG = {dg:.4f} kcal/mol")
        print(f"  Eyring with this dG: k = {k_ey:.3e} s^-1   (ratio to k_TST {k_ey / k_tst:.6f})")
        u = H * C_CM * nu_imag / (KB * T)
        kappa = 1 + u ** 2 / 24
        print(f"  Wigner: h|nu|/k_BT = {u:.3f}, kappa = {kappa:.3f}, kappa*k = {kappa * k_tst:.3e} s^-1")
        print()


if __name__ == "__main__":
    main()
