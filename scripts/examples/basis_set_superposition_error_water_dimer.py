#!/usr/bin/env python3
"""Water dimer: counterpoise (CP) correction and basis-set extrapolation of the interaction energy (PySCF).

Evidence for the basis-set-superposition-error page.
Run without arguments:  python scripts/examples/basis_set_superposition_error_water_dimer.py
Output -> python/expected/basis_set_superposition_error_water_dimer.txt

Geometry: the MP2/aug-cc-pVDZ structure printed in python/expected/noncovalent_water_dimer.txt
(scripts/examples/noncovalent_water_dimer.py), copied here to 6 decimals. Monomers frozen at the dimer geometry.

For each basis (cc-pVDZ, cc-pVTZ, cc-pVQZ, aug-cc-pVDZ, aug-cc-pVTZ):
    dE(raw) = E_AB(AB basis) - E_A(A basis)  - E_B(B basis)
    dE(CP)  = E_AB(AB basis) - E_A(AB basis) - E_B(AB basis)        (ghost atoms)
    BSSE    = dE(raw) - dE(CP)
  RHF and frozen-core MP2 (O 1s not correlated), conventional integrals (no density fitting).
  The MP2 interaction energy is split into its HF part and its correlation part.

Extrapolation (applied to interaction energies; the two-point formula is linear in the energies, so this is the
same as extrapolating every total energy and then subtracting):
  * correlation part: E_X = E_CBS + A X^-3, two points X and Y = X + 1
        E_CBS = (X^3 E_X - Y^3 E_Y) / (X^3 - Y^3)
    (Helgaker, Klopper, Koch & Noga, J. Chem. Phys. 106, 9639 (1997);
     Halkier, Helgaker, Jorgensen, Klopper, Koch, Olsen & Wilson, Chem. Phys. Lett. 286, 243 (1998))
  * HF part: the value of the largest basis, and as a check a three-point fit E_X = E_CBS + B exp(-C X)
    to the total energies of D, T, Q (an empirical form; equally spaced X gives
    E_CBS = (E_D E_Q - E_T^2) / (E_D + E_Q - 2 E_T)).
  * The X^-3 formula applied to the HF part as well (the X^-3 form is meant for the correlation part), to show what that does.
Also: CCSD(T) - MP2 (CP, frozen core) at aug-cc-pVDZ, the usual "higher-order correction" in a small basis,
and all-electron MP2/aug-cc-pVDZ to connect with python/expected/noncovalent_water_dimer.txt.
All interaction energies in kcal/mol. Single thread for reproducibility.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import time  # noqa: E402

from pyscf import cc, gto, lib, mp, scf  # noqa: E402

lib.num_threads(1)
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)

ATOMS = [  # python/expected/noncovalent_water_dimer.txt (MP2/aug-cc-pVDZ optimized, Angstrom)
    ("O", (0.038409, -0.017374, 0.000000)),
    ("H", (1.005370, 0.085433, -0.000000)),
    ("H", (-0.297163, 0.886704, 0.000000)),
    ("O", (2.949312, 0.002384, -0.000000)),
    ("H", (3.272509, -0.495267, 0.762444)),
    ("H", (3.272509, -0.495267, -0.762444)),
]
A, B = (0, 1, 2), (3, 4, 5)
BASES = (("cc-pVDZ", 2), ("cc-pVTZ", 3), ("cc-pVQZ", 4), ("aug-cc-pVDZ", 2), ("aug-cc-pVTZ", 3))


def build(basis, keep, ghost=()):
    spec = []
    for i, (el, (x, y, z)) in enumerate(ATOMS):
        if i in ghost:
            spec.append(f"ghost-{el} {x} {y} {z}")
        elif i in keep:
            spec.append(f"{el} {x} {y} {z}")
    return gto.M(atom="; ".join(spec), basis=basis, verbose=0, max_memory=8000)


def energies(mol, n_core, do_cc=False, frozen=True):
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    mf.kernel()
    assert mf.converged
    pt = mp.MP2(mf)
    if frozen:
        pt.frozen = n_core
    pt.kernel()
    out = {"HF": mf.e_tot, "corr": pt.e_corr, "nao": mol.nao}
    if do_cc:
        mycc = cc.CCSD(mf)
        mycc.frozen = n_core
        mycc.conv_tol = 1e-9
        mycc.kernel()
        out["ccsd_t_corr"] = mycc.e_corr + mycc.ccsd_t()
    return out


def interaction(basis, do_cc=False, frozen=True):
    """Return dict of (raw, cp) interaction energies in kcal/mol for HF, corr (MP2), and optionally CCSD(T) corr."""
    ab = energies(build(basis, A + B), 2, do_cc, frozen)
    a = energies(build(basis, A), 1, do_cc, frozen)
    b = energies(build(basis, B), 1, do_cc, frozen)
    a_cp = energies(build(basis, A, ghost=B), 1, do_cc, frozen)
    b_cp = energies(build(basis, B, ghost=A), 1, do_cc, frozen)
    keys = ["HF", "corr"] + (["ccsd_t_corr"] if do_cc else [])
    res = {"nao": ab["nao"], "totals": {"AB": ab, "A_cp": a_cp, "B_cp": b_cp}}
    for k in keys:
        raw = (ab[k] - a[k] - b[k]) * HA_TO_KCAL
        cp = (ab[k] - a_cp[k] - b_cp[k]) * HA_TO_KCAL
        res[k] = (raw, cp)
    return res


def x3(e_x, e_y, x, y):
    return (x ** 3 * e_x - y ** 3 * e_y) / (x ** 3 - y ** 3)


def expo3(e2, e3, e4):
    return (e2 * e4 - e3 ** 2) / (e2 + e4 - 2 * e3)


def main():
    t0 = time.time()
    print(f"water dimer, PySCF {__import__('pyscf').__version__}, geometry of python/expected/noncovalent_water_dimer.txt")
    print("RHF and frozen-core MP2, conventional integrals; interaction energies in kcal/mol")
    print()
    print(f"{'basis':12} {'n_AO':>4}  {'HF raw':>7} {'HF CP':>7} {'BSSE':>6}  "
          f"{'corr raw':>8} {'corr CP':>7} {'BSSE':>6}  {'MP2 raw':>7} {'MP2 CP':>7} {'BSSE':>6}")
    data = {}
    for basis, x in BASES:
        r = interaction(basis)
        data[basis] = r
        hf, co = r["HF"], r["corr"]
        mp2 = (hf[0] + co[0], hf[1] + co[1])
        print(f"{basis:12} {r['nao']:4d}  {hf[0]:7.3f} {hf[1]:7.3f} {hf[0] - hf[1]:6.3f}  "
              f"{co[0]:8.3f} {co[1]:7.3f} {co[0] - co[1]:6.3f}  {mp2[0]:7.3f} {mp2[1]:7.3f} {mp2[0] - mp2[1]:6.3f}")
    print("(BSSE = raw - CP; n_AO = basis functions of the dimer)")
    print()

    print("[two-point X^-3 extrapolation of the correlation part, MP2]")
    print(f"{'pair':22} {'corr raw':>8} {'corr CP':>8}   {'HF used (CP)':>12}   {'MP2/CBS raw':>11} {'MP2/CBS CP':>10}")
    combos = (("cc-pVDZ", "cc-pVTZ", 2, 3, "cc-pVTZ"),
              ("cc-pVTZ", "cc-pVQZ", 3, 4, "cc-pVQZ"),
              ("aug-cc-pVDZ", "aug-cc-pVTZ", 2, 3, "aug-cc-pVTZ"))
    cbs = {}
    for bx, by, x, y, bhf in combos:
        c_raw = x3(data[bx]["corr"][0], data[by]["corr"][0], x, y)
        c_cp = x3(data[bx]["corr"][1], data[by]["corr"][1], x, y)
        hf_raw, hf_cp = data[bhf]["HF"]
        name = f"{bx}/{by}"
        cbs[name] = (hf_raw + c_raw, hf_cp + c_cp)
        print(f"{name:22} {c_raw:8.3f} {c_cp:8.3f}   {hf_cp:12.3f}   {hf_raw + c_raw:11.3f} {hf_cp + c_cp:10.3f}")
    print("(HF part = the larger basis of the pair, not extrapolated)")
    print()

    print("[HF part: convergence and three-point exponential fit, cc-pVXZ, CP]")
    hfs = [data[b]["HF"][1] for b in ("cc-pVDZ", "cc-pVTZ", "cc-pVQZ")]
    print(f"  dE_HF(CP): D {hfs[0]:.3f}, T {hfs[1]:.3f}, Q {hfs[2]:.3f}; "
          f"changes D->T {hfs[1] - hfs[0]:+.3f}, T->Q {hfs[2] - hfs[1]:+.3f}")
    tot = {}
    for part in ("AB", "A_cp", "B_cp"):
        e = [data[b]["totals"][part]["HF"] for b in ("cc-pVDZ", "cc-pVTZ", "cc-pVQZ")]
        tot[part] = expo3(*e)
    hf_exp = (tot["AB"] - tot["A_cp"] - tot["B_cp"]) * HA_TO_KCAL
    e_ab = [data[b]["totals"]["AB"]["HF"] for b in ("cc-pVDZ", "cc-pVTZ", "cc-pVQZ")]
    print(f"  E_HF(dimer)/Ha: D {e_ab[0]:.8f}, T {e_ab[1]:.8f}, Q {e_ab[2]:.8f}, exp. fit CBS {tot['AB']:.8f}")
    print(f"  dE_HF(CP) from the exponential fit of the total energies: {hf_exp:.3f}")
    print(f"  dE_HF(CP) with the X^-3 formula on T/Q (the X^-3 form is meant for the correlation part): {x3(hfs[1], hfs[2], 3, 4):.3f}")
    print()

    print("[CCSD(T) - MP2 at aug-cc-pVDZ, frozen core]")
    rc = interaction("aug-cc-pVDZ", do_cc=True)
    d_raw = rc["ccsd_t_corr"][0] - rc["corr"][0]
    d_cp = rc["ccsd_t_corr"][1] - rc["corr"][1]
    print(f"  CCSD(T) raw {rc['HF'][0] + rc['ccsd_t_corr'][0]:.3f}, CP {rc['HF'][1] + rc['ccsd_t_corr'][1]:.3f}; "
          f"correction CCSD(T) - MP2: raw {d_raw:+.3f}, CP {d_cp:+.3f}")
    for name in ("cc-pVTZ/cc-pVQZ", "aug-cc-pVDZ/aug-cc-pVTZ"):
        print(f"  MP2/CBS({name}) + [CCSD(T) - MP2]/aug-cc-pVDZ, CP: {cbs[name][1] + d_cp:.3f}")
    print()

    print("[link to python/expected/noncovalent_water_dimer.txt: all-electron MP2/aug-cc-pVDZ]")
    ra = interaction("aug-cc-pVDZ", frozen=False)
    print(f"  all-electron MP2: raw {ra['HF'][0] + ra['corr'][0]:.3f}, CP {ra['HF'][1] + ra['corr'][1]:.3f}  "
          f"(frozen core above: raw {data['aug-cc-pVDZ']['HF'][0] + data['aug-cc-pVDZ']['corr'][0]:.3f}, "
          f"CP {data['aug-cc-pVDZ']['HF'][1] + data['aug-cc-pVDZ']['corr'][1]:.3f})")
    print()
    print(f"wall time {time.time() - t0:.0f} s (single thread)")


if __name__ == "__main__":
    main()
