#!/usr/bin/env python3
"""[Fe(H2O)6]2+ (Fe(II), d6): high-spin (quintet) - low-spin (singlet) energy gap as a function of the
fraction of exact (HF) exchange in a one-parameter PBE-based hybrid (PySCF).

Evidence for the spin-state-energetics page.
Run without arguments:  python scripts/examples/spin_state_energetics_fe_aqua.py
Output -> python/expected/spin_state_energetics_fe_aqua.txt

Model and settings (all fixed by this script, not taken from experiment):
  * Geometry: idealized T_h octahedron, Fe at the origin, O on the +-x, +-y, +-z axes at Fe-O = 2.10 A
    (a model value chosen for this example, not an optimized structure). Each water keeps the geometry
    used elsewhere on the site (O-H 0.958 A, H-O-H 104.5 deg), its plane contains the Fe-O axis.
    Both spin states use the same geometry, so every gap below is a VERTICAL gap, not an adiabatic one.
    One extra pair of points at Fe-O = 2.00 A (a_x = 0.25) shows how the gap depends on the geometry.
  * Functional: E_xc = a_x E_x(HF) + (1 - a_x) E_x(PBE) + E_c(PBE), written for PySCF as
    "a*HF + (1-a)*PBE, PBE". a_x = 0 is PBE, a_x = 0.25 is PBE0. a_x = 0, 0.1, ..., 0.5.
  * Basis def2-SVP on all atoms, density fitting (def2-universal-jkfit), default DFT grid.
  * High spin: UKS, 2S+1 = 5 (t2g^4 eg^2). Low spin: RKS closed shell, 2S+1 = 1 (t2g^6).
  * Checks printed for every SCF: convergence, <S^2> (exact 6 for the quintet), and Mulliken populations
    of the Fe d functions split into t2g (dxy, dyz, dxz) and eg (dz2, dx2-y2), per spin.
Gas phase, no solvent, no dispersion correction, no zero-point or thermal corrections.
Single thread for reproducibility.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import time  # noqa: E402

import numpy as np  # noqa: E402
from pyscf import dft, gto, lib  # noqa: E402

lib.num_threads(1)

HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)
R_OH, HOH = 0.958, np.radians(104.5)
AX_LIST = (0.0, 0.1, 0.2, 0.3, 0.4, 0.5)
T2G = ("dxy", "dyz", "dxz")
EG = ("dz^2", "dx2-y2")


def hexaaqua(r_feo):
    atoms = [("Fe", (0.0, 0.0, 0.0))]
    for axis, plane in ((0, 1), (1, 2), (2, 0)):
        for sign in (1.0, -1.0):
            e = np.zeros(3)
            e[axis] = sign
            p = np.zeros(3)
            p[plane] = 1.0
            o = r_feo * e
            atoms.append(("O", tuple(o)))
            for s in (1.0, -1.0):
                atoms.append(("H", tuple(o + R_OH * (np.cos(HOH / 2) * e + s * np.sin(HOH / 2) * p))))
    return atoms


def build(r_feo, spin):
    return gto.M(atom=hexaaqua(r_feo), basis="def2-SVP", charge=2, spin=spin, verbose=0)


def run(mol, a_x, dm0=None):
    mf = (dft.UKS(mol) if mol.spin else dft.RKS(mol)).density_fit()
    mf.xc = f"{a_x:.2f}*HF + {1 - a_x:.2f}*PBE, PBE"
    mf.conv_tol = 1e-9
    mf.max_cycle = 200
    mf.kernel(dm0=dm0)
    return mf


def d_populations(mf):
    """Mulliken populations of Fe d functions: (alpha t2g, alpha eg, beta t2g, beta eg), and Fe spin density."""
    mol = mf.mol
    s = mf.get_ovlp()
    dm = mf.make_rdm1()
    if dm.ndim == 2:
        dm = np.array([dm / 2, dm / 2])
    labels = mol.ao_labels(fmt=False)
    fe = [i for i, lab in enumerate(labels) if lab[0] == 0]
    t2g = [i for i in fe if lab_d(labels[i]) in T2G]
    eg = [i for i in fe if lab_d(labels[i]) in EG]
    pops = []
    for d in dm:
        q = np.einsum("ij,ji->i", d, s)
        pops.append((q[t2g].sum(), q[eg].sum()))
    qa = np.einsum("ij,ji->i", dm[0], s)
    qb = np.einsum("ij,ji->i", dm[1], s)
    spin_fe = float((qa - qb)[fe].sum())
    return pops[0][0], pops[0][1], pops[1][0], pops[1][1], spin_fe


def lab_d(label):
    # label = (atom index, symbol, "3d" etc., "xy" etc.)
    return label[2][-1] + label[3] if label[2].endswith("d") else ""


def describe(tag, mf):
    at2, aeg, bt2, beg, spin_fe = d_populations(mf)
    s2 = mf.spin_square()[0] if mf.mol.spin else 0.0
    print(f"    {tag}: E = {mf.e_tot:.8f} Ha  converged = {mf.converged}  <S^2> = {s2:.4f}  "
          f"Fe d pop. alpha t2g/eg = {at2:.2f}/{aeg:.2f}, beta t2g/eg = {bt2:.2f}/{beg:.2f}, "
          f"Fe spin = {spin_fe:.2f}")


def main():
    t0 = time.time()
    print("[Fe(H2O)6]2+, Fe(II) d6, PySCF 2.15.1, def2-SVP, density fitting, gas phase")
    print("geometry: idealized T_h, Fe-O = 2.10 A (model value), water O-H 0.958 A, H-O-H 104.5 deg")
    print("functional: a_x*HF + (1-a_x)*PBE exchange + PBE correlation (a_x = 0: PBE, a_x = 0.25: PBE0)")
    print("HS = UKS quintet (t2g^4 eg^2), LS = RKS singlet (t2g^6); same geometry -> vertical gap")
    print("gap = E(LS) - E(HS); positive = high spin lower")
    print()

    hs_mol, ls_mol = build(2.10, 4), build(2.10, 0)
    results = {}
    # converge at PBE0 first, then walk up and down in a_x reusing the density as the initial guess
    order = [0.2, 0.1, 0.0]
    for label, mol in (("HS", hs_mol), ("LS", ls_mol)):
        mf0 = run(mol, 0.3)
        results[(label, 0.3)] = mf0
        dm = mf0.make_rdm1()
        for a in (0.4, 0.5):
            mf = run(mol, a, dm)
            results[(label, a)] = mf
            dm = mf.make_rdm1()
        dm = mf0.make_rdm1()
        for a in order:
            mf = run(mol, a, dm)
            results[(label, a)] = mf
            dm = mf.make_rdm1()

    print("a_x   E(HS)/Ha          E(LS)/Ha          gap/kcal/mol")
    gaps = []
    for a in AX_LIST:
        hs, ls = results[("HS", a)], results[("LS", a)]
        gap = (ls.e_tot - hs.e_tot) * HA_TO_KCAL
        gaps.append(gap)
        print(f"{a:4.2f}  {hs.e_tot:.8f}  {ls.e_tot:.8f}  {gap:9.2f}")
    slope = np.polyfit(AX_LIST, gaps, 1)
    resid = np.array(gaps) - np.polyval(slope, AX_LIST)
    print(f"linear fit: gap = {slope[1]:.2f} + {slope[0]:.2f} * a_x kcal/mol "
          f"(per 0.10 of a_x: {slope[0] / 10:.2f} kcal/mol, max |residual| = {np.abs(resid).max():.2f})")
    print()
    print("[state checks]")
    for a in AX_LIST:
        print(f"  a_x = {a:.2f}")
        describe("HS", results[("HS", a)])
        describe("LS", results[("LS", a)])

    print()
    print("[geometry dependence at a_x = 0.25 (PBE0)]")
    for r in (2.10, 2.00):
        hs = run(build(r, 4), 0.25, results[("HS", 0.2)].make_rdm1())
        ls = run(build(r, 0), 0.25, results[("LS", 0.2)].make_rdm1())
        print(f"  Fe-O = {r:.2f} A: E(HS) = {hs.e_tot:.8f}  E(LS) = {ls.e_tot:.8f}  "
              f"gap = {(ls.e_tot - hs.e_tot) * HA_TO_KCAL:.2f} kcal/mol  (converged {hs.converged}/{ls.converged}, "
              f"<S^2>(HS) = {hs.spin_square()[0]:.4f})")
        if r == 2.10:
            e21 = (hs.e_tot, ls.e_tot)
        else:
            print(f"  2.10 -> 2.00 A: E(HS) changes by {(hs.e_tot - e21[0]) * HA_TO_KCAL:+.2f} kcal/mol, "
                  f"E(LS) by {(ls.e_tot - e21[1]) * HA_TO_KCAL:+.2f} kcal/mol")
    print()
    print(f"wall time {time.time() - t0:.0f} s (single thread)")


if __name__ == "__main__":
    main()
