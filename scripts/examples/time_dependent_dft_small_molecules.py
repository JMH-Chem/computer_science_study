#!/usr/bin/env python3
"""Low-lying singlet excitations of H2O, H2CO and C2H4 by linear-response TDDFT (PySCF).

Evidence for the time-dependent-dft page.
Run without arguments:  python scripts/examples/time_dependent_dft_small_molecules.py
Output -> python/expected/time_dependent_dft_small_molecules.txt

Systems: H2O, H2CO, C2H4, all neutral closed-shell singlets (charge 0, spin 0).
Geometries: optimised in this script at RKS B3LYP/6-31G(d) (geomeTRIC, default criteria),
starting from idealised structures; the optimised coordinates are printed.
Excitations: aug-cc-pVDZ, functionals PBE, B3LYP, CAM-B3LYP, singlet excitations only,
full linear response (Casida, "RPA" in PySCF) and Tamm-Dancoff (TDA).
Comparison: EOM-EE-CCSD singlets in the same basis (a higher-level method, NOT an exact
reference; the basis lacks extra Rydberg functions).
Symmetry labels come from PySCF's own axis convention (B1/B2 depend on the plane choice).
Oscillator strength f = 2/3 * dE * |<0|r|n>|^2 (length gauge, a.u.).
Single thread.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import cc, dft, gto, lib, scf  # noqa: E402
from pyscf.data import nist  # noqa: E402
from pyscf.geomopt.geometric_solver import optimize  # noqa: E402
from pyscf.tdscf import rhf as td_rhf  # noqa: E402

lib.num_threads(1)
HA2EV = nist.HARTREE2EV
NSTATES = 6

START = {
    "H2O": "O 0 0 0.117; H 0 0.757 -0.467; H 0 -0.757 -0.467",
    "H2CO": "C 0 0 -0.53; O 0 0 0.68; H 0 0.94 -1.11; H 0 -0.94 -1.11",
    "C2H4": "C 0 0 0.667; C 0 0 -0.667; H 0 0.923 1.237; H 0 -0.923 1.237; "
            "H 0 0.923 -1.237; H 0 -0.923 -1.237",
}
FUNCTIONALS = ("PBE", "B3LYP", "CAM-B3LYP")


def optimise(name):
    mol = gto.M(atom=START[name], basis="6-31G(d)", charge=0, spin=0, verbose=0)
    mf = dft.RKS(mol, xc="B3LYP")
    mf.conv_tol = 1e-10
    mol_eq = optimize(mf, maxsteps=50)
    return mol_eq.atom_coords(unit="Angstrom"), [mol_eq.atom_symbol(i) for i in range(mol_eq.natm)]


def symmetrize(coords, symbols):
    """Average over the reflections x->-x, y->-y, z->-z that map the structure onto itself
    within 1e-3 A (removes optimiser noise of ~1e-5 A so that the full point group is found);
    the result is rounded to 1e-5 A and that rounded geometry is used and printed."""
    ops = [np.diag(d) for d in ((1, 1, 1), (-1, 1, 1), (1, -1, 1), (1, 1, -1), (-1, -1, 1),
                                (-1, 1, -1), (1, -1, -1), (-1, -1, -1))]
    images = []
    for op in ops:
        moved = coords @ op
        perm = []
        for i, r in enumerate(moved):
            d = np.linalg.norm(coords - r, axis=1)
            j = int(np.argmin(d))
            if d[j] > 1e-3 or symbols[j] != symbols[i]:
                break
            perm.append(j)
        else:
            img = np.empty_like(coords)
            img[perm] = moved
            images.append(img)
    return np.mean(images, axis=0)


def build(coords, symbols):
    coords = np.round(symmetrize(coords, symbols), 5) + 0.0
    atom = [(s, tuple(c)) for s, c in zip(symbols, coords)]
    return gto.M(atom=atom, unit="Angstrom", basis="aug-cc-pVDZ", charge=0, spin=0,
                 symmetry=True, verbose=0)


def dominant(td, x):
    """Largest single orbital pair i->a (1-based MO numbers) and its weight 2*|X_ia|^2."""
    x = np.asarray(x)
    nocc = x.shape[0]
    i, a = np.unravel_index(np.argmax(np.abs(x)), x.shape)
    return f"{i + 1}->{nocc + a + 1}", 2 * x[i, a] ** 2


def run_td(mf, tda):
    # extra roots help the Davidson solver; only NSTATES are reported. If one of the reported
    # roots is not converged, solve again with more roots.
    for extra in (3, 6, 10):
        td = mf.TDA() if tda else mf.TDDFT()
        td.nstates = NSTATES + extra
        td.singlet = True
        td.conv_tol = 1e-6
        td.max_cycle = 300
        td.kernel()
        if np.all(np.atleast_1d(td.converged)[:NSTATES]):
            break
    else:
        raise RuntimeError(f"TD{'A' if tda else 'DFT'} roots not converged: {td.converged}")
    f = td.oscillator_strength(gauge="length")
    xsym = td_rhf._get_x_sym_table(td)
    rows = []
    for k in range(NSTATES):
        x = td.xy[k][0]
        sym = td_rhf._analyze_wfnsym(td, xsym, x)
        pair, w = dominant(td, x)
        rows.append((td.e[k] * HA2EV, f[k], sym, pair, w))
    return rows


def main():
    print("TDDFT singlet excitations, aug-cc-pVDZ, geometries B3LYP/6-31G(d) (this script)")
    print(f"PySCF {__import__('pyscf').__version__}, single thread, nstates = {NSTATES}")
    for name in START:
        coords, symbols = optimise(name)
        print()
        print(f"===== {name} (charge 0, singlet) =====")
        print("optimised geometry / Angstrom:")
        for s, c in zip(symbols, coords):
            print(f"  {s:2s} {c[0]:10.5f} {c[1]:10.5f} {c[2]:10.5f}")
        mol = build(coords, symbols)
        print("symmetrised geometry used below / Angstrom:")
        for s, c in zip(symbols, np.round(symmetrize(coords, symbols), 5) + 0.0):
            print(f"  {s:2s} {c[0]:10.5f} {c[1]:10.5f} {c[2]:10.5f}")
        print(f"point group {mol.groupname}, basis functions {mol.nao_nr()}, "
              f"occupied MOs {mol.nelectron // 2}")
        for xc in FUNCTIONALS:
            mf = dft.RKS(mol, xc=xc)
            mf.conv_tol = 1e-10
            mf.kernel()
            homo = mf.mo_energy[mol.nelectron // 2 - 1] * HA2EV
            lumo = mf.mo_energy[mol.nelectron // 2] * HA2EV
            print(f"-- {xc}: -eps_HOMO = {-homo:.3f} eV, eps_LUMO - eps_HOMO = {lumo - homo:.3f} eV")
            full = run_td(mf, tda=False)
            tda = run_td(mf, tda=True)
            print("   state  irrep  E_full/eV   f_full    E_TDA/eV   f_TDA    main i->a (weight, full)")
            for k in range(NSTATES):
                e, f, sym, pair, w = full[k]
                et, ft = tda[k][0], tda[k][1]
                print(f"   S{k + 1}     {sym:5s} {e:9.3f}  {f:8.4f}  {et:9.3f}  {ft:8.4f}   {pair} ({w:.2f})")
        mf = scf.RHF(mol)
        mf.conv_tol = 1e-10
        mf.kernel()
        mycc = cc.RCCSD(mf)
        mycc.conv_tol = 1e-8
        mycc.kernel()
        e_eom, _ = mycc.eomee_ccsd_singlet(nroots=NSTATES)
        print("-- EOM-CCSD singlets (same basis, lowest roots; no symmetry labels): "
              + ", ".join(f"{e * HA2EV:.3f}" for e in np.atleast_1d(e_eom)) + " eV")


if __name__ == "__main__":
    main()
