#!/usr/bin/env python3
"""Metal-ligand distances and charges of small ammine complexes (PySCF), B3LYP/def2-SVP with density fitting.

Needs PySCF and geomeTRIC.
[complexes] [Co(NH3)6]3+ (Co(III), d6, singlet) and [Zn(NH3)4]2+ (Zn(II), d10, tetrahedral start):
            geometry optimization, mean M-N distance, IAO partial charge on the metal, IAO population of the metal 3d
            functions (formal d-electron count: Co(III) d6, Zn(II) d10), and the energy gap between the highest
            occupied and lowest unoccupied orbital.

Run without arguments:  python scripts/examples/coordination_compound.py
Output -> python/expected/coordination_compound.txt
"""
import os
import shutil
import sys
import tempfile

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import numpy as np
from pyscf import dft, gto, lib
from pyscf.geomopt import geometric_solver
from pyscf.lo import iao, orth

lib.num_threads(1)
BASIS = "def2-SVP"
BOHR_TO_ANG = 0.529177210903  # src/lib/units.ts
HA_TO_EV = 27.211386245988  # src/lib/units.ts


def ammine(metal, directions, rmn=2.05):
    """Metal at the origin, NH3 ligands with N on each unit direction (N-H 1.02 A, M-N-H about 110 deg)."""
    atoms = [f"{metal} 0 0 0"]
    for d in directions:
        d = np.asarray(d, float)
        d = d / np.linalg.norm(d)
        t = np.cross(d, [0.0, 0.0, 1.0] if abs(d[2]) < 0.9 else [1.0, 0.0, 0.0])
        t = t / np.linalg.norm(t)
        u = np.cross(d, t)
        n = rmn * d
        atoms.append(f"N {n[0]:.5f} {n[1]:.5f} {n[2]:.5f}")
        for k in range(3):
            a = np.radians(120 * k)
            v = np.cos(a) * t + np.sin(a) * u
            h = n + 1.02 * (np.cos(np.radians(70.0)) * d + np.sin(np.radians(70.0)) * v)
            atoms.append(f"H {h[0]:.5f} {h[1]:.5f} {h[2]:.5f}")
    return "; ".join(atoms)


OCT = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
TET = [(1, 1, 1), (1, -1, -1), (-1, 1, -1), (-1, -1, 1)]


def rks(mol):
    mf = dft.RKS(mol).density_fit()
    mf.xc = "b3lyp"
    mf.grids.level = 2
    mf.conv_tol = 1e-9
    return mf


def quiet_optimize(mf):
    workdir = tempfile.mkdtemp(prefix="geomopt_")
    cwd = os.getcwd()
    sys.stdout.flush()
    sys.stderr.flush()
    saved = os.dup(1), os.dup(2)
    devnull = os.open(os.devnull, os.O_WRONLY)
    os.dup2(devnull, 1)
    os.dup2(devnull, 2)
    os.chdir(workdir)
    try:
        return geometric_solver.kernel(mf, maxsteps=100)
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        os.dup2(saved[0], 1)
        os.dup2(saved[1], 2)
        os.close(devnull)
        os.chdir(cwd)
        shutil.rmtree(workdir, ignore_errors=True)


def analyse(label, atom, charge, show_xyz=False):
    mol = gto.M(atom=atom, basis=BASIS, charge=charge, spin=0, verbose=0)
    conv, mol_eq = quiet_optimize(rks(mol))
    mf = rks(mol_eq)
    mf.kernel()
    c = mol_eq.atom_coords() * BOHR_TO_ANG
    nn = [i for i in range(mol_eq.natm) if mol_eq.atom_symbol(i) == "N"]
    rmn = np.mean([np.linalg.norm(c[i] - c[0]) for i in nn])
    occ = mf.mo_coeff[:, mf.mo_occ > 0]
    a = orth.vec_lowdin(iao.iao(mol_eq, occ), mf.get_ovlp())
    mo = a.T @ mf.get_ovlp() @ occ
    dm = 2.0 * mo @ mo.T
    pmol = iao.reference_mol(mol_eq)
    sl = pmol.aoslice_by_atom()
    p0, p1 = sl[0, 2:]
    q_metal = mol_eq.atom_charge(0) - np.trace(dm[p0:p1, p0:p1])
    d_idx = [i for i in range(p0, p1) if "3d" in pmol.ao_labels()[i]]
    d_pop = sum(dm[i, i] for i in d_idx)
    homo = mf.mo_energy[mf.mo_occ > 0].max()
    lumo = mf.mo_energy[mf.mo_occ == 0].min()
    print(f"  {label:<12} converged={conv}  M-N = {rmn:.3f} A  q(metal) = {q_metal:+.2f}  3d population = {d_pop:.2f}"
          f"  gap = {(lumo - homo) * HA_TO_EV:.2f} eV")
    if show_xyz:
        for i in range(mol_eq.natm):
            x, y, z = c[i]
            print(f"    {mol_eq.atom_symbol(i):<2} {x:9.4f} {y:9.4f} {z:9.4f}")


if __name__ == "__main__":
    print(f"[complexes] B3LYP/{BASIS} (density fitting), IAO charges")
    analyse("[Co(NH3)6]3+", ammine("Co", OCT, 2.0), 3, show_xyz=True)
    analyse("[Zn(NH3)4]2+", ammine("Zn", TET, 2.05), 2)
