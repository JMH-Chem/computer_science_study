#!/usr/bin/env python3
"""Relativistic effects in atoms with PySCF: nonrelativistic (NR) vs X2C one-electron Hamiltonians.

Evidence for the relativistic-quantum-mechanics concept page.
Run without arguments:  python scripts/examples/relativistic_quantum_mechanics_x2c.py
Output -> python/expected/relativistic_quantum_mechanics_x2c.txt   (about 1-2 minutes, single thread)

Parts
  1. One-electron ions (Kr35+, Hg79+; point nucleus). Eigenvalues of the one-electron Hamiltonian
     in a large even-tempered s,p basis (uncontracted):
       NR       : -Z^2/(2 n^2)
       sfX2C-1e : spin-free (scalar) exact two-component Hamiltonian, no spin-orbit
       X2C-1e   : two-component (spinor) X2C Hamiltonian with spin-orbit
     compared with the analytic Dirac energy (rest energy removed) for the same speed of light.
     For a one-electron system X2C-1e reproduces the positive-energy Dirac spectrum in the given basis.
  2. Neutral noble-gas atoms He, Ne, Ar, Kr, Xe: closed-shell RHF with the NR Hamiltonian and with the
     spin-free X2C-1e Hamiltonian, same uncontracted ANO-RCC basis (all exponents free, so the basis
     does not favour either Hamiltonian). Delta E = E(sfX2C) - E(NR).
  3. Kr orbital energies (RHF, NR vs sfX2C-1e, uncontracted ANO-RCC), averaged over each shell.
  4. Kr: the same two Hamiltonians in contracted vs uncontracted basis sets, to show that a basis
     contracted for one Hamiltonian biases the comparison.
Geometry: single atom at the origin. Charge 0 and singlet for part 2-4; charge Z-1, doublet for part 1.
Point nuclear charge (PySCF default). Speed of light: pyscf.lib.param.LIGHT_SPEED.
Determinism: single thread; SCF conv_tol 1e-10; RHF convergence is checked.
"""
import os

for var in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[var] = "1"

import numpy as np  # noqa: E402
import scipy.linalg  # noqa: E402
from pyscf import gto, lib, scf, x2c  # noqa: E402

lib.num_threads(1)
C = lib.param.LIGHT_SPEED
MEM = 1500  # MB


def dirac_E(Z, n, kappa):
    """Dirac energy of a hydrogen-like ion, point nucleus, rest energy removed (Hartree)."""
    za = Z / C
    k = abs(kappa)
    g = np.sqrt(k * k - za * za)
    return C * C / np.sqrt(1.0 + (za / (n - k + g)) ** 2) - C * C


def one_electron_ion(Z, el):
    """s and p blocks are computed separately (a central potential does not mix them), so the
    nearly degenerate 2s1/2 and 2p1/2 levels are not confused by sorting."""
    exps = [0.01 * Z * Z * 2.0 ** k for k in range(-4, 30)]  # even-tempered, ratio 2
    out = {}
    for l in (0, 1):
        basis = {el: [[l, [e, 1.0]] for e in exps]}
        mol = gto.M(atom=f"{el} 0 0 0", basis=basis, charge=Z - 1, spin=1, verbose=0, max_memory=MEM)
        s = mol.intor("int1e_ovlp")
        # spin-free X2C one-electron Hamiltonian (real spherical basis)
        sf = scf.RHF(mol).x2c()
        e_sf = scipy.linalg.eigh(sf.get_hcore(), s, eigvals_only=True)
        # two-component X2C with spin-orbit (spinor basis; each level is a Kramers pair)
        tc = x2c.UHF(mol)
        e_tc = scipy.linalg.eigh(tc.get_hcore(), tc.get_ovlp(), eigvals_only=True)[::2]
        out[l] = (e_sf, e_tc)
    return len(exps), out


def atom_rhf(el, basis, relativistic):
    mol = gto.M(atom=f"{el} 0 0 0", basis={el: basis}, verbose=0, max_memory=MEM)
    mf = scf.RHF(mol)
    if relativistic:
        mf = mf.x2c()
    mf.conv_tol = 1e-10
    mf.max_cycle = 200
    mf.kernel()
    if not mf.converged:
        raise RuntimeError(f"RHF did not converge: {el}")
    return mol.nao, mf.e_tot, mf.mo_energy[mf.mo_occ > 0]


def unc(name, el):
    return gto.uncontract(gto.load(name, el))


def main():
    print(f"PySCF {__import__('pyscf').__version__}, speed of light c = {C} au (alpha = 1/c)")
    print()
    print("1. one-electron ions, point nucleus: eigenvalues of the one-electron Hamiltonian (Ha)")
    print("   basis: even-tempered s,p exponents 0.01 Z^2 * 2^k, k = -4..29, uncontracted")
    for Z, el in [(36, "Kr"), (80, "Hg")]:
        nexp, out = one_electron_ion(Z, el)
        (sf_s, tc_s), (sf_p, tc_p) = out[0], out[1]
        print(f"   Z = {Z} ({el}{Z - 1}+), {nexp} s and {nexp} p primitive functions")
        print(f"   {'level':8} {'NR':>12} {'sfX2C-1e':>14} {'X2C-1e':>14} {'Dirac exact':>14}")
        # p block of X2C: the j = 1/2 level is the lowest, j = 3/2 the next (each a Kramers pair)
        p_levels = np.sort(tc_p)
        rows = [
            ("1s1/2", -Z * Z / 2, sf_s[0], tc_s[0], dirac_E(Z, 1, -1)),
            ("2s1/2", -Z * Z / 8, sf_s[1], tc_s[1], dirac_E(Z, 2, -1)),
            ("2p1/2", -Z * Z / 8, sf_p[0], p_levels[0], dirac_E(Z, 2, 1)),
            ("2p3/2", -Z * Z / 8, sf_p[0], p_levels[1], dirac_E(Z, 2, -2)),
        ]
        for lab, enr, esf, etc, ed in rows:
            print(f"   {lab:8} {enr:12.4f} {esf:14.6f} {etc:14.6f} {ed:14.6f}")
        print(f"   (sfX2C has one 2p level; 2p3/2 - 2p1/2 splitting from X2C-1e = {p_levels[1] - p_levels[0]:.6f} Ha)")
    print()

    print("2. noble-gas atoms, RHF, uncontracted ANO-RCC: NR vs spin-free X2C-1e (Ha)")
    print(f"   {'atom':4} {'Z':>3} {'nbf':>4} {'E_NR':>16} {'E_sfX2C':>16} {'dE':>13} {'dE/E_NR':>10}"
          f" {'exponent p':>10}")
    prev = None
    for el, Z in [("He", 2), ("Ne", 10), ("Ar", 18), ("Kr", 36), ("Xe", 54)]:
        b = unc("ano-rcc", el)
        nao, e_nr, _ = atom_rhf(el, b, False)
        _, e_x2c, _ = atom_rhf(el, b, True)
        de = e_x2c - e_nr
        p = "" if prev is None else f"{np.log(de / prev[1]) / np.log(Z / prev[0]):10.2f}"
        print(f"   {el:4} {Z:3d} {nao:4d} {e_nr:16.6f} {e_x2c:16.6f} {de:13.6f} {de / e_nr:10.2e} {p:>10}")
        prev = (Z, de)
    print("   exponent p: log(dE2/dE1) / log(Z2/Z1) between neighbouring rows (dE ~ Z^p)")
    print()

    print("3. Kr orbital energies (Ha), RHF, uncontracted ANO-RCC, shell averages")
    b = unc("ano-rcc", "Kr")
    _, _, eps_nr = atom_rhf("Kr", b, False)
    _, _, eps_x = atom_rhf("Kr", b, True)
    shells = [("1s", 1), ("2s", 1), ("2p", 3), ("3s", 1), ("3p", 3), ("3d", 5), ("4s", 1), ("4p", 3)]
    print(f"   {'shell':5} {'eps_NR':>12} {'eps_sfX2C':>12} {'shift':>10} {'shift/|eps_NR|':>15}")
    i = 0
    for lab, n in shells:
        a, x = eps_nr[i:i + n].mean(), eps_x[i:i + n].mean()
        print(f"   {lab:5} {a:12.4f} {x:12.4f} {x - a:10.4f} {(x - a) / abs(a):15.4f}")
        i += n
    print("   negative shift = more strongly bound; positive shift = less strongly bound")
    print()

    print("4. Kr, RHF: effect of the basis-set contraction (Ha)")
    print(f"   {'basis':22} {'nbf':>4} {'E_NR':>16} {'E_sfX2C':>16} {'dE':>12}")
    for label, b in [("cc-pVDZ (NR contr.)", gto.load("cc-pvdz", "Kr")),
                     ("cc-pVDZ-DK (DK contr.)", gto.load("cc-pvdz-dk", "Kr")),
                     ("cc-pVDZ uncontracted", unc("cc-pvdz", "Kr")),
                     ("ANO-RCC (DK contr.)", gto.load("ano-rcc", "Kr")),
                     ("ANO-RCC uncontracted", unc("ano-rcc", "Kr"))]:
        nao, e_nr, _ = atom_rhf("Kr", b, False)
        _, e_x2c, _ = atom_rhf("Kr", b, True)
        print(f"   {label:22} {nao:4d} {e_nr:16.6f} {e_x2c:16.6f} {e_x2c - e_nr:12.6f}")
    print("   (PySCF builds the X2C transformation in the uncontracted basis and projects it back)")


if __name__ == "__main__":
    main()
