#!/usr/bin/env python3
"""What the NDDO (neglect of diatomic differential overlap) approximation throws away, measured in an ab initio basis.

Benzene, RHF/STO-3G, charge 0, singlet, geometry public/data/xyz/benzene.xyz (the same input geometry as
public/data/mo_index.json). No semiempirical program is used: the script computes the real overlap and
two-electron integrals in the STO-3G basis and sorts them by the rules of the zero-differential-overlap family.

  NDDO keeps (mu nu|lam sig) only if mu, nu sit on the same atom AND lam, sig sit on the same atom.
  "Strict ZDO" (CNDO-like) keeps only (mu mu|lam lam).
  Overlap: semiempirical methods of the NDDO family set S = 1 (no overlap between different AOs).

Real semiempirical methods do not take these integrals from a Gaussian basis; they replace the kept ones by
parametrized formulas. The counts below only show the size of what is dropped.

Run without arguments:  python scripts/examples/semiempirical_method_benzene.py
Output -> python/expected/semiempirical_method_benzene.txt
"""
import os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import pathlib

import numpy as np
from pyscf import gto, lib, scf

lib.num_threads(1)

ROOT = pathlib.Path(__file__).resolve().parents[2]
XYZ = ROOT / "public" / "data" / "xyz" / "benzene.xyz"
lines = XYZ.read_text().splitlines()[2:]
atoms = [(l.split()[0], tuple(float(x) for x in l.split()[1:4])) for l in lines if l.strip()]

mol = gto.M(atom=atoms, basis="sto-3g", charge=0, spin=0, unit="Angstrom", verbose=0)
print(f"benzene, RHF/STO-3G, charge 0, singlet, geometry public/data/xyz/benzene.xyz, PySCF {__import__('pyscf').__version__}")
nao = mol.nao
print(f"AO basis functions = {nao} (C: 1s 2s 2px 2py 2pz; H: 1s)")

labels = mol.ao_labels(fmt=False)
atom_of = np.array([l[0] for l in labels])
S = mol.intor("int1e_ovlp")


def ao(atom, name):
    for i, l in enumerate(labels):
        if l[0] == atom and (l[2] + l[3]) == name:
            return i
    raise KeyError((atom, name))


print("\n[1] overlap between AOs on different atoms (set to 0 in the ZDO family)")
pz = [ao(a, "2pz") for a in range(6)]
print(f"  C1 2pz - C2 2pz (ortho, 1.3970 A): S = {S[pz[0], pz[1]]:.4f}")
print(f"  C1 2pz - C3 2pz (meta):            S = {S[pz[0], pz[2]]:.4f}")
print(f"  C1 2pz - C4 2pz (para):            S = {S[pz[0], pz[3]]:.4f}")
print(f"  C1 2s  - C2 2s:                    S = {S[ao(0, '2s'), ao(1, '2s')]:.4f}")
print(f"  C1 2s  - H7 1s (C-H bond):         S = {S[ao(0, '2s'), ao(6, '1s')]:.4f}")
off = S[atom_of[:, None] != atom_of[None, :]]
print(f"  largest |S| between different atoms = {np.abs(off).max():.4f}")

print("\n[2] two-electron integrals (mu nu|lam sig), unique by 8-fold permutation symmetry")
eri = mol.intor("int2e", aosym="s8")  # packed unique integrals
idx = np.array([(i, j) for i in range(nao) for j in range(i + 1)])
same_pair = atom_of[idx[:, 0]] == atom_of[idx[:, 1]]
diag_pair = idx[:, 0] == idx[:, 1]
npair = len(idx)
ii, jj = np.tril_indices(npair)  # pair index ij >= kl, matches s8 packing
nddo_keep = same_pair[ii] & same_pair[jj]
zdo_keep = diag_pair[ii] & diag_pair[jj]
absval = np.abs(eri)
tol = 1e-8
print(f"  total unique integrals            {len(eri):8d}  (|value| > 1e-8 Ha: {np.count_nonzero(absval > tol)})")
print(f"  kept by NDDO                      {np.count_nonzero(nddo_keep):8d}  ({100 * np.count_nonzero(nddo_keep) / len(eri):.2f} %)")
print(f"  kept by strict ZDO (mu mu|lam lam){np.count_nonzero(zdo_keep):8d}  ({100 * np.count_nonzero(zdo_keep) / len(eri):.2f} %)")
dropped = ~nddo_keep
k = np.argmax(np.where(dropped, absval, -1.0))
print(f"  largest |integral| dropped by NDDO = {absval[k]:.4f} Ha")
full = mol.intor("int2e")
print(f"  example kept (two-centre Coulomb)  (C1 2pz C1 2pz|C2 2pz C2 2pz) = {full[pz[0], pz[0], pz[1], pz[1]]:.4f} Ha")
print(f"  example dropped (exchange-type)    (C1 2pz C2 2pz|C1 2pz C2 2pz) = {full[pz[0], pz[1], pz[0], pz[1]]:.4f} Ha")
print(f"  example dropped (overlap density)  (C1 2pz C2 2pz|C1 2pz C1 2pz) = {full[pz[0], pz[1], pz[0], pz[0]]:.4f} Ha")

print("\n[3] RHF/STO-3G pi orbital energies (Ha), for comparison with Hückel's 1:2:2:1 pattern")
mf = scf.RHF(mol)
mf.conv_tol = 1e-10
mf.kernel()
pi_weight = (mf.mo_coeff[pz, :] ** 2).sum(axis=0)
pi = [e for e, w in zip(mf.mo_energy, pi_weight) if w > 0.5]
print("  " + "  ".join(f"{e:+.5f}" for e in pi))
nocc = mol.nelectron // 2
occ_pi = [e for e in pi if e < mf.mo_energy[nocc - 1] + 1e-9]
vir_pi = [e for e in pi if e > mf.mo_energy[nocc - 1] + 1e-9]
print(f"  width of occupied pi set = {max(occ_pi) - min(occ_pi):.5f} Ha, width of virtual pi set = {max(vir_pi) - min(vir_pi):.5f} Ha")
print(f"  E(RHF) = {mf.e_tot:.8f} Ha, converged = {mf.converged}")
