#!/usr/bin/env python3
"""HCN -> HNC isomerization energy: how method, basis set and geometry level each move the answer (PySCF).

Evidence for the method-basis-selection page.
Run without arguments:  python scripts/examples/method_basis_selection_hcn.py
Output -> python/expected/method_basis_selection_hcn.txt

Neutral closed-shell singlets (charge 0, spin 0). Starting structures are linear guesses; geomeTRIC
optimizes them (linear minima).
1. Geometry optimization of HCN and HNC at B3LYP/6-31G(d) and at B3LYP/cc-pVTZ; bond lengths.
2. Single points on the B3LYP/6-31G(d) structures ("method/basis // B3LYP/6-31G(d)"):
   HF, B3LYP, MP2, CCSD(T) with cc-pVDZ, cc-pVTZ, cc-pVQZ. Correlated methods: frozen 1s cores of C and N.
3. The same CCSD(T)/cc-pVTZ single point on the B3LYP/cc-pVTZ structures (geometry-level effect).
4. Basis set extrapolation of CCSD(T): HF part taken from cc-pVQZ, correlation part with the two-point
   X^-3 formula (cc-pVTZ/cc-pVQZ).
dE = E(HNC) - E(HCN), electronic energies only (no zero-point energy), kcal/mol. No experimental value is used.
Single thread for reproducibility.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import time  # noqa: E402

import numpy as np  # noqa: E402
from pyscf import cc, dft, gto, lib, mp, scf  # noqa: E402
from pyscf.geomopt.geometric_solver import optimize  # noqa: E402

lib.num_threads(1)

HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
GUESS = {
    "HCN": [("H", (0.0, 0.0, -1.066)), ("C", (0.0, 0.0, 0.0)), ("N", (0.0, 0.0, 1.156))],
    "HNC": [("H", (0.0, 0.0, -0.996)), ("N", (0.0, 0.0, 0.0)), ("C", (0.0, 0.0, 1.169))],
}
BASES = ["cc-pVDZ", "cc-pVTZ", "cc-pVQZ"]


def build(atoms, basis):
    return gto.M(atom=atoms, unit="Angstrom", basis=basis, charge=0, spin=0, verbose=0, symmetry=False)


def b3lyp(mol):
    mf = dft.RKS(mol)
    mf.xc = "b3lyp"
    mf.grids.level = 4
    mf.conv_tol = 1e-10
    return mf


def opt(name, basis):
    mf = b3lyp(build(GUESS[name], basis))
    mol_eq = optimize(mf, maxsteps=100)
    xyz = mol_eq.atom_coords(unit="Angstrom")
    return mol_eq, xyz


def lengths(name, xyz):
    # order H, X, Y: r(H-X), r(X-Y)
    return np.linalg.norm(xyz[1] - xyz[0]), np.linalg.norm(xyz[2] - xyz[1])


def atoms_of(mol):
    xyz = mol.atom_coords(unit="Angstrom")
    return [(mol.atom_symbol(i), tuple(xyz[i])) for i in range(mol.natm)]


def energies(atoms, basis):
    mol = build(atoms, basis)
    out = {"nao": mol.nao_nr()}
    hf = scf.RHF(mol)
    hf.conv_tol = 1e-10
    out["HF"] = hf.kernel()
    out["B3LYP"] = b3lyp(mol).kernel()
    pt = mp.MP2(hf, frozen=2)
    e_mp2 = pt.kernel()[0]
    out["MP2"] = out["HF"] + e_mp2
    ccsd = cc.CCSD(hf, frozen=2)
    ccsd.conv_tol = 1e-9
    ccsd.kernel()
    e_t = ccsd.ccsd_t()
    out["CCSD(T)"] = out["HF"] + ccsd.e_corr + e_t
    out["corr_CCSD(T)"] = ccsd.e_corr + e_t
    return out


t_start = time.time()
lines = []
p = lines.append
p("HCN -> HNC, PySCF 2.15.1, neutral singlets (charge 0, spin 0), single thread")
p("dE = E(HNC) - E(HCN), electronic energy only (no ZPE), kcal/mol; correlated methods freeze C 1s and N 1s")
p("B3LYP grid level 4; structures optimized with geomeTRIC from linear guesses")
p("")

geo = {}
p("[1] B3LYP geometries (Angstrom)")
p("level               molecule   r(H-X)    r(C-N)")
for basis in ["6-31G(d)", "cc-pVTZ"]:
    for name in ["HCN", "HNC"]:
        mol_eq, xyz = opt(name, basis)
        geo[(name, basis)] = atoms_of(mol_eq)
        r1, r2 = lengths(name, xyz)
        p(f"B3LYP/{basis:<12s} {name:<8s} {r1:8.4f}  {r2:8.4f}")
p("")

p("[2] single points on the B3LYP/6-31G(d) structures: dE / kcal/mol")
p("basis      n_AO(HCN)      HF    B3LYP      MP2   CCSD(T)")
table = {}
for basis in BASES:
    t0 = time.time()
    e_hcn = energies(geo[("HCN", "6-31G(d)")], basis)
    e_hnc = energies(geo[("HNC", "6-31G(d)")], basis)
    table[basis] = (e_hcn, e_hnc)
    de = {m: (e_hnc[m] - e_hcn[m]) * HA_TO_KCAL for m in ["HF", "B3LYP", "MP2", "CCSD(T)"]}
    p(f"{basis:<10s} {e_hcn['nao']:6d}   {de['HF']:8.3f} {de['B3LYP']:8.3f} {de['MP2']:8.3f} {de['CCSD(T)']:8.3f}"
      f"   (wall {time.time() - t0:5.0f} s)")
p("")

p("[3] geometry level: CCSD(T)/cc-pVTZ single point on two sets of B3LYP structures")
e_hcn_t = energies(geo[("HCN", "cc-pVTZ")], "cc-pVTZ")
e_hnc_t = energies(geo[("HNC", "cc-pVTZ")], "cc-pVTZ")
de_small = (table["cc-pVTZ"][1]["CCSD(T)"] - table["cc-pVTZ"][0]["CCSD(T)"]) * HA_TO_KCAL
de_big = (e_hnc_t["CCSD(T)"] - e_hcn_t["CCSD(T)"]) * HA_TO_KCAL
p(f"  CCSD(T)/cc-pVTZ // B3LYP/6-31G(d): {de_small:8.3f}")
p(f"  CCSD(T)/cc-pVTZ // B3LYP/cc-pVTZ:  {de_big:8.3f}")
p(f"  difference:                         {de_big - de_small:8.3f}")
p("")

p("[4] CCSD(T) basis set extrapolation on the B3LYP/6-31G(d) structures")
X = {"cc-pVTZ": 3, "cc-pVQZ": 4}


def cbs_corr(ec3, ec4):
    return (4**3 * ec4 - 3**3 * ec3) / (4**3 - 3**3)


cbs = {}
for k, name in enumerate(["HCN", "HNC"]):
    ec3 = table["cc-pVTZ"][k]["corr_CCSD(T)"]
    ec4 = table["cc-pVQZ"][k]["corr_CCSD(T)"]
    cbs[name] = table["cc-pVQZ"][k]["HF"] + cbs_corr(ec3, ec4)
de_hf_q = (table["cc-pVQZ"][1]["HF"] - table["cc-pVQZ"][0]["HF"]) * HA_TO_KCAL
de_corr = {b: (table[b][1]["corr_CCSD(T)"] - table[b][0]["corr_CCSD(T)"]) * HA_TO_KCAL for b in BASES}
p(f"  HF part (cc-pVQZ):                  {de_hf_q:8.3f}")
p("  correlation part: " + "  ".join(f"{b} {de_corr[b]:7.3f}" for b in BASES))
de_cbs = (cbs["HNC"] - cbs["HCN"]) * HA_TO_KCAL
p(f"  CCSD(T)/CBS(T/Q) // B3LYP/6-31G(d): {de_cbs:8.3f}")
p("")
p(f"total wall time {time.time() - t_start:.0f} s (single thread)")
print("\n".join(lines))
