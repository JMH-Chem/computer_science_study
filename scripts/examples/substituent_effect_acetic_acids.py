#!/usr/bin/env python3
"""Substituent effects on the gas-phase and continuum-water deprotonation of X-CH2-COOH (PySCF).

Evidence for the substituent-effect page.
Run without arguments:  python scripts/examples/substituent_effect_acetic_acids.py
Output -> python/expected/substituent_effect_acetic_acids.txt   (about 25 min CPU, single thread)

Level: B3LYP/6-31+G(d), grid level 3, density fitting (RI-JK, PySCF default auxiliary basis), closed shell,
acid HA charge 0, anion A- charge -1. Same functional/basis as scripts/examples/acid_base_chemistry_deprotonation.py
(that script has no density fitting; for acetic acid the two give the same dE to 0.01 kcal/mol).
Geometries: rough hand-written Cartesian starts, optimized in the gas phase with geomeTRIC.
  X = F, Cl, CN: two in-plane starts for the acid (X on the C=O side, "syn", or on the O-H side, "anti");
  the lower optimized one is used. The anion gets one start. X = CH2Cl (3-chloropropanoic acid): one start,
  Cl anti to the carboxyl carbon. No systematic conformer search.
dE_deprot = E(A-) - E(HA): electronic energy only (no ZPE, thermal or entropy terms) -> not a pKa.
ddE = dE_deprot(X) - dE_deprot(H) = energy of  X-CH2COOH + CH3COO-  ->  X-CH2COO- + CH3COOH  (proton exchange).
Water: IEF-PCM (eps 78.3553, PySCF default radii) single points at the gas-phase geometries; electrostatic
term only, no cavity/dispersion term, no re-optimization. Only differences between substituents are meant.
"""
import os
import shutil
import sys
import tempfile

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np  # noqa: E402
from pyscf import dft, gto, lib  # noqa: E402
from pyscf.geomopt import geometric_solver  # noqa: E402

lib.num_threads(1)
BASIS = "6-31+G(d)"
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
BOHR_TO_ANG = 0.529177210903  # src/lib/units.ts
RT_LN10 = 1.364  # kcal/mol at 298.15 K, python/expected/acid_base_chemistry_pka.txt


def rks(mol, pcm=False):
    mf = dft.RKS(mol).density_fit()
    mf.xc = "b3lyp"
    mf.grids.level = 3
    mf.conv_tol = 1e-10
    if pcm:
        mf = mf.PCM()
        mf.with_solvent.method = "IEF-PCM"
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


def relax(atoms, charge):
    mol = gto.M(atom=atoms, basis=BASIS, charge=charge, verbose=0)
    conv, mol_eq = quiet_optimize(rks(mol))
    if not conv:
        raise RuntimeError("geometry optimization did not converge")
    mf = rks(mol_eq)
    e = mf.kernel()
    return mol_eq, e


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


# Carboxyl part and alpha carbon (Angstrom); the acidic H is always the FIRST atom.
HEAD = [("H", 3.05, -1.0, 0.0), ("O", 2.1, -1.15, 0.0), ("C", 1.5, 0.0, 0.0), ("O", 2.1, 1.05, 0.0),
        ("C", 0.0, 0.0, 0.0)]
SYN_SITE, SYN_OOP = (-0.37, 1.02, 0.0), [(-0.37, -0.51, 0.89), (-0.37, -0.51, -0.89)]
ANTI_SITE, ANTI_OOP = (-0.37, -1.02, 0.0), [(-0.37, 0.51, 0.89), (-0.37, 0.51, -0.89)]


def substituent_atoms(x, u):
    """Atoms of group X bonded to the alpha carbon at the origin along unit vector u."""
    if x == "H":
        return [("H", *(1.09 * u))]
    if x == "F":
        return [("F", *(1.38 * u))]
    if x == "Cl":
        return [("Cl", *(1.79 * u))]
    if x == "CN":
        return [("C", *(1.46 * u)), ("N", *(2.62 * u))]
    if x == "CH2Cl":
        c2 = 1.53 * u
        back = unit(np.array([0.0, 0.0, 0.0]) - np.array([1.5, 0.0, 0.0]))  # alpha C -> away from carboxyl C
        v = unit(back - (back @ u) * u)
        w = np.cross(u, v)
        out = [("C", *c2)]
        for k, phi in enumerate((0.0, 2 * np.pi / 3, -2 * np.pi / 3)):
            d = 0.3338 * u + 0.9426 * (np.cos(phi) * v + np.sin(phi) * w)
            out.append(("Cl", *(c2 + 1.79 * d)) if k == 0 else ("H", *(c2 + 1.09 * d)))
        return out
    raise ValueError(x)


def build(x, conf):
    site, oop = (SYN_SITE, SYN_OOP) if conf == "syn" else (ANTI_SITE, ANTI_OOP)
    u = unit(site)
    return HEAD + substituent_atoms(x, u) + [("H", *p) for p in oop]


def dihedral(p0, p1, p2, p3):
    b0, b1, b2 = p0 - p1, p2 - p1, p3 - p2
    b1 = b1 / np.linalg.norm(b1)
    v = b0 - (b0 @ b1) * b1
    w = b2 - (b2 @ b1) * b1
    return float(np.degrees(np.arctan2(np.cross(b1, v) @ w, v @ w)))


SERIES = [("H", "CH3COOH", ["syn"]), ("F", "FCH2COOH", ["syn", "anti"]), ("Cl", "ClCH2COOH", ["syn", "anti"]),
          ("CN", "NCCH2COOH", ["syn", "anti"]), ("CH2Cl", "ClCH2CH2COOH", ["anti"])]


def main():
    print(f"B3LYP/{BASIS} (density fitting), PySCF {__import__('pyscf').__version__}, closed shell; "
          "HA charge 0, A- charge -1; gas-phase geometries optimized with geomeTRIC")
    print("dE = E(A-) - E(HA), electronic only (no ZPE, no thermal, no entropy); water = IEF-PCM single point "
          "at the gas geometry")
    print()
    print("[acid conformers]  dihedral X-C-C=O of the optimized acid (first atom of X)")
    rows = []
    for x, name, confs in SERIES:
        best = None
        for conf in confs:
            mol, e = relax(build(x, conf), 0)
            c = mol.atom_coords() * BOHR_TO_ANG
            dih = dihedral(c[5], c[4], c[2], c[3])
            print(f"  {name:<14}{conf:<6} E = {e:14.6f} Ha   X-C-C=O = {dih:7.1f} deg")
            if best is None or e < best[1]:
                best = (mol, e, conf)
        if len(confs) > 1:
            print(f"    -> lower: {best[2]}")
        mol_b, e_b = relax(build(x, best[2])[1:], -1)
        e_pa = rks(best[0], pcm=True).kernel()
        e_pb = rks(mol_b, pcm=True).kernel()
        rows.append((name, best[1], e_b, (e_b - best[1]) * HA_TO_KCAL, (e_pb - e_pa) * HA_TO_KCAL))
    print()
    ref_g, ref_w = rows[0][3], rows[0][4]
    print(f"{'acid HA':<14}{'E(HA)/Ha':>14}{'E(A-)/Ha':>14}{'dE gas':>9}{'ddE gas':>9}{'dE PCM':>9}{'ddE PCM':>9}"
          "   (kcal/mol)")
    g, w = [], []
    for name, ea, eb, dg, dw in rows:
        print(f"{name:<14}{ea:14.6f}{eb:14.6f}{dg:9.1f}{dg - ref_g:9.1f}{dw:9.1f}{dw - ref_w:9.1f}")
        g.append(dg - ref_g)
        w.append(dw - ref_w)
    g, w = np.array(g), np.array(w)
    slope = float(g @ w / (g @ g))
    r = float(np.corrcoef(g, w)[0, 1])
    print()
    print(f"least-squares line through the origin: ddE(PCM) = {slope:.3f} x ddE(gas),  correlation r = {r:.3f}")
    print(f"ddE / (RT ln 10) with RT ln 10 = {RT_LN10} kcal/mol (only if ZPE/thermal terms cancel):")
    print("  " + ",  ".join(f"{n} gas {a / RT_LN10:+.1f} / PCM {b / RT_LN10:+.1f}" for (n, *_), a, b in zip(rows, g, w)))


if __name__ == "__main__":
    main()
