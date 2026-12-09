#!/usr/bin/env python3
"""Low-rank structure of the two-electron integral matrix of H2O: eigenvalues, pivoted Cholesky, density fitting (PySCF).

Evidence for the matrix-decomposition page.
Run without arguments:  python scripts/examples/matrix_decomposition_eri.py
Output -> python/expected/matrix_decomposition_eri.txt

System: H2O, neutral singlet (charge 0, spin 0), fixed geometry O-H 0.958 A, H-O-H 104.5 deg
(the same geometry as scripts/examples/dft_vs_hf_h2o.py). RHF energies, conv_tol 1e-10.

The ERI matrix V[(mu nu),(la si)] = (mu nu|la si) over unique pairs mu >= nu (npair = n(n+1)/2) is
symmetric positive semidefinite. Pivoted (incomplete) Cholesky stops when the largest remaining
diagonal element is below tau, giving V ~ L L^T with M columns. The same L is used as the
three-index tensor of a density-fitting RHF (with_df._cderi), so the energy error of the
low-rank integrals can be read directly. RI-JK fitting with the cc-pVDZ-JKFIT / aug-cc-pVDZ-JKFIT
auxiliary basis is shown for comparison.
Overlap condition number: kappa(S) = s_max / s_min (S is symmetric positive definite).
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import ao2mo, gto, lib, scf  # noqa: E402

lib.num_threads(1)

R0_OH = 0.958
THETA = np.deg2rad(104.5)
_X = R0_OH * np.sin(THETA / 2)
_Y = R0_OH * np.cos(THETA / 2)
GEOM = f"O 0 0 0; H {_X:.6f} {_Y:.6f} 0; H {-_X:.6f} {_Y:.6f} 0"
TAUS = (1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-8)


def pivoted_cholesky(V, tau):
    """Incomplete Cholesky with diagonal pivoting; returns L (n x M)."""
    n = V.shape[0]
    d = np.diag(V).copy()
    L = np.zeros((n, 0))
    cols = []
    while True:
        p = int(np.argmax(d))
        if d[p] < tau:
            break
        col = (V[:, p] - L @ L[p]) / np.sqrt(d[p])
        cols.append(col)
        L = np.column_stack(cols)
        d = d - col ** 2
    return L


def rhf(mol, cderi=None, auxbasis=None):
    mf = scf.RHF(mol)
    if cderi is not None or auxbasis is not None:
        mf = mf.density_fit(auxbasis=auxbasis)
        if cderi is not None:
            mf.with_df._cderi = cderi
    mf.conv_tol = 1e-10
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")
    return mf


def main():
    print(f"H2O (charge 0, singlet), O-H {R0_OH} A, H-O-H 104.5 deg, RHF; PySCF {__import__('pyscf').__version__}")
    for basis, jk in (("cc-pVDZ", "cc-pVDZ-JKFIT"), ("aug-cc-pVDZ", "aug-cc-pVDZ-JKFIT")):
        mol = gto.M(atom=GEOM, unit="Angstrom", basis=basis, charge=0, spin=0, verbose=0)
        n = mol.nao
        V = ao2mo.restore(4, mol.intor("int2e", aosym="s8"), n)
        npair = V.shape[0]
        w = np.linalg.eigvalsh(V)[::-1]
        e_ref = rhf(mol).e_tot
        print()
        print(f"{basis}: basis functions n = {n}, unique pairs n(n+1)/2 = {npair}, E(RHF, exact ERI) = {e_ref:.8f} Ha")
        print(f"  eigenvalues of the ERI matrix (Ha): largest {w[0]:.3f}, smallest {w[-1]:.1e}")
        print("  number of eigenvalues above: " + ",  ".join(
            f"1e{int(np.log10(t)):d}: {int(np.sum(w > t))}" for t in (1e-2, 1e-4, 1e-6, 1e-8)))
        print(f"  {'tau':>7} {'Cholesky vectors M':>19} {'M / npair':>10} {'max |V - L L^T|':>16} {'E error / Ha':>13}")
        for tau in TAUS:
            L = pivoted_cholesky(V, tau)
            err = np.abs(V - L @ L.T).max()
            e = rhf(mol, cderi=np.ascontiguousarray(L.T)).e_tot
            print(f"  {tau:>7.0e} {L.shape[1]:>19d} {L.shape[1] / npair:>10.3f} {err:>16.1e} {e - e_ref:>+13.1e}")
        mf_df = rhf(mol, auxbasis=jk)
        naux = mf_df.with_df.get_naoaux()
        print(f"  RI-JK fitting with {jk}: auxiliary functions = {naux}, E error = {mf_df.e_tot - e_ref:+.1e} Ha")

    print()
    print("overlap matrix S of H2O: condition number kappa(S) = s_max / s_min")
    for basis in ("cc-pVDZ", "cc-pVTZ", "aug-cc-pVDZ", "aug-cc-pVTZ", "aug-cc-pVQZ"):
        mol = gto.M(atom=GEOM, unit="Angstrom", basis=basis, charge=0, spin=0, verbose=0)
        s = np.linalg.eigvalsh(mol.intor("int1e_ovlp"))
        print(f"  {basis:<14} n = {mol.nao:>3}  s_min = {s[0]:.2e}  s_max = {s[-1]:.3f}  kappa = {s[-1] / s[0]:.1e}")


if __name__ == "__main__":
    main()
