#!/usr/bin/env python3
"""Intermolecular charge-transfer excitation of a C2H4...C2F4 pair vs distance (PySCF TDDFT).

Evidence for the time-dependent-dft page (charge-transfer failure of semilocal kernels).
Run without arguments:  python scripts/examples/time_dependent_dft_charge_transfer.py
Output -> python/expected/time_dependent_dft_charge_transfer.txt

System: ethylene + tetrafluoroethylene, neutral closed-shell singlet pair (charge 0, spin 0).
Fixed idealised monomer geometries (not optimised): C2H4 C=C 1.334 A, C-H 1.086 A,
H-C-H 117.0 deg; C2F4 C=C 1.330 A, C-F 1.330 A, F-C-F 112.0 deg. Both molecules lie in
planes parallel to yz, stacked face to face along x at separation R (C=C axes parallel).
Basis 6-31G(d). Functionals PBE (no exact exchange) and CAM-B3LYP (range separated).
TDA, singlets, 12 roots. The CT state is the lowest root with weight > 0.9 in
(occupied MO on C2H4) -> (virtual MO on C2F4), where an MO "belongs" to the fragment
that carries most of its Mulliken population.
Reference behaviour: an exact CT energy at large R goes as IP(D) - EA(A) - 1/R;
14.400 eV*A / R is the 1/R term in eV (nist constants).
Single thread.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import dft, gto, lib  # noqa: E402
from pyscf.data import nist  # noqa: E402

lib.num_threads(1)
HA2EV = nist.HARTREE2EV
NROOTS = 12


def monomer(x, cc, cx, angle, sub):
    half = np.deg2rad(angle) / 2
    zc = cc / 2
    atoms = [("C", (x, 0.0, zc)), ("C", (x, 0.0, -zc))]
    for sz in (1, -1):
        for sy in (1, -1):
            atoms.append((sub, (x, sy * cx * np.sin(half), sz * (zc + cx * np.cos(half)))))
    return atoms


def run(R, xc):
    a = monomer(0.0, 1.334, 1.086, 117.0, "H")
    b = monomer(R, 1.330, 1.330, 112.0, "F")
    mol = gto.M(atom=a + b, unit="Angstrom", basis="6-31G(d)", charge=0, spin=0, verbose=0)
    mf = dft.RKS(mol, xc=xc)
    mf.conv_tol = 1e-10
    mf.kernel()
    # fragment weight of each MO (Mulliken): fraction on C2H4 (first 6 atoms)
    s = mol.intor_symmetric("int1e_ovlp")
    c = mf.mo_coeff
    pop = c * (s @ c)
    on_a = np.array([mol.bas_atom(i) < 6 for i in range(mol.nbas)])
    ao_a = np.zeros(mol.nao_nr(), dtype=bool)
    for ib in range(mol.nbas):
        p0, p1 = mol.ao_loc_nr()[ib], mol.ao_loc_nr()[ib + 1]
        ao_a[p0:p1] = on_a[ib]
    wa = pop[ao_a].sum(axis=0)
    nocc = mol.nelectron // 2
    occ_on_a = wa[:nocc] > 0.5
    vir_on_b = wa[nocc:] < 0.5
    td = mf.TDA()
    td.nstates = NROOTS
    td.conv_tol = 1e-7
    td.kernel()
    best = None
    for k in range(NROOTS):                  # lowest root that is mostly C2H4 -> C2F4
        x = np.asarray(td.xy[k][0])
        w = 2 * np.sum((x ** 2)[np.ix_(occ_on_a, vir_on_b)])
        if w > 0.9:
            best = (k, w, td.e[k] * HA2EV)
            break
    # orbital-energy estimate: highest occupied on C2H4 -> lowest virtual on C2F4
    eo = mf.mo_energy[:nocc][occ_on_a].max()
    ev = mf.mo_energy[nocc:][vir_on_b].min()
    return best, (ev - eo) * HA2EV


def main():
    k_coul = nist.HARTREE2EV * nist.BOHR  # e^2/(4 pi eps0) in eV*Angstrom
    print("C2H4...C2F4 face to face, 6-31G(d), TDA singlets; CT = C2H4 -> C2F4")
    print(f"PySCF {__import__('pyscf').__version__}, single thread, roots = {NROOTS}")
    print(f"1/R term: {k_coul:.3f} eV*A / R")
    print()
    print("  xc          R/A   CT root   CT weight   E_CT/eV   eps_vir(B)-eps_occ(A)/eV   14.400/R")
    for xc in ("PBE", "CAM-B3LYP"):
        for R in (5.0, 7.0, 10.0):
            best, gap = run(R, xc)
            if best is None:
                print(f"  {xc:10s} {R:5.1f}   no root with CT weight > 0.9 among {NROOTS}; gap {gap:.3f}")
                continue
            k, w, e = best
            print(f"  {xc:10s} {R:5.1f}   S{k + 1:<3d}     {w:6.3f}    {e:7.3f}        {gap:7.3f}"
                  f"               {k_coul / R:6.3f}")


if __name__ == "__main__":
    main()
