#!/usr/bin/env python3
"""Density fitting (RI) errors in RHF and MP2 energies, their cancellation in an energy difference,
auxiliary-basis pairing, and the Coulomb vs overlap fitting metric (PySCF).

Evidence for the density-fitting page.
Run without arguments:  python scripts/examples/density_fitting_errors.py
Output -> python/expected/density_fitting_errors.txt

Molecule : H2O, charge 0, singlet. "bent" = O-H 0.958 A, H-O-H 104.5 deg (the geometry of
           scripts/examples/matrix_decomposition_eri.py and public/data/xyz/h2o.xyz);
           "linear" = H-O-H 180 deg with the same O-H length (the energy difference used by
           scripts/examples/quantum_chemistry_software_defaults.py). Single-point energies only.
Methods  : RHF (conv_tol 1e-10) and MP2 with all electrons correlated (PySCF default).
  exact     : four-index integrals, no fitting
  RI-J      : density_fit(only_dfj=True) - Coulomb fitted, exchange exact
  RI-JK     : density_fit() - Coulomb and exchange fitted
  RI-MP2    : MP2 on the exact RHF orbitals, (ia|jb) from fitted three-index integrals
Auxiliary basis sets (PySCF basis library names): cc-pVXZ-JKFIT (made for J/K fitting) and
cc-pVXZ-RI (made for MP2 fitting); "mismatched" rows use the other one on purpose.
dGap = error of Gap = E(linear) - E(bent) caused by the approximation.
Metric test: for the exact RHF density of bent H2O/cc-pVDZ and the cc-pVDZ-JKFIT auxiliary basis,
the Coulomb energy E_J = 1/2 (rho|rho) is approximated with fitting coefficients from the Coulomb
metric (robust formula, error <= 0) and from the overlap metric.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np  # noqa: E402
import pyscf  # noqa: E402
from pyscf import df, gto, lib, mp, scf  # noqa: E402

lib.num_threads(1)

R0 = 0.958
TH = np.deg2rad(104.5)
BENT = f"O 0 0 0; H {R0 * np.sin(TH / 2):.6f} {R0 * np.cos(TH / 2):.6f} 0; H {-R0 * np.sin(TH / 2):.6f} {R0 * np.cos(TH / 2):.6f} 0"
LINEAR = f"O 0 0 0; H {R0:.6f} 0 0; H {-R0:.6f} 0 0"
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts


def mol_of(geom, basis):
    return gto.M(atom=geom, unit="Angstrom", basis=basis, charge=0, spin=0, verbose=0)


def rhf(mol, mode="exact", aux=None):
    mf = scf.RHF(mol)
    if mode == "RI-J":
        mf = mf.density_fit(auxbasis=aux, only_dfj=True)
    elif mode == "RI-JK":
        mf = mf.density_fit(auxbasis=aux)
    mf.conv_tol = 1e-10
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")
    return mf


def mp2_corr(mf_exact, aux=None):
    pt = mp.MP2(mf_exact)
    if aux is not None:
        pt = pt.density_fit(auxbasis=aux)
    return pt.kernel()[0]


def naux(mol, aux):
    return df.make_auxmol(mol, aux).nao


def main():
    print(f"PySCF {pyscf.__version__}; H2O charge 0 singlet; bent O-H {R0} A 104.5 deg, linear same O-H")
    print("errors = approximate - exact; dGap = error of Gap = E(linear) - E(bent)")
    for X in ("DZ", "TZ"):
        basis, jk, ri = f"cc-pV{X}", f"cc-pV{X}-JKFIT", f"cc-pV{X}-RI"
        mb, ml = mol_of(BENT, basis), mol_of(LINEAR, basis)
        n = mb.nao
        ex_b, ex_l = rhf(mb), rhf(ml)
        gap = (ex_l.e_tot - ex_b.e_tot) * HA_TO_KCAL
        c_b, c_l = mp2_corr(ex_b), mp2_corr(ex_l)
        gap_mp2 = (ex_l.e_tot + c_l - ex_b.e_tot - c_b) * HA_TO_KCAL
        print()
        print(f"{basis}: n = {n} basis functions; aux functions {jk} = {naux(mb, jk)}, {ri} = {naux(mb, ri)}")
        print(f"  storage (number of stored numbers, derived): (pq|rs) with 8-fold symmetry ~ n^4/8 = {n ** 4 / 8:.3g},"
              f"  (pq|P) with p>=q ~ n^2/2 * naux = {n * (n + 1) / 2 * naux(mb, jk):.3g} ({jk})")
        print(f"  exact: E_RHF(bent) = {ex_b.e_tot:.8f} Ha, E_corr MP2(bent) = {c_b:.8f} Ha,"
              f" Gap(RHF) = {gap:.4f}, Gap(MP2) = {gap_mp2:.4f} kcal/mol")
        print(f"  {'approximation':<40} {'aux basis':<16} {'naux':>5} {'error bent / uHa':>17}"
              f" {'error linear / uHa':>19} {'dGap / kcal/mol':>16}")
        for label, mode, aux in (("RHF, RI-J (exchange exact)", "RI-J", jk),
                                 ("RHF, RI-JK", "RI-JK", jk),
                                 ("RHF, RI-JK, mismatched (-RI)", "RI-JK", ri)):
            b, l = rhf(mb, mode, aux).e_tot, rhf(ml, mode, aux).e_tot
            eb, el = b - ex_b.e_tot, l - ex_l.e_tot
            print(f"  {label:<40} {aux:<16} {naux(mb, aux):>5} {eb * 1e6:>17.2f} {el * 1e6:>19.2f}"
                  f" {(el - eb) * HA_TO_KCAL:>+16.5f}")
        for label, aux in (("MP2 corr., RI-MP2", ri), ("MP2 corr., RI-MP2, mismatched (-JKFIT)", jk)):
            eb, el = mp2_corr(ex_b, aux) - c_b, mp2_corr(ex_l, aux) - c_l
            print(f"  {label:<40} {aux:<16} {naux(mb, aux):>5} {eb * 1e6:>17.2f} {el * 1e6:>19.2f}"
                  f" {(el - eb) * HA_TO_KCAL:>+16.5f}")

    print()
    mol = mol_of(BENT, "cc-pVDZ")
    mf = rhf(mol)
    D = mf.make_rdm1()
    auxmol = df.make_auxmol(mol, "cc-pVDZ-JKFIT")
    eri = mol.intor("int2e")
    EJ = 0.5 * np.einsum("ij,ijkl,kl->", D, eri, D)
    V = auxmol.intor("int2c2e")
    T3c = df.incore.aux_e2(mol, auxmol, intor="int3c2e")         # (ij|P), Coulomb
    gamma = np.einsum("ijP,ij->P", T3c, D)
    c_coul = np.linalg.solve(V, gamma)
    EJ_coul = 0.5 * gamma @ c_coul
    S3 = df.incore.aux_e2(mol, auxmol, intor="int3c1e")          # (ij P) overlap
    Saux = auxmol.intor("int1e_ovlp")
    c_ovl = np.linalg.solve(Saux, np.einsum("ijP,ij->P", S3, D))
    EJ_ovl = gamma @ c_ovl - 0.5 * c_ovl @ V @ c_ovl              # robust (first-order) formula
    print("Fitting metric test: bent H2O, RHF/cc-pVDZ density, cc-pVDZ-JKFIT")
    print(f"  exact E_J = {EJ:.8f} Ha")
    print(f"  Coulomb metric : E_J(fit) - E_J = {(EJ_coul - EJ) * 1e6:+.3f} uHa")
    print(f"  overlap metric : E_J(fit) - E_J = {(EJ_ovl - EJ) * 1e6:+.3f} uHa")


if __name__ == "__main__":
    main()
