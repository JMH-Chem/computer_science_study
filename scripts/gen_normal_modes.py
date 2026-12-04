#!/usr/bin/env python3
"""H2O normal modes: B3LYP/6-31G(d) geometry optimization (geomeTRIC) + harmonic analysis (PySCF).

Run without arguments from anywhere:  python scripts/gen_normal_modes.py
Output: public/data/h2o_normal_modes.json. Progress goes to stderr, a summary to stdout.

Determinism: after the optimization the geometry is symmetrized to exact C2v (average of
the two O-H lengths, the H-O-H angle), placed in a standard orientation (centre of mass at
the origin, C2 axis = z, molecular plane = yz) and rounded to 1e-5 Angstrom. The Hessian is
computed at exactly that rounded geometry, so `atoms` and `modes` describe the same structure.
Mode phases are fixed: the first atom component (in atom order x, y, z) whose magnitude
exceeds 1e-3 of the largest component is made positive.
"""
from __future__ import annotations

import os

# Single-threaded arithmetic: multi-threaded integral/BLAS reductions change the summation order
# between runs, and the optimizer amplifies that noise enough to flip the last rounded digit.
for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import json
import math
import shutil
import sys
import tempfile
import time
from pathlib import Path

import numpy as np
import pyscf
from pyscf import dft, gto
from pyscf.data import nist
from pyscf.geomopt import geometric_solver
from pyscf.hessian import thermo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "h2o_normal_modes.json"
SCRIPT = "scripts/gen_normal_modes.py"

BASIS = "6-31G(d)"
XC = "B3LYP"
GRID_LEVEL = 3
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
BOHR_TO_ANG = 0.529177210903  # src/lib/units.ts
MAX_BYTES = 200_000

START = [("O", (0.0, 0.0, 0.0)), ("H", (0.757481, 0.586504, 0.0)), ("H", (-0.757481, 0.586504, 0.0))]
CONV_PARAMS = {  # tighter than geomeTRIC defaults
    "convergence_energy": 1e-8,
    "convergence_grms": 1e-5,
    "convergence_gmax": 1.5e-5,
    "convergence_drms": 4e-5,
    "convergence_dmax": 6e-5,
}


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def rks(mol):
    mf = dft.RKS(mol)
    mf.xc = XC
    mf.grids.level = GRID_LEVEL
    mf.conv_tol = 1e-11
    mf.max_cycle = 200
    return mf


def quiet_optimize(mf, **kwargs):
    """Run geomeTRIC in a temporary directory and silence its own log on stdout/stderr."""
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
        return geometric_solver.kernel(mf, maxsteps=100, **kwargs)
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
        os.dup2(saved[0], 1)
        os.dup2(saved[1], 2)
        os.close(saved[0])
        os.close(saved[1])
        os.close(devnull)
        os.chdir(cwd)
        shutil.rmtree(workdir, ignore_errors=True)


def oh_and_angle(xyz):
    r1 = np.linalg.norm(xyz[1] - xyz[0])
    r2 = np.linalg.norm(xyz[2] - xyz[0])
    cosang = np.dot(xyz[1] - xyz[0], xyz[2] - xyz[0]) / (r1 * r2)
    return r1, r2, math.degrees(math.acos(cosang))


def standard_geometry(r, theta_deg, masses):
    """C2v water: plane yz, C2 axis z, centre of mass at origin, O at +z, H atoms at -z."""
    half = math.radians(theta_deg) / 2
    pos = np.array([
        [0.0, 0.0, 0.0],
        [0.0, r * math.sin(half), -r * math.cos(half)],
        [0.0, -r * math.sin(half), -r * math.cos(half)],
    ])
    com = (masses[:, None] * pos).sum(axis=0) / masses.sum()
    pos = pos - com
    return np.round(pos, 5) + 0.0  # + 0.0 turns -0.0 into 0.0


def fix_phase(d):
    flat = d.reshape(-1)
    i = int(np.argmax(np.abs(flat) > 1e-3 * np.abs(flat).max()))
    return -d if flat[i] < 0 else d


def c2_character(d):
    """+1 if the displacement field is symmetric under C2(z), -1 if antisymmetric."""
    rot = np.diag([-1.0, -1.0, 1.0])
    perm = [0, 2, 1]  # O fixed, H1 <-> H2
    dr = np.zeros_like(d)
    for i, j in enumerate(perm):
        dr[j] = rot @ d[i]
    if np.allclose(dr, d, atol=1e-6):
        return 1
    if np.allclose(dr, -d, atol=1e-6):
        return -1
    raise AssertionError("mode is neither symmetric nor antisymmetric under C2")


def internal_change(xyz, d):
    """First-order changes of (r1 + r2) [Angstrom] and of the H-O-H angle [rad] along displacement d."""
    u1 = xyz[1] - xyz[0]
    u2 = xyz[2] - xyz[0]
    r1, r2 = np.linalg.norm(u1), np.linalg.norm(u2)
    e1, e2 = u1 / r1, u2 / r2
    dr = e1 @ (d[1] - d[0]) + e2 @ (d[2] - d[0])
    c = e1 @ e2
    s = math.sqrt(1 - c * c)
    # d(theta) = -(1/sin) d(cos);  d(e1) = (I - e1 e1^T) d(u1) / r1
    de1 = (d[1] - d[0] - e1 * (e1 @ (d[1] - d[0]))) / r1
    de2 = (d[2] - d[0] - e2 * (e2 @ (d[2] - d[0]))) / r2
    dtheta = -(de1 @ e2 + e1 @ de2) / s
    return float(dr), float(dtheta)


def main():
    t0 = time.time()
    mol0 = gto.M(atom=START, unit="Angstrom", basis=BASIS, verbose=0, symmetry=False)
    log("optimizing geometry (geomeTRIC)...")
    conv, mol_opt = quiet_optimize(rks(mol0), **CONV_PARAMS)
    if not conv:
        raise RuntimeError("geometry optimization did not converge")
    xyz_opt = mol_opt.atom_coords() * BOHR_TO_ANG
    r1, r2, ang = oh_and_angle(xyz_opt)
    log(f"  optimized: O-H = {r1:.5f} / {r2:.5f} A, H-O-H = {ang:.3f} deg ({time.time() - t0:.1f} s)")
    assert abs(r1 - r2) < 1e-4, "optimized geometry is not C2v"

    masses = mol0.atom_mass_list(isotope_avg=True)
    pos = standard_geometry((r1 + r2) / 2, ang, masses)
    mol = gto.M(atom=[(s, tuple(map(float, p))) for s, p in zip(["O", "H", "H"], pos)],
                unit="Angstrom", basis=BASIS, verbose=0, symmetry=False)
    r_s, _, ang_s = oh_and_angle(mol.atom_coords() * BOHR_TO_ANG)
    mf = rks(mol)
    energy = mf.kernel()
    assert mf.converged, "SCF did not converge at the final geometry"
    grad = mf.nuc_grad_method().kernel()
    gmax = float(np.abs(grad).max())
    log(f"  final geometry: E = {energy:.8f} Ha, max |grad| = {gmax:.2e} Ha/bohr")
    assert gmax < 1e-4, "final geometry is not a stationary point"

    log("computing Hessian...")
    hess = mf.Hessian().kernel()
    res = thermo.harmonic_analysis(mol, hess)
    freqs = np.asarray(res["freq_wavenumber"])
    modes_cart = np.asarray(res["norm_mode"])  # (nmode, natm, 3), Cartesian (not mass-weighted)
    assert freqs.shape == (3,), freqs.shape
    assert not np.iscomplexobj(freqs) or np.all(np.abs(freqs.imag) < 1e-8), "imaginary frequency"
    freqs = freqs.real
    assert np.all(freqs > 0), freqs
    order = np.argsort(freqs)
    freqs = freqs[order]
    modes_cart = modes_cart[order]

    # ---------------------------------------------------------------- physics checks
    m = masses
    for k in range(3):
        com_shift = (m[:, None] * modes_cart[k]).sum(axis=0)
        assert np.abs(com_shift).max() < 1e-6 * np.abs(modes_cart[k]).max() * m.sum(), ("COM moves", k)
    gram = np.einsum("a,iax,jax->ij", m, modes_cart, modes_cart)
    off = gram - np.diag(np.diag(gram))
    assert np.abs(off).max() < 1e-8 * np.abs(np.diag(gram)).max(), "modes not mass-weighted orthogonal"
    assert np.all(np.abs(modes_cart[:, :, 0]) < 1e-8), "out-of-plane displacement in an in-plane mode"

    xyz = mol.atom_coords() * BOHR_TO_ANG
    chars = [c2_character(modes_cart[k]) for k in range(3)]
    a1 = [k for k in range(3) if chars[k] == 1]
    b2 = [k for k in range(3) if chars[k] == -1]
    assert len(a1) == 2 and len(b2) == 1, chars
    # Of the two a1 modes, the bend changes mainly the angle, the stretch mainly the bond lengths.
    # Compare |d(theta)| * r (arc length) with |d(r1 + r2)| for each a1 mode.
    kind = {}
    ratios = {}
    for k in a1:
        dr, dth = internal_change(xyz, modes_cart[k])
        ratios[k] = abs(dth) * r_s / max(abs(dr), 1e-12)
    bend = max(a1, key=lambda k: ratios[k])
    sym = min(a1, key=lambda k: ratios[k])
    assert ratios[bend] > 1 > ratios[sym], ratios
    kind[bend] = ("bend", "굽힘 (a₁)")
    kind[sym] = ("symmetric stretch", "대칭 신축 (a₁)")
    kind[b2[0]] = ("antisymmetric stretch", "비대칭 신축 (b₂)")
    assert bend == 0 and sym == 1 and b2[0] == 2, "expected order bend < symmetric stretch < antisymmetric stretch"
    assert freqs[0] < freqs[1] < freqs[2]

    modes = []
    for k in range(3):
        d = modes_cart[k] / np.linalg.norm(modes_cart[k], axis=1).max()
        d = fix_phase(d)
        modes.append({
            "index": k + 1,
            "frequency": round(float(freqs[k]), 1),
            "label": kind[k][1],
            "kind": kind[k][0],
            "symmetry": "a1" if chars[k] == 1 else "b2",
            "displacements": [[round(float(v), 5) + 0.0 for v in row] for row in d],
        })

    zpe_ha = 0.5 * float(freqs.sum()) / nist.HARTREE2WAVENUMBER
    zpe_kcal = zpe_ha * HA_TO_KCAL
    data = {
        "meta": {
            "method": XC,
            "basis": BASIS,
            "program": f"PySCF {pyscf.__version__}",
            "script": SCRIPT,
            "units": {"length": "Angstrom", "frequency": "cm^-1", "energy": "Hartree", "zpe": "kcal/mol",
                      "angle": "degree",
                      "displacements": "Cartesian (not mass-weighted), scaled so the largest atomic displacement has length 1"},
            "system": "H2O",
            "notes": "Geometry optimized with geomeTRIC, symmetrized to C2v and put in standard orientation "
                     "(centre of mass at origin, C2 axis = z, molecular plane = yz); harmonic frequencies from the "
                     "analytic Hessian at that geometry (pyscf.hessian.thermo.harmonic_analysis), not scaled. "
                     f"DFT integration grid level {GRID_LEVEL}. Symmetry labels follow the C2v convention with the "
                     "molecule in the yz plane (in-plane antisymmetric mode = b2).",
            "energy": round(float(energy), 8),
            "geometry": {"OH": round(float(r_s), 5), "HOH": round(float(ang_s), 3)},
            "zpe": round(zpe_kcal, 4),
        },
        "atoms": [{"el": s, "x": float(p[0]), "y": float(p[1]), "z": float(p[2])}
                  for s, p in zip(["O", "H", "H"], pos)],
        "modes": modes,
    }
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    assert len(text.encode("utf-8")) <= MAX_BYTES
    OUT.write_text(text, encoding="utf-8")

    print(f"H2O {XC}/{BASIS}: O-H = {r_s:.5f} A, H-O-H = {ang_s:.3f} deg, E = {energy:.8f} Ha")
    for md in modes:
        print(f"  mode {md['index']}: {md['frequency']:7.1f} cm^-1  {md['kind']} ({md['symmetry']})")
    print(f"  ZPE = {zpe_kcal:.4f} kcal/mol")
    print(f"  wrote {OUT.relative_to(ROOT)} ({len(text.encode('utf-8'))} bytes) in {time.time() - t0:.1f} s")


if __name__ == "__main__":
    sys.exit(main())
