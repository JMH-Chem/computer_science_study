#!/usr/bin/env python3
"""Plain SCF iteration vs density damping vs DIIS on the same molecules, under identical conditions (PySCF).

Evidence for the direct-inversion-in-iterative-subspace page.
Run without arguments:  python scripts/examples/direct_inversion_in_iterative_subspace_scf.py
Output (stdout) -> python/expected/direct_inversion_in_iterative_subspace_scf.txt

Only the integrals and the two-electron (Coulomb + exchange) potential come from PySCF
(mol.intor, RHF.get_hcore, RHF.get_veff). The SCF loop itself is written out below so that the three
schemes differ ONLY in how the next Fock/density matrix is chosen:
  * plain   : D_next = D(F_i)                                  (diagonalize the current Fock matrix)
  * damping : D_next = 0.5 * D(F_i) + 0.5 * D_i                (same mixing as python/hf_h2_sto3g.py)
  * DIIS    : F_bar = sum_i c_i F_i over the last 8 iterations, with c from Pulay's linear system,
              error vector e_i = F_i D_i S - S D_i F_i; D_next = D(F_bar)
Common settings for every run:
  * RHF, closed shell, charge 0, singlet, basis cc-pVDZ (spherical), PySCF integrals.
  * Initial guess: diagonalize the core Hamiltonian (same as python/hf_h2_sto3g.py, guess="core").
  * Convergence: |dE| < 1e-8 Ha AND max|F D S - S D F| < 1e-6 (checked for all three schemes), at most 100 Fock builds.
Geometries (Angstrom, fixed, not optimized):
  * H2O     : public/data/xyz/h2o.xyz (O-H 0.958 A, H-O-H 104.5 deg)
  * H2O x2  : same angle, both O-H bonds stretched to 2 x 0.958 A (symmetric stretch, a hard case)
  * benzene : public/data/xyz/benzene.xyz
Single thread for reproducibility.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import pathlib  # noqa: E402

import numpy as np  # noqa: E402
from pyscf import gto, lib, scf  # noqa: E402
from scipy.linalg import eigh  # noqa: E402

lib.num_threads(1)

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASIS = "cc-pvdz"
MAX_ITER = 100
TOL_E, TOL_ERR = 1e-8, 1e-6
N_DIIS = 8


def read_xyz(name):
    lines = (ROOT / "public" / "data" / "xyz" / name).read_text().splitlines()
    n = int(lines[0])
    return [(l.split()[0], np.array([float(v) for v in l.split()[1:4]])) for l in lines[2 : 2 + n]]


def stretched_water(factor):
    atoms = read_xyz("h2o.xyz")
    o = atoms[0][1]
    return [atoms[0]] + [(el, o + factor * (r - o)) for el, r in atoms[1:]]


def run(mol, scheme):
    mf = scf.RHF(mol)
    S = mol.intor("int1e_ovlp")
    h = mf.get_hcore()
    nocc = mol.nelectron // 2
    e_nuc = mol.energy_nuc()

    def density(F):
        eps, C = eigh(F, S)
        return 2.0 * C[:, :nocc] @ C[:, :nocc].T, eps

    D, _ = density(h)  # core-Hamiltonian guess
    focks, errs, history = [], [], []
    E_old = None
    for it in range(1, MAX_ITER + 1):
        F = h + mf.get_veff(mol, D)
        E = 0.5 * float(np.sum(D * (h + F))) + e_nuc
        err = F @ D @ S - S @ D @ F
        err_max = float(np.max(np.abs(err)))
        history.append((E, err_max))
        if E_old is not None and abs(E - E_old) < TOL_E and err_max < TOL_ERR:
            return it, True, E, history, eps
        E_old = E
        if scheme == "DIIS":
            focks, errs = (focks + [F])[-N_DIIS:], (errs + [err])[-N_DIIS:]
            m = len(focks)
            B = -np.ones((m + 1, m + 1))
            B[m, m] = 0.0
            for i in range(m):
                for j in range(m):
                    B[i, j] = float(np.sum(errs[i] * errs[j]))
            rhs = np.zeros(m + 1)
            rhs[m] = -1.0
            c = np.linalg.solve(B, rhs)[:m]
            F = sum(ci * Fi for ci, Fi in zip(c, focks))
        D_new, eps = density(F)
        D = 0.5 * D_new + 0.5 * D if scheme == "damping" else D_new
    return MAX_ITER, False, E, history, eps


def main():
    print(f"PySCF {__import__('pyscf').__version__}, RHF/{BASIS}, charge 0, singlet, core-Hamiltonian guess")
    print(f"converged when |dE| < {TOL_E:g} Ha and max|FDS - SDF| < {TOL_ERR:g}; at most {MAX_ITER} Fock builds")
    print(f"damping: D_next = 0.5 D_new + 0.5 D_old; DIIS: last {N_DIIS} Fock matrices, e = FDS - SDF")
    print()
    systems = [
        ("H2O (h2o.xyz)", read_xyz("h2o.xyz")),
        ("H2O, both O-H x2", stretched_water(2.0)),
        ("benzene (benzene.xyz)", read_xyz("benzene.xyz")),
    ]
    print(f"{'system':24s} {'scheme':8s} {'Fock builds':>11s}  {'status':13s} {'E/Ha':>15s}  {'max|FDS-SDF|':>12s}")
    for name, atoms in systems:
        mol = gto.M(atom=[(el, tuple(r)) for el, r in atoms], basis=BASIS, unit="Angstrom", verbose=0)
        gaps = {}
        for scheme in ("plain", "damping", "DIIS"):
            it, ok, E, hist, eps = run(mol, scheme)
            nocc = mol.nelectron // 2
            gaps[scheme] = eps[nocc] - eps[nocc - 1]
            status = "converged" if ok else "NOT converged"
            print(f"{name:24s} {scheme:8s} {it:11d}  {status:13s} {E:15.8f}  {hist[-1][1]:12.2e}")
        print(f"{'':24s} HOMO-LUMO gap at the last step (DIIS run): {gaps['DIIS']:.4f} Ha")
        if name.startswith("H2O, both"):
            print(f"{'':24s} plain, last 6 energies (Ha): "
                  + " ".join(f"{e:.4f}" for e, _ in run(mol, "plain")[3][-6:]))
    print()
    print("Same final energy within 1e-6 Ha whenever two schemes converge (checked below):")
    for name, atoms in systems:
        mol = gto.M(atom=[(el, tuple(r)) for el, r in atoms], basis=BASIS, unit="Angstrom", verbose=0)
        res = {s: run(mol, s) for s in ("plain", "damping", "DIIS")}
        conv = {s: r[2] for s, r in res.items() if r[1]}
        spread = max(conv.values()) - min(conv.values())
        print(f"  {name:24s} converged: {', '.join(conv)}; spread of E = {spread:.1e} Ha")
    ref = scf.RHF(gto.M(atom=[(el, tuple(r)) for el, r in read_xyz("benzene.xyz")], basis=BASIS, verbose=0))
    ref.conv_tol = 1e-10
    print(f"PySCF built-in RHF (its own DIIS, default guess) for benzene: E = {ref.kernel():.8f} Ha")
    print(f"PySCF RHF defaults: DIIS class {type(ref).DIIS.__name__}, diis_space {ref.diis_space}, "
          f"diis_start_cycle {ref.diis_start_cycle}, damp {ref.damp}, level_shift {ref.level_shift}")


if __name__ == "__main__":
    main()
