#!/usr/bin/env python3
"""Water dimer: interaction energy by several methods, basis set superposition error (BSSE)
with the counterpoise (CP) correction, and a simple first-order energy decomposition (PySCF).

Evidence for the noncovalent-interaction page.
Run without arguments:  python scripts/examples/noncovalent_water_dimer.py
Output -> python/expected/noncovalent_water_dimer.txt

1. Geometry: full optimization of the dimer at MP2/aug-cc-pVDZ (geomeTRIC, no CP, all
   electrons), starting from a hydrogen-bonded guess built from the monomer used elsewhere on
   the site (O-H 0.958 A, H-O-H 104.5 deg). No frequency check is done.
2. Interaction energy at that geometry, monomers frozen at their dimer geometries:
       dE(raw) = E_AB(AB basis) - E_A(A basis) - E_B(B basis)
       dE(CP)  = E_AB(AB basis) - E_A(AB basis) - E_B(AB basis)      (ghost atoms)
       BSSE    = dE(raw) - dE(CP)
3. Decomposition (aug-cc-pVDZ, dimer-centred basis, HF monomers):
       elst  = Coulomb interaction of the two unperturbed monomer charge distributions
       exch  = E(HL) - E_A - E_B - elst, where HL is the antisymmetrized product of the two
               monomer HF determinants (first-order exchange repulsion)
       ind   = dE_HF(CP) - elst - exch   (orbital relaxation: induction / polarization and
               charge transfer, plus higher-order exchange)
       corr  = dE_MP2(CP) - dE_HF(CP)    (correlation part; mostly dispersion, but it also
               corrects elst/exch/ind)
   This is a supermolecular decomposition in the spirit of SAPT, not SAPT itself.
All energies in kcal/mol unless marked. Single thread for reproducibility.
"""
import contextlib
import os
import sys

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import cc, dft, gto, lib, mp, scf  # noqa: E402
from pyscf.geomopt.geometric_solver import optimize  # noqa: E402

lib.num_threads(1)
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)

R_OH, ANG = 0.958, np.radians(104.5)


@contextlib.contextmanager
def quiet():
    """Silence geomeTRIC's own progress log (file-descriptor level) during the optimization."""
    sys.stdout.flush()
    saved = os.dup(1)
    with open(os.devnull, "w") as null:
        os.dup2(null.fileno(), 1)
        try:
            yield
        finally:
            sys.stdout.flush()
            os.dup2(saved, 1)
            os.close(saved)


def guess():
    """Donor in the xy plane with one O-H along +x; acceptor O on the +x axis."""
    od = np.zeros(3)
    hb = np.array([R_OH, 0, 0])
    hf = R_OH * np.array([np.cos(ANG), np.sin(ANG), 0])
    oa = np.array([2.95, 0, 0])
    b = np.array([np.cos(np.radians(-55)), np.sin(np.radians(-55)), 0])  # away from the donor H
    h1 = oa + R_OH * (np.cos(ANG / 2) * b + np.sin(ANG / 2) * np.array([0, 0, 1]))
    h2 = oa + R_OH * (np.cos(ANG / 2) * b - np.sin(ANG / 2) * np.array([0, 0, 1]))
    return [("O", od), ("H", hb), ("H", hf), ("O", oa), ("H", h1), ("H", h2)]


def build(atoms, basis, ghost=()):
    spec = []
    for i, (el, xyz) in enumerate(atoms):
        name = f"ghost-{el}" if i in ghost else el
        spec.append(f"{name} {xyz[0]:.8f} {xyz[1]:.8f} {xyz[2]:.8f}")
    return gto.M(atom="; ".join(spec), basis=basis, verbose=0)


def energy(mol, method):
    if method in ("HF", "MP2", "CCSD(T)"):
        mf = scf.RHF(mol).set(conv_tol=1e-11).run()
        if method == "HF":
            return mf.e_tot
        if method == "MP2":
            return mp.MP2(mf).run().e_tot
        mycc = cc.CCSD(mf).set(conv_tol=1e-9).run()
        return mycc.e_tot + mycc.ccsd_t()
    mf = dft.RKS(mol).set(xc=method, conv_tol=1e-11)
    mf.grids.level = 4
    return mf.run().e_tot


def interaction(atoms, basis, method):
    A, B = (0, 1, 2), (3, 4, 5)
    e_ab = energy(build(atoms, basis), method)
    e_a = energy(build([atoms[i] for i in A], basis), method)
    e_b = energy(build([atoms[i] for i in B], basis), method)
    e_a_cp = energy(build(atoms, basis, ghost=B), method)
    e_b_cp = energy(build(atoms, basis, ghost=A), method)
    raw = (e_ab - e_a - e_b) * HA_TO_KCAL
    cp = (e_ab - e_a_cp - e_b_cp) * HA_TO_KCAL
    return raw, cp


def decomposition(atoms, basis):
    A, B = (0, 1, 2), (3, 4, 5)
    dim = build(atoms, basis)
    ma, mb = build(atoms, basis, ghost=B), build(atoms, basis, ghost=A)
    fa = scf.RHF(ma).set(conv_tol=1e-11).run()
    fb = scf.RHF(mb).set(conv_tol=1e-11).run()
    fab = scf.RHF(dim).set(conv_tol=1e-11).run()
    pa, pb = fa.make_rdm1(), fb.make_rdm1()
    h_ab, h_a, h_b = dim.intor("int1e_nuc"), ma.intor("int1e_nuc"), mb.intor("int1e_nuc")
    v_b, v_a = h_ab - h_a, h_ab - h_b  # nuclear attraction of B's (A's) nuclei
    za, zb = dim.atom_charges(), dim.atom_charges()
    xyz = dim.atom_coords()
    e_nn = sum(za[i] * zb[j] / np.linalg.norm(xyz[i] - xyz[j]) for i in A for j in B)
    j_b = fab.get_j(dm=pb)
    elst = e_nn + np.einsum("ij,ji", pa, v_b) + np.einsum("ij,ji", pb, v_a) + np.einsum("ij,ji", pa, j_b)
    # Heitler-London: antisymmetrized product of the two monomer determinants
    c = np.hstack([fa.mo_coeff[:, fa.mo_occ > 0], fb.mo_coeff[:, fb.mo_occ > 0]])
    s = dim.intor("int1e_ovlp")
    p_hl = 2 * c @ np.linalg.inv(c.T @ s @ c) @ c.T
    e_hl = fab.energy_tot(dm=p_hl)
    first = e_hl - fa.e_tot - fb.e_tot
    d_hf = fab.e_tot - fa.e_tot - fb.e_tot
    d_mp2 = (mp.MP2(fab).run().e_tot - mp.MP2(fa).run().e_tot - mp.MP2(fb).run().e_tot)
    k = HA_TO_KCAL
    return {"elst": elst * k, "exch": (first - elst) * k, "ind": (d_hf - first) * k,
            "corr": (d_mp2 - d_hf) * k, "HF": d_hf * k, "MP2": d_mp2 * k}


def main():
    print(f"water dimer, PySCF {__import__('pyscf').__version__}")
    mol0 = build(guess(), "aug-cc-pVDZ")
    mf = scf.RHF(mol0).set(conv_tol=1e-11)
    with quiet():
        opt = optimize(mp.MP2(mf), maxsteps=100)
    xyz = opt.atom_coords(unit="Angstrom")
    atoms = [(el, xyz[i]) for i, (el, _) in enumerate(guess())]
    print("geometry: MP2/aug-cc-pVDZ optimized (geomeTRIC), Angstrom")
    for el, p in atoms:
        print(f"  {el} {p[0]:12.6f} {p[1]:12.6f} {p[2]:12.6f}")
    r_oo = np.linalg.norm(xyz[0] - xyz[3])
    hb = min((1, 2, 4, 5), key=lambda i: np.linalg.norm(xyz[i] - (xyz[3] if i < 3 else xyz[0])))
    o_don, o_acc = (0, 3) if hb < 3 else (3, 0)
    ang = np.degrees(np.arccos(np.dot(xyz[o_don] - xyz[hb], xyz[o_acc] - xyz[hb])
                               / np.linalg.norm(xyz[o_don] - xyz[hb]) / np.linalg.norm(xyz[o_acc] - xyz[hb])))
    print(f"  R(O...O) = {r_oo:.4f} A, R(H...O) = {np.linalg.norm(xyz[hb] - xyz[o_acc]):.4f} A, "
          f"angle O-H...O = {ang:.1f} deg")

    print("interaction energy (kcal/mol), monomers frozen at the dimer geometry")
    print(f"{'basis':12} {'method':8} {'raw':>8} {'CP':>8} {'BSSE':>7}")
    for basis, methods in (("6-31G(d)", ("HF", "MP2", "PBE", "B3LYP")),
                           ("aug-cc-pVDZ", ("HF", "MP2", "CCSD(T)", "PBE", "B3LYP"))):
        for m in methods:
            raw, cp = interaction(atoms, basis, m)
            print(f"{basis:12} {m:8} {raw:8.2f} {cp:8.2f} {raw - cp:7.2f}")

    d = decomposition(atoms, "aug-cc-pVDZ")
    print("decomposition, aug-cc-pVDZ, dimer-centred basis (kcal/mol)")
    print(f"  elst (frozen monomer densities)      {d['elst']:8.2f}")
    print(f"  exch (first-order exchange)          {d['exch']:8.2f}")
    print(f"  ind  (HF orbital relaxation)         {d['ind']:8.2f}")
    print(f"  = dE_HF(CP)                          {d['HF']:8.2f}")
    print(f"  corr (MP2 - HF)                      {d['corr']:8.2f}")
    print(f"  = dE_MP2(CP)                         {d['MP2']:8.2f}")


if __name__ == "__main__":
    main()
