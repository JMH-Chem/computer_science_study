#!/usr/bin/env python3
"""Bond orders (Mulliken, Mayer, Wiberg) and localized orbitals from one RHF density (PySCF).

Evidence for the bonding-analysis page.
Run without arguments:  python scripts/examples/bonding_analysis_bond_orders.py
Output -> python/expected/bonding_analysis_bond_orders.txt

Molecules : ethane, ethylene, acetylene, benzene; all neutral singlets (charge 0, spin 0).
Geometry  : optimized here at RHF/6-31G(d) with geomeTRIC (default convergence), starting from
            idealized guesses written below; the same geometry is used for every basis set.
Method    : RHF, conv_tol 1e-10, single thread.
Bond indices between atoms A and B (closed shell, density matrix P with Tr(PS) = N):
  Mulliken overlap population : 2 * sum_{mu in A, nu in B} P_{mu nu} S_{mu nu}
  Mayer bond order            : sum_{mu in A, nu in B} (PS)_{mu nu} (PS)_{nu mu}
  Wiberg (Loewdin basis)      : sum_{mu in A, nu in B} (S^1/2 P S^1/2)_{mu nu}^2
  Wiberg (NAO basis)          : the same sum in PySCF's natural atomic orbitals (lo.nao);
                                the index an NBO program prints is defined in this basis, but this is
                                PySCF's own NAO implementation, not the NBO program.
Localized orbitals of ethylene (RHF/6-31G(d)) by Boys, Pipek-Mezey and IBO (PySCF lo module):
for each orbital with more than 0.4 electrons-worth of Mulliken population on each carbon, the
centroid z (out of the molecular plane, Angstrom) and the fraction of its Mulliken population
carried by carbon p_z functions are printed. The density matrix built from the localized orbitals
is compared with the canonical one.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np  # noqa: E402
import pyscf  # noqa: E402
from pyscf import gto, lib, lo, scf  # noqa: E402
from pyscf.geomopt.geometric_solver import optimize  # noqa: E402
from pyscf.lo import nao  # noqa: E402

lib.num_threads(1)

GUESS = {
    "ethane": """C 0 0 0.765; C 0 0 -0.765;
H 1.018 0 1.16; H -0.509 0.882 1.16; H -0.509 -0.882 1.16;
H -1.018 0 -1.16; H 0.509 0.882 -1.16; H 0.509 -0.882 -1.16""",
    "ethylene": "C 0.6695 0 0; C -0.6695 0 0; H 1.2342 0.9288 0; H 1.2342 -0.9288 0; "
                "H -1.2342 0.9288 0; H -1.2342 -0.9288 0",
    "acetylene": "C 0 0 0.60; C 0 0 -0.60; H 0 0 1.66; H 0 0 -1.66",
    "benzene": "; ".join(
        [f"C {1.397 * np.cos(k * np.pi / 3):.6f} {1.397 * np.sin(k * np.pi / 3):.6f} 0" for k in range(6)]
        + [f"H {2.481 * np.cos(k * np.pi / 3):.6f} {2.481 * np.sin(k * np.pi / 3):.6f} 0" for k in range(6)]),
}
BASES = ["STO-3G", "6-31G(d)", "cc-pVTZ", "aug-cc-pVDZ"]


def rhf(mol):
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-10
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")
    return mf


def blocks(mol):
    return [list(range(a0, a1)) for (_, _, a0, a1) in mol.aoslice_by_atom()]


def bond_indices(mol, mf, a, b):
    P = mf.make_rdm1()
    S = mol.intor("int1e_ovlp")
    ia, ib = blocks(mol)[a], blocks(mol)[b]
    PS = P @ S
    mull = 2 * np.sum(P[np.ix_(ia, ib)] * S[np.ix_(ia, ib)])
    mayer = np.sum(PS[np.ix_(ia, ib)] * PS[np.ix_(ib, ia)].T)
    w, U = np.linalg.eigh(S)
    Sh = U @ np.diag(np.sqrt(w)) @ U.T
    PL = Sh @ P @ Sh
    wib_l = np.sum(PL[np.ix_(ia, ib)] ** 2)
    C = nao.nao(mol, mf)  # orthonormal w.r.t. S, rows follow AO order (atom blocks)
    Pn = C.T @ S @ P @ S @ C
    wib_n = np.sum(Pn[np.ix_(ia, ib)] ** 2)
    return mull, mayer, wib_l, wib_n


def main():
    print(f"PySCF {pyscf.__version__}; RHF; neutral singlets; geometries optimized at RHF/6-31G(d) (geomeTRIC)")
    geoms = {}
    for name, atoms in GUESS.items():
        mol = gto.M(atom=atoms, unit="Angstrom", basis="6-31G(d)", charge=0, spin=0, verbose=0)
        mf = scf.RHF(mol)
        mf.conv_tol = 1e-10
        mol_eq = optimize(mf, maxsteps=100)
        geoms[name] = mol_eq.atom_coords(unit="Angstrom")
        rcc = np.linalg.norm(geoms[name][0] - geoms[name][1])
        print(f"  {name:<10} optimized C-C (atoms 1-2) = {rcc:.4f} A")

    print()
    print("C-C bond indices (atoms 1 and 2)")
    print(f"  {'molecule':<10} {'basis':<12} {'nbf':>4} {'Mulliken ov.pop':>16} {'Mayer':>7} "
          f"{'Wiberg(Loewdin)':>16} {'Wiberg(NAO)':>12}")
    for name, xyz in geoms.items():
        atoms = [(mol_sym, tuple(r)) for mol_sym, r in zip(
            [a.split()[0] for a in GUESS[name].replace("\n", " ").split(";")], xyz)]
        for basis in BASES:
            mol = gto.M(atom=atoms, unit="Angstrom", basis=basis, charge=0, spin=0, verbose=0)
            mf = rhf(mol)
            mu, ma, wl, wn = bond_indices(mol, mf, 0, 1)
            print(f"  {name:<10} {basis:<12} {mol.nao:>4} {mu:>16.3f} {ma:>7.3f} {wl:>16.3f} {wn:>12.3f}")

    print()
    name = "ethylene"
    atoms = [(s, tuple(r)) for s, r in zip(["C", "C", "H", "H", "H", "H"], geoms[name])]
    mol = gto.M(atom=atoms, unit="Angstrom", basis="6-31G(d)", charge=0, spin=0, verbose=0)
    mf = rhf(mol)
    # put the molecular plane on xy: find the normal from the coordinates
    xyz = mol.atom_coords(unit="Angstrom")
    c0 = xyz.mean(axis=0)
    normal = np.linalg.svd(xyz - c0)[2][-1]
    occ = mf.mo_coeff[:, mf.mo_occ > 0]
    S = mol.intor("int1e_ovlp")
    r_ao = mol.intor("int1e_r") * lib.param.BOHR  # Angstrom
    labels = mol.ao_labels(fmt=False)
    blk = blocks(mol)
    # carbon p functions along the plane normal (normal is a coordinate axis after symmetry-free opt?)
    axis = int(np.argmax(np.abs(normal)))
    pz_like = [i for i, lab in enumerate(labels) if lab[1] == "C" and lab[2].endswith("p")
               and lab[3] == "xyz"[axis]]
    print(f"Localized occupied orbitals of ethylene, RHF/6-31G(d) (E = {mf.e_tot:.8f} Ha); "
          f"plane normal along {'xyz'[axis]} (|n_{'xyz'[axis]}| = {abs(normal[axis]):.6f})")
    P_can = mf.make_rdm1()
    for label, maker in (("Boys", lambda: lo.Boys(mol, occ).kernel()),
                         ("Pipek-Mezey", lambda: lo.PM(mol, occ).kernel()),
                         ("IBO", lambda: lo.ibo.ibo(mol, occ, verbose=0))):
        C = maker()
        P_loc = 2 * C @ C.T
        cc = []
        for k in range(C.shape[1]):
            c = C[:, k]
            pop = c * (S @ c)
            on_c = [pop[blk[0]].sum(), pop[blk[1]].sum()]
            if min(on_c) > 0.4:
                cen = np.array([c @ r_ao[x] @ c for x in range(3)])
                z = (cen - c0) @ normal
                z = 0.0 if abs(z) < 5e-4 else z  # print +0.000, not -0.000
                cc.append((abs(z), z, pop[pz_like].sum() / pop.sum()))
        cc.sort()
        desc = ";  ".join(f"centroid out-of-plane {z:+.3f} A, p_normal fraction {f:.3f}" for _, z, f in cc)
        print(f"  {label:<12} C-C orbitals: {len(cc)}  ->  {desc}")
        print(f"  {'':<12} max |P(localized) - P(canonical)| = {np.abs(P_loc - P_can).max():.1e}")


if __name__ == "__main__":
    main()
