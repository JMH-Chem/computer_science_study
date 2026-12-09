#!/usr/bin/env python3
"""HCN -> HNC and DCN -> DNC: barriers, imaginary frequencies and TST rate constants for tunnelling corrections.

Evidence for the tunneling-correction page (HF/6-31G(d), PySCF).
Run without arguments:  python scripts/examples/tunneling_correction_hcn.py
Output -> python/expected/tunneling_correction_hcn.txt

Structures: meta.reactant (HCN), meta.ts (saddle point of the transition-state optimization) and
meta.product (HNC) of public/data/hcn_isomerization.json, the same structures as
scripts/examples/transition_state_theory_hcn.py. Closed-shell singlets, charge 0, RHF.
1. RHF/6-31G(d) energy, gradient and analytic Hessian at the three structures (Born-Oppenheimer:
   the same Hessian is used for H and D, only the masses change).
2. Harmonic frequencies with isotope-averaged masses (PySCF default, H = 1.008) and with H replaced by
   D = 2.01410177812 amu (atomic mass of 2H, CODATA 2018).
3. Zero-point-corrected forward and reverse barriers dE0 (the Eckart barrier needs both).
4. k_TST at 298.15 K (RRHO, p = 1 atm, same formulas as transition_state_theory_hcn.py) for H and D.
Single thread for reproducibility.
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
KB = data.nist.BOLTZMANN
H = data.nist.PLANCK
C_CM = data.nist.LIGHT_SPEED_SI * 100
NA = data.nist.AVOGADRO
P0 = 101325.0
T = 298.15
M_D = 2.01410177812  # amu, atomic mass of 2H (CODATA 2018)


def mol_from(xyz):
    return gto.M(atom=[(e, (x, y, z)) for e, x, y, z in xyz], unit="Angstrom", basis="6-31G(d)",
                 charge=0, spin=0, verbose=0, symmetry=False)


def masses(mol, iso):
    m = mol.atom_mass_list(isotope_avg=True).copy()
    if iso == "D":
        m[[i for i in range(mol.natm) if mol.atom_symbol(i) == "H"]] = M_D
    return m


def freqs(mol, hess, m):
    ha = thermo.harmonic_analysis(mol, hess, mass=m)
    return np.asarray(ha["freq_wavenumber"], dtype=complex)


def q_parts(mol, m, freq):
    coords = mol.atom_coords()
    com = m @ coords / m.sum()
    rot = thermo.rotation_const(m, coords - com, "GHz")
    mk = m.sum() * data.nist.ATOMIC_MASS
    q_tr = (2 * math.pi * mk * KB * T / H ** 2) ** 1.5 * KB * T / P0
    if thermo._get_rotor_type(rot) == "LINEAR":
        q_rot = KB * T / (H * rot[1] * 1e9)  # symmetry number 1 (HCN, DCN)
    else:
        q_rot = math.sqrt(math.pi) * (KB * T / H) ** 1.5 / math.sqrt(np.prod(rot * 1e9))
    real = freq.real[np.abs(freq.imag) < 1e-6]
    real = real[real > 0]
    q_vib = float(np.prod(1 / (1 - np.exp(-H * C_CM * real / (KB * T)))))
    zpe = 0.5 * H * C_CM * real.sum() * NA / 4184.0
    return q_tr * q_rot * q_vib, zpe


def fmt(f):
    return f"{f.imag:.1f}i" if abs(f.imag) > 1e-6 else f"{f.real:.1f}"


def main():
    meta = json.loads(DATA.read_text(encoding="utf-8"))["meta"]
    print("HCN -> HNC, RHF/6-31G(d), charge 0, singlet, PySCF 2.15.1;"
          " structures meta.reactant, meta.ts, meta.product of public/data/hcn_isomerization.json")
    calc = {}
    for name, key in (("HCN", "reactant"), ("TS", "ts"), ("HNC", "product")):
        mf = scf.RHF(mol_from(meta[key]["xyz"]))
        mf.conv_tol = 1e-11
        mf.kernel()
        g = mf.nuc_grad_method().kernel()
        hess = mf.Hessian().kernel()
        calc[name] = (mf, hess)
        print(f"[{name}] E = {mf.e_tot:.8f} Ha   max |gradient| = {np.abs(g).max():.1e} Ha/bohr")
    e = {k: v[0].e_tot for k, v in calc.items()}
    print(f"electronic: forward barrier {(e['TS'] - e['HCN']) * HA_TO_KCAL:.4f}, reverse barrier "
          f"{(e['TS'] - e['HNC']) * HA_TO_KCAL:.4f}, reaction energy {(e['HNC'] - e['HCN']) * HA_TO_KCAL:.4f} kcal/mol")
    print()
    k = {}
    for iso in ("H", "D"):
        lab = {"H": ("HCN", "TS", "HNC"), "D": ("DCN", "TS(D)", "DNC")}[iso]
        print(f"=== isotopologue {iso}: mass of {iso} = {masses(calc['HCN'][0].mol, iso)[2]:.5f} amu")
        z, q = {}, {}
        nu_imag = None
        for name, shown in zip(("HCN", "TS", "HNC"), lab):
            mf, hess = calc[name]
            m = masses(mf.mol, iso)
            f = freqs(mf.mol, hess, m)
            q[name], z[name] = q_parts(mf.mol, m, f)
            if name == "TS":
                nu_imag = float(np.abs(f.imag).max())
            print(f"  {shown:6} frequencies / cm-1: {'  '.join(fmt(x) for x in f)}   ZPE {z[name]:.4f} kcal/mol")
        v1 = (e["TS"] - e["HCN"]) * HA_TO_KCAL + z["TS"] - z["HCN"]
        v2 = (e["TS"] - e["HNC"]) * HA_TO_KCAL + z["TS"] - z["HNC"]
        print(f"  imaginary frequency {nu_imag:.1f}i cm-1")
        print(f"  ZPE-corrected barriers: forward dE0 = {v1:.4f}, reverse dE0 = {v2:.4f} kcal/mol")
        rt = KB * T * NA / 4184.0
        k[iso] = KB * T / H * q["TS"] / q["HCN"] * math.exp(-v1 / rt)
        print(f"  T = {T} K: k_TST = {k[iso]:.4e} s^-1   (q_TS/q_reactant = {q['TS'] / q['HCN']:.4f})")
        print()
    print(f"TST isotope effect k_TST(H)/k_TST(D) at {T} K = {k['H'] / k['D']:.3f}")


if __name__ == "__main__":
    main()
