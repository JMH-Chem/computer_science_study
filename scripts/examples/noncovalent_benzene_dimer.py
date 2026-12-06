#!/usr/bin/env python3
"""Sandwich benzene dimer: a pi-stacked complex that HF does not bind (PySCF).

Evidence for the noncovalent-interaction page (contrast with the water dimer in
scripts/examples/noncovalent_water_dimer.py, which uses the same decomposition).
Run without arguments:  python scripts/examples/noncovalent_benzene_dimer.py
Output -> python/expected/noncovalent_benzene_dimer.txt

Geometry (fixed, illustrative, not optimized): planar D6h benzene with C-C 1.39 A and
C-H 1.08 A; the second ring is the first translated by R = 3.8 A along the sixfold axis
(eclipsed "sandwich"). R = 3.8 A is a chosen value, not the minimum of any curve here.
Basis cc-pVDZ (no diffuse functions, chosen to keep the run short; the values are not
basis-set converged, so read signs and proportions); all interaction energies are counterpoise corrected (the two monomers
are equivalent by symmetry, so one ghost-monomer calculation serves both).
Decomposition exactly as in noncovalent_water_dimer.py:
  elst (frozen monomer densities), exch (first-order exchange, Heitler-London),
  ind (HF orbital relaxation), corr (MP2 - HF).
DFT rows: PBE, B3LYP and wB97M-V (which contains the VV10 nonlocal correlation term).
Energies in kcal/mol. Single thread.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import dft, gto, lib, mp, scf  # noqa: E402

lib.num_threads(1)
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)
BASIS = "cc-pVDZ"
R_CC, R_CH, R_STACK = 1.39, 1.08, 3.8


def ring(z):
    atoms = []
    for k in range(6):
        t = np.radians(60 * k)
        atoms.append(("C", np.array([R_CC * np.cos(t), R_CC * np.sin(t), z])))
        atoms.append(("H", np.array([(R_CC + R_CH) * np.cos(t), (R_CC + R_CH) * np.sin(t), z])))
    return atoms


def build(atoms, ghost=()):
    spec = [f"{'ghost-' + el if i in ghost else el} {p[0]:.8f} {p[1]:.8f} {p[2]:.8f}"
            for i, (el, p) in enumerate(atoms)]
    return gto.M(atom="; ".join(spec), basis=BASIS, verbose=0)


def main():
    print(f"benzene dimer (sandwich, R = {R_STACK} A), {BASIS}, counterpoise corrected, "
          f"PySCF {__import__('pyscf').__version__}")
    atoms = ring(0.0) + ring(R_STACK)
    A, B = tuple(range(12)), tuple(range(12, 24))
    dim, ma, mb = build(atoms), build(atoms, ghost=B), build(atoms, ghost=A)

    fab = scf.RHF(dim).set(conv_tol=1e-10).run()
    fa = scf.RHF(ma).set(conv_tol=1e-10).run()
    fb = scf.RHF(mb).set(conv_tol=1e-10).run()
    pa, pb = fa.make_rdm1(), fb.make_rdm1()
    h_ab, h_a, h_b = dim.intor("int1e_nuc"), ma.intor("int1e_nuc"), mb.intor("int1e_nuc")
    z, xyz = dim.atom_charges(), dim.atom_coords()
    e_nn = sum(z[i] * z[j] / np.linalg.norm(xyz[i] - xyz[j]) for i in A for j in B)
    elst = (e_nn + np.einsum("ij,ji", pa, h_ab - h_a) + np.einsum("ij,ji", pb, h_ab - h_b)
            + np.einsum("ij,ji", pa, fab.get_j(dm=pb)))
    c = np.hstack([fa.mo_coeff[:, fa.mo_occ > 0], fb.mo_coeff[:, fb.mo_occ > 0]])
    s = dim.intor("int1e_ovlp")
    e_hl = fab.energy_tot(dm=2 * c @ np.linalg.inv(c.T @ s @ c) @ c.T)
    first = e_hl - fa.e_tot - fb.e_tot
    d_hf = fab.e_tot - fa.e_tot - fb.e_tot
    e_mp2 = {k: mp.MP2(f).run().e_tot for k, f in (("ab", fab), ("a", fa))}
    d_mp2 = e_mp2["ab"] - 2 * e_mp2["a"]
    k = HA_TO_KCAL
    print("decomposition (kcal/mol)")
    print(f"  elst (frozen monomer densities)      {elst * k:8.2f}")
    print(f"  exch (first-order exchange)          {(first - elst) * k:8.2f}")
    print(f"  ind  (HF orbital relaxation)         {(d_hf - first) * k:8.2f}")
    print(f"  = dE_HF(CP)                          {d_hf * k:8.2f}")
    print(f"  corr (MP2 - HF)                      {(d_mp2 - d_hf) * k:8.2f}")
    print(f"  = dE_MP2(CP)                         {d_mp2 * k:8.2f}")
    print("DFT, counterpoise corrected (kcal/mol)")
    for label, xc in (("PBE", "pbe"), ("B3LYP", "b3lyp"), ("wB97M-V", "wb97m_v")):
        e = {}
        for key, mol in (("ab", dim), ("a", ma)):
            ks = dft.RKS(mol).set(xc=xc, conv_tol=1e-10)
            ks.grids.level = 3
            ks.nlcgrids.level = 1  # coarse grid for the VV10 term of wB97M-V
            e[key] = ks.run().e_tot
        print(f"  {label:8} {(e['ab'] - 2 * e['a']) * k:8.2f}")


if __name__ == "__main__":
    main()
