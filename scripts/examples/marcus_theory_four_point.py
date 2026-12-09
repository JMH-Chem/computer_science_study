#!/usr/bin/env python3
"""Inner-sphere reorganization energy of the self-exchange C2H4 + C2H4(+) by the four-point method (PySCF).

Evidence for the marcus-theory page.
Run without arguments:  python scripts/examples/marcus_theory_four_point.py
Output -> python/expected/marcus_theory_four_point.txt

Method: B3LYP/6-31G(d), gas phase. Neutral ethylene: charge 0, singlet, RKS. Ethylene radical cation:
charge +1, doublet (2S = 1), UKS. Both structures optimized with geomeTRIC from a starting structure built
here (C=C 1.33 A, C-H 1.08 A, H-C-H 117 deg; the cation start is twisted by 15 deg about C=C so that
it may relax to a twisted structure). Four single points:
  lambda_1 = E(+ at neutral geometry) - E(+ at cation geometry)
  lambda_2 = E(0 at cation geometry)  - E(0 at neutral geometry)
  lambda_i = lambda_1 + lambda_2
Checks added after review:
  (a) analytic UKS Hessian of the optimized (twisted) cation: harmonic frequencies (all real = minimum);
  (b) cation optimized from the planar start (twist 0): stays planar (a stationary point by symmetry);
      its energy relative to the twisted minimum, and the neutral energy at that planar cation
      geometry, which splits lambda_2 into a C=C-stretch part (planar cation geometry) and a twist part.
Single thread, small molecule: a few minutes at most.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import contextlib  # noqa: E402
import io  # noqa: E402
import logging  # noqa: E402

import numpy as np  # noqa: E402
from pyscf import dft, gto, lib  # noqa: E402
from pyscf.geomopt.geometric_solver import kernel as geometric_kernel  # noqa: E402
from pyscf.hessian import thermo  # noqa: E402

lib.num_threads(1)
HA_TO_KCAL = 627.5094740631
HA_TO_EV = 27.211386245988  # CODATA 2018
BASIS, XC = "6-31G(d)", "B3LYP"


def start_xyz(twist_deg):
    cc, ch, hch = 1.33, 1.08, np.radians(117.0)
    atoms = []
    for sign, c in ((-1, "C1"), (1, "C2")):
        x0 = sign * cc / 2
        tw = np.radians(twist_deg / 2) * sign
        for s in (1, -1):
            ang = s * hch / 2
            dx, r = sign * ch * np.cos(ang), ch * np.sin(ang)
            atoms.append(("H", (x0 + dx, r * np.cos(tw), r * np.sin(tw))))
        atoms.append(("C", (x0, 0.0, 0.0)))
    return atoms


def mol_of(atoms, charge, spin, unit="Angstrom"):
    return gto.M(atom=atoms, basis=BASIS, charge=charge, spin=spin, unit=unit, verbose=0, symmetry=False)


def energy(mol):
    mf = dft.RKS(mol) if mol.spin == 0 else dft.UKS(mol)
    mf.xc = XC
    mf.conv_tol = 1e-10
    mf.grids.level = 4
    e = mf.kernel()
    assert mf.converged
    return e, mf


def opt(atoms, charge, spin):
    _, mf = energy(mol_of(atoms, charge, spin))
    logging.disable(logging.CRITICAL)  # geomeTRIC progress log is not part of the output
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        conv, mol_eq = geometric_kernel(mf, maxsteps=100)
    logging.disable(logging.NOTSET)
    assert conv
    return mol_eq


def describe(mol):
    xyz = mol.atom_coords(unit="Angstrom")
    c = [i for i in range(mol.natm) if mol.atom_symbol(i) == "C"]
    h = [i for i in range(mol.natm) if mol.atom_symbol(i) == "H"]
    rcc = np.linalg.norm(xyz[c[0]] - xyz[c[1]])
    # twist: angle between the two CH2 planes (normals)
    n1 = np.cross(xyz[h[0]] - xyz[c[0]], xyz[h[1]] - xyz[c[0]])
    n2 = np.cross(xyz[h[2]] - xyz[c[1]], xyz[h[3]] - xyz[c[1]])
    tw = np.degrees(np.arccos(abs(n1 @ n2) / np.linalg.norm(n1) / np.linalg.norm(n2)))
    return f"C=C {rcc:.4f} A, CH2 twist {tw:.1f} deg"


def main():
    print(f"C2H4 / C2H4(+) self-exchange, {XC}/{BASIS}, gas phase, PySCF {__import__('pyscf').__version__}")
    neu = opt(start_xyz(0.0), 0, 0)
    cat = opt(start_xyz(15.0), 1, 1)
    print(f"neutral (charge 0, singlet) optimized: {describe(neu)}")
    print(f"cation (charge +1, doublet) optimized: {describe(cat)}")
    geo = {"neutral geometry": neu.atom_coords(unit="Bohr"), "cation geometry": cat.atom_coords(unit="Bohr")}
    syms = [neu.atom_symbol(i) for i in range(neu.natm)]
    E = {}
    for gname, xyz in geo.items():
        atoms = [(s, tuple(p)) for s, p in zip(syms, xyz)]
        for q, s, lab in ((0, 0, "neutral"), (1, 1, "cation")):
            e, mf = energy(mol_of(atoms, q, s, unit="Bohr"))
            extra = f"  <S^2> = {mf.spin_square()[0]:.4f}" if s else ""
            E[(lab, gname)] = e
            print(f"  E({lab:7} at {gname:16}) = {e:.8f} Ha{extra}")
    l1 = E[("cation", "neutral geometry")] - E[("cation", "cation geometry")]
    l2 = E[("neutral", "cation geometry")] - E[("neutral", "neutral geometry")]
    for name, v in (("lambda_1 (cation relaxes)", l1), ("lambda_2 (neutral relaxes)", l2),
                    ("lambda_i = lambda_1 + lambda_2", l1 + l2)):
        print(f"{name:32} {v * HA_TO_KCAL:8.3f} kcal/mol  {v * HA_TO_EV:7.4f} eV")
    ip = E[("cation", "cation geometry")] - E[("neutral", "neutral geometry")]
    print(f"adiabatic ionization energy (for reference) {ip * HA_TO_EV:.4f} eV")

    # (a) harmonic frequencies of the twisted cation
    _, mfc = energy(mol_of([(s_, tuple(p)) for s_, p in zip(syms, geo["cation geometry"])], 1, 1, unit="Bohr"))
    hess = mfc.Hessian().kernel()
    freq = np.asarray(thermo.harmonic_analysis(mfc.mol, hess)["freq_wavenumber"], dtype=complex)
    n_imag = int(np.sum(np.abs(freq.imag) > 1e-6))
    real = np.sort(freq.real[np.abs(freq.imag) < 1e-6])
    print(f"twisted cation frequencies: {len(real)} real, {n_imag} imaginary; lowest {real[0]:.1f} cm-1")

    # (b) cation optimized from the planar start
    cat_pl = opt(start_xyz(0.0), 1, 1)
    print(f"cation optimized from planar start: {describe(cat_pl)}")
    atoms_pl = [(s_, tuple(p)) for s_, p in zip(syms, cat_pl.atom_coords(unit="Bohr"))]
    e_cpl, _ = energy(mol_of(atoms_pl, 1, 1, unit="Bohr"))
    e_npl, _ = energy(mol_of(atoms_pl, 0, 0, unit="Bohr"))
    d_cat = e_cpl - E[("cation", "cation geometry")]
    print(f"  E(cation, planar) - E(cation, twisted) = {d_cat * HA_TO_KCAL:.3f} kcal/mol")
    st = e_npl - E[("neutral", "neutral geometry")]
    tw = E[("neutral", "cation geometry")] - e_npl
    print(f"  lambda_2 split: neutral at planar cation geometry {st * HA_TO_KCAL:.3f} kcal/mol (stretch part)"
          f" + planar -> twisted {tw * HA_TO_KCAL:.3f} kcal/mol (twist part) = {(st + tw) * HA_TO_KCAL:.3f}")


if __name__ == "__main__":
    main()
