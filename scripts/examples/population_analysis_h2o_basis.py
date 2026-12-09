#!/usr/bin/env python3
"""Atomic partial charges of H2O from different definitions and basis sets (PySCF).

Evidence for the population-analysis page.
Run without arguments:  python scripts/examples/population_analysis_h2o_basis.py
Output -> python/expected/population_analysis_h2o_basis.txt

Molecule : H2O, charge 0, singlet, fixed geometry of public/data/xyz/h2o.xyz
           (O-H 0.958 A, H-O-H 104.5 deg; the same input geometry as the first-calculation page).
Method   : RHF (conv_tol 1e-10), the same density for every charge definition.
Charges on O (the two H carry -q(O)/2 each by symmetry):
  Mulliken : Z_A - sum_{mu in A} (P S)_{mu mu}
  Loewdin  : Z_A - sum_{mu in A} (S^1/2 P S^1/2)_{mu mu}
  NPA      : natural atomic orbital populations from PySCF lo.nao (PySCF's own NAO implementation)
  IAO      : intrinsic atomic orbitals (lo.iao + Loewdin orthogonalisation; same recipe as
             scripts/examples/coordination_compound.py)
  ESP      : least-squares fit of point charges on the nuclei to the RHF electrostatic potential on
             points of four shells at 1.4, 1.6, 1.8, 2.0 x van der Waals radius (PySCF data.radii.VDW),
             total charge constrained to 0 (a Merz-Kollman-like recipe written here with NumPy; not a
             program's built-in CHELPG/MK implementation); a last block refits with other point shells
Dipole   : |mu| from the same RHF density (Debye) - an observable, unlike the charges.
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np  # noqa: E402
from pyscf import df, gto, lib, scf  # noqa: E402
from pyscf.data import radii  # noqa: E402
from pyscf.lo import iao, nao, orth  # noqa: E402

lib.num_threads(1)

ATOMS = [
    ("O", (0.000000, 0.000000, 0.000000)),
    ("H", (0.757481, 0.586504, 0.000000)),
    ("H", (-0.757481, 0.586504, 0.000000)),
]
BASES = ["STO-3G", "6-31G", "6-31G(d)", "cc-pVDZ", "aug-cc-pVDZ", "cc-pVTZ", "aug-cc-pVTZ"]


def atom_charges_from_pops(mol, pops_ao, labels_atom):
    q = np.array([mol.atom_charge(a) for a in range(mol.natm)], float)
    for i, a in enumerate(labels_atom):
        q[a] -= pops_ao[i]
    return q


def mulliken(mol, dm, s):
    pops = np.einsum("ij,ji->i", dm, s)
    return atom_charges_from_pops(mol, pops, [l[0] for l in mol.ao_labels(fmt=False)])


def loewdin(mol, dm, s):
    e, u = np.linalg.eigh(s)
    s12 = u @ np.diag(np.sqrt(e)) @ u.T
    pops = np.diag(s12 @ dm @ s12)
    return atom_charges_from_pops(mol, pops, [l[0] for l in mol.ao_labels(fmt=False)])


def npa(mol, mf):
    c = nao.nao(mol, mf)  # NAO coefficients in the AO basis, orthonormal w.r.t. S
    s = mf.get_ovlp()
    dm = mf.make_rdm1()
    cs = c.T @ s
    pops = np.diag(cs @ dm @ cs.T)
    return atom_charges_from_pops(mol, pops, [l[0] for l in mol.ao_labels(fmt=False)])


def iao_charges(mol, mf):
    occ = mf.mo_coeff[:, mf.mo_occ > 0]
    s = mf.get_ovlp()
    a = orth.vec_lowdin(iao.iao(mol, occ), s)
    mo = a.T @ s @ occ
    pops = np.diag(2.0 * mo @ mo.T)
    pmol = iao.reference_mol(mol)
    return atom_charges_from_pops(mol, pops, [l[0] for l in pmol.ao_labels(fmt=False)])


def fib_sphere(n):
    """n nearly uniform unit vectors (Fibonacci lattice), deterministic."""
    k = np.arange(n) + 0.5
    z = 1.0 - 2.0 * k / n
    r = np.sqrt(1.0 - z * z)
    phi = np.pi * (3.0 - np.sqrt(5.0)) * k
    return np.column_stack([r * np.cos(phi), r * np.sin(phi), z])


def esp_points(mol, scales=(1.4, 1.6, 1.8, 2.0), n_per_shell=300):
    xyz = mol.atom_coords()  # bohr
    rvdw = np.array([radii.VDW[mol.atom_charge(a)] for a in range(mol.natm)])  # bohr
    pts = []
    for f in scales:
        for a in range(mol.natm):
            cand = xyz[a] + f * rvdw[a] * fib_sphere(n_per_shell)
            d = np.linalg.norm(cand[:, None, :] - xyz[None, :, :], axis=2)
            keep = np.all(d >= f * rvdw[None, :] - 1e-8, axis=1)  # outside every scaled sphere
            pts.append(cand[keep])
    return np.vstack(pts)


def esp_charges(mol, dm, scales=(1.4, 1.6, 1.8, 2.0)):
    pts = esp_points(mol, scales)
    xyz = mol.atom_coords()
    z = np.array([mol.atom_charge(a) for a in range(mol.natm)], float)
    dist = np.linalg.norm(pts[:, None, :] - xyz[None, :, :], axis=2)
    v_nuc = (z[None, :] / dist).sum(axis=1)
    fakemol = gto.fakemol_for_charges(pts)
    ints = df.incore.aux_e2(mol, fakemol)  # (mu nu | 1/|r - R_k|)
    v_ele = -np.einsum("ijk,ij->k", ints, dm)
    v = v_nuc + v_ele
    a = 1.0 / dist  # potential of unit charges on the nuclei
    n = mol.natm
    # Lagrange multiplier for sum q = total charge
    m = np.zeros((n + 1, n + 1))
    m[:n, :n] = a.T @ a
    m[:n, n] = m[n, :n] = 1.0
    rhs = np.concatenate([a.T @ v, [mol.charge]])
    q = np.linalg.solve(m, rhs)[:n]
    rms = np.sqrt(np.mean((a @ q - v) ** 2))
    return q, len(pts), rms


def main():
    print(f"H2O RHF, PySCF {__import__('pyscf').__version__}, geometry public/data/xyz/h2o.xyz "
          "(O-H 0.958 A, H-O-H 104.5 deg), charge 0, singlet")
    print("charge on O (each H = -q(O)/2);  |mu| = dipole moment from the same density")
    print(f"{'basis':<12} {'nbf':>4} {'E_RHF / Ha':>14} {'Mulliken':>9} {'Loewdin':>8} {'NPA':>7} "
          f"{'IAO':>7} {'ESP':>7} {'|mu| / D':>9}")
    for basis in BASES:
        mol = gto.M(atom=ATOMS, unit="Angstrom", basis=basis, charge=0, spin=0, verbose=0)
        mf = scf.RHF(mol)
        mf.conv_tol = 1e-10
        mf.kernel()
        assert mf.converged
        dm = mf.make_rdm1()
        s = mf.get_ovlp()
        qm = mulliken(mol, dm, s)[0]
        ql = loewdin(mol, dm, s)[0]
        qn = npa(mol, mf)[0]
        qi = iao_charges(mol, mf)[0]
        qe, npts, rms = esp_charges(mol, dm)
        mu = np.linalg.norm(mf.dip_moment(unit="Debye", verbose=0))
        print(f"{basis:<12} {mol.nao:>4} {mf.e_tot:>14.6f} {qm:>+9.3f} {ql:>+8.3f} {qn:>+7.3f} "
              f"{qi:>+7.3f} {qe[0]:>+7.3f} {mu:>9.3f}")
    print(f"ESP fit: {npts} points, last basis rms(V_fit - V) = {rms:.2e} Ha/e")
    print("ESP point-set check (aug-cc-pVTZ density): shells x vdW radius -> q(O)")
    for scales in [(1.4, 1.6, 1.8, 2.0), (1.2, 1.4), (2.0, 2.5, 3.0)]:
        q, npts, rms = esp_charges(mol, dm, scales)
        print(f"  {str(scales):<22} {npts:>5} points  q(O) = {q[0]:+.3f}  rms = {rms:.2e} Ha/e")


if __name__ == "__main__":
    main()
