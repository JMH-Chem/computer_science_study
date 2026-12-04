#!/usr/bin/env python3
"""n-Butane C-C-C-C torsion: relaxed scan 0-360 deg, HF/6-31G(d) (PySCF + geomeTRIC).

Run without arguments from anywhere:  python scripts/gen_butane_torsion.py
Output: public/data/butane_torsion.json. Progress goes to stderr, a summary to stdout.

Every point (0, 10, ..., 360 deg; 0 = syn eclipsed, 180 = anti) is a geomeTRIC optimization of
all coordinates with the C1-C2-C3-C4 dihedral fixed (`$set dihedral`).
* 180 deg is optimized first (from an idealized anti structure).
* 0 -> 170 deg: each point starts from the optimized 180-deg structure with the C3 half of the
  molecule rigidly rotated about the C2-C3 bond to the target dihedral.
* 190 -> 360 deg: each point starts from the mirror image (y -> -y in the standard frame) of the
  optimized structure at 360 - phi and is optimized independently. The mirror image only provides
  the starting structure; the energy is recomputed and optimized, so the 180-deg symmetry of the
  profile is a genuine check, not an assumption.
Determinism: every optimization is independent and single-threaded (OMP/BLAS threads = 1), so
results do not depend on summation order; the independent points run in a pool of worker processes.
Standard frame: midpoint of C2-C3 at the origin, C2 -> C3 along +z, C1 in the xz plane (x > 0).
"""
from __future__ import annotations

import os

# Single-threaded arithmetic in every process: multi-threaded integral/BLAS reductions change the
# summation order between runs, and the optimizer amplifies that noise into the rounded digits.
for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import json
import math
import multiprocessing
import shutil
from concurrent.futures import ProcessPoolExecutor
import sys
import tempfile
import time
from pathlib import Path

import numpy as np
import pyscf
from pyscf import gto, scf
from pyscf.geomopt import geometric_solver
from pyscf.hessian import thermo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "butane_torsion.json"
SCRIPT = "scripts/gen_butane_torsion.py"

METHOD = "HF"
BASIS = "6-31G(d)"
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
BOHR_TO_ANG = 0.529177210903  # src/lib/units.ts
STEP = 10
MAX_BYTES = 200_000
CONV_PARAMS = {
    "convergence_energy": 1e-7,
    "convergence_grms": 3e-5,
    "convergence_gmax": 4.5e-5,
    "convergence_drms": 1.2e-4,
    "convergence_dmax": 1.8e-4,
}
# anti n-butane, idealized start (C1..C4, then H on C1, C2, C3, C4)
ZMAT = """C
C 1 1.53
C 2 1.53 1 112
C 3 1.53 2 112 1 180
H 1 1.09 2 110 3 60
H 1 1.09 2 110 3 180
H 1 1.09 2 110 3 -60
H 2 1.09 3 109 1 121
H 2 1.09 3 109 1 -121
H 3 1.09 2 109 4 121
H 3 1.09 2 109 4 -121
H 4 1.09 3 110 2 60
H 4 1.09 3 110 2 180
H 4 1.09 3 110 2 -60"""
SYMBOLS = ["C"] * 4 + ["H"] * 10
C3_SIDE = [2, 3, 9, 10, 11, 12, 13]  # C3, C4 and their hydrogens (0-based)


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def make_mol(pos):
    return gto.M(atom=[(s, tuple(map(float, p))) for s, p in zip(SYMBOLS, pos)], unit="Angstrom",
                 basis=BASIS, verbose=0, symmetry=False)


def rhf(mol):
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-10
    mf.max_cycle = 200
    return mf


def quiet_optimize(mf, constraint_text=None):
    """Run geomeTRIC in a temporary directory (optional constraint file) with its log silenced."""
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
        cons = None
        if constraint_text:
            cons = os.path.join(workdir, "constraints.txt")
            with open(cons, "w") as f:
                f.write(constraint_text)
        return geometric_solver.kernel(mf, maxsteps=200, constraints=cons, assert_convergence=False, **CONV_PARAMS)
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


def dihedral(pos, i=0, j=1, k=2, l=3):
    """Signed dihedral in degrees, in [0, 360)."""
    b0 = pos[i] - pos[j]
    b1 = pos[k] - pos[j]
    b2 = pos[l] - pos[k]
    b1n = b1 / np.linalg.norm(b1)
    v = b0 - np.dot(b0, b1n) * b1n
    w = b2 - np.dot(b2, b1n) * b1n
    x = np.dot(v, w)
    y = np.dot(np.cross(b1n, v), w)
    return math.degrees(math.atan2(y, x)) % 360.0


def standard_orientation(pos):
    pos = np.asarray(pos, float)
    mid = (pos[1] + pos[2]) / 2
    pos = pos - mid
    ez = pos[2] - pos[1]
    ez /= np.linalg.norm(ez)
    h = pos[0] - ez * np.dot(pos[0], ez)
    ex = h / np.linalg.norm(h)
    ey = np.cross(ez, ex)
    return pos @ np.array([ex, ey, ez]).T


def rotate_c3_side(pos, delta_deg):
    """Rotate C3, C4 and their H atoms about the C2-C3 axis (standard frame: the z axis)."""
    pos = standard_orientation(pos)
    a = math.radians(delta_deg)
    rot = np.array([[math.cos(a), -math.sin(a), 0.0], [math.sin(a), math.cos(a), 0.0], [0.0, 0.0, 1.0]])
    new = pos.copy()
    new[C3_SIDE] = pos[C3_SIDE] @ rot.T
    return new


def constrained_opt(start, phi):
    target = ((phi + 180.0) % 360.0) - 180.0  # geomeTRIC wants (-180, 180]
    if target == -180.0:
        target = 180.0
    conv, mol_opt = quiet_optimize(rhf(make_mol(start)), f"$set\ndihedral 1 2 3 4 {target:.6f}\n")
    if not conv:
        raise RuntimeError(f"constrained optimization did not converge at {phi} deg")
    pos = standard_orientation(mol_opt.atom_coords() * BOHR_TO_ANG)
    mf = rhf(make_mol(pos))
    e = mf.kernel()
    if not mf.converged:
        raise RuntimeError(f"SCF did not converge at {phi} deg")
    got = dihedral(pos)
    dev = min(abs(got - phi % 360.0), 360.0 - abs(got - phi % 360.0))
    assert dev < 0.05, ("dihedral constraint not satisfied", phi, got)
    return pos, float(e)


def full_opt(start, with_freq):
    """Unconstrained optimization (same criteria); optionally harmonic frequencies (cm^-1) at the result."""
    conv, mol_opt = quiet_optimize(rhf(make_mol(start)))
    if not conv:
        raise RuntimeError("unconstrained optimization did not converge")
    pos = standard_orientation(mol_opt.atom_coords() * BOHR_TO_ANG)
    mf = rhf(make_mol(pos))
    e = mf.kernel()
    if not mf.converged:
        raise RuntimeError("SCF did not converge after unconstrained optimization")
    freqs = None
    if with_freq:
        hess = mf.Hessian().kernel()
        f = np.asarray(thermo.harmonic_analysis(mf.mol, hess)["freq_wavenumber"], dtype=complex)
        freqs = [(float(x.real), float(x.imag)) for x in f]
    return pos, float(e), freqs


def xyz_list(pos):
    return [[s, round(float(p[0]), 5) + 0.0, round(float(p[1]), 5) + 0.0, round(float(p[2]), 5) + 0.0]
            for s, p in zip(SYMBOLS, pos)]


def main():
    t0 = time.time()
    mol0 = gto.M(atom=ZMAT, basis=BASIS, verbose=0, symmetry=False)
    pos = standard_orientation(mol0.atom_coords() * BOHR_TO_ANG)
    assert abs(dihedral(pos) - 180.0) < 1e-6

    result = {}
    pos180, e180 = constrained_opt(pos, 180.0)
    result[180] = (pos180, e180)
    log(f"dihedral 180: E = {e180:.8f} Ha  ({time.time() - t0:.0f} s)")
    mirror = np.diag([1.0, -1.0, 1.0])
    workers = max(1, min(4, os.cpu_count() or 1))
    ctx = multiprocessing.get_context("spawn")
    with ProcessPoolExecutor(max_workers=workers, mp_context=ctx) as pool:
        first = list(range(0, 180, STEP))
        starts = [rotate_c3_side(pos180, phi - 180) for phi in first]
        for phi, (p, e) in zip(first, pool.map(constrained_opt, starts, [float(x) for x in first])):
            result[phi] = (p, e)
            log(f"dihedral {phi:3d}: E = {e:.8f} Ha  ({time.time() - t0:.0f} s)")
        second = list(range(180 + STEP, 361, STEP))
        starts = [result[360 - phi][0] @ mirror for phi in second]
        for phi, (p, e) in zip(second, pool.map(constrained_opt, starts, [float(x) for x in second])):
            result[phi] = (p, e)
            log(f"dihedral {phi:3d}: E = {e:.8f} Ha  (mirror of {360 - phi} deg: "
                f"{(e - result[360 - phi][1]) * HA_TO_KCAL:+.4f} kcal/mol)  ({time.time() - t0:.0f} s)")
        # Unconstrained optimizations: the gauche minimum (from the 70-deg scan structure, with a
        # frequency check) and anti (from the 180-deg scan structure, to check the reference point).
        fut_g = pool.submit(full_opt, result[70][0], True)
        fut_a = pool.submit(full_opt, result[180][0], False)
        g_pos, g_e, g_freqs = fut_g.result()
        a_pos, a_e, _ = fut_a.result()
    log(f"gauche (unconstrained): dihedral = {dihedral(g_pos):.3f} deg, E = {g_e:.8f} Ha  ({time.time() - t0:.0f} s)")
    log(f"anti (unconstrained): dihedral = {dihedral(a_pos):.3f} deg, E = {a_e:.8f} Ha, "
        f"E - E(180 scan point) = {a_e - result[180][1]:+.2e} Ha")

    phis = list(range(0, 361, STEP))
    E = np.array([result[p][1] for p in phis])
    e_anti = result[180][1]
    rel = (E - e_anti) * HA_TO_KCAL

    # ---------------------------------------------------------------- physics checks
    i_anti = phis.index(180)
    assert int(np.argmin(E)) == i_anti and np.all(np.delete(E, i_anti) > e_anti), "anti is not the global minimum"
    assert abs(rel[0] - rel[-1]) < 0.05, ("0 and 360 deg differ", rel[0], rel[-1])
    assert np.isclose(rel.max(), max(rel[0], rel[-1])), "syn (0 deg) is not the maximum"
    for k in range(len(phis)):
        assert abs(rel[k] - rel[len(phis) - 1 - k]) < 0.05, ("profile not symmetric about 180", phis[k])
    local_min = [phis[k] for k in range(1, len(phis) - 1) if rel[k] < rel[k - 1] and rel[k] < rel[k + 1]]
    gauche = [p for p in local_min if p != 180]
    assert len(gauche) == 2 and abs(gauche[0] - 60) <= 15 and abs(gauche[1] - 300) <= 15, local_min
    i_g = phis.index(gauche[0])
    i_b = i_g + int(np.argmax(rel[i_g:i_anti]))  # barrier between gauche and anti
    assert 0 < rel[i_g] < rel[i_b], "gauche minimum / anti-gauche barrier inconsistent"

    gap = float(rel[i_g])
    # anti reference: the constrained 180-deg point must coincide with the unconstrained anti minimum
    assert abs(dihedral(a_pos) - 180.0) < 0.05, dihedral(a_pos)
    assert abs(a_e - e_anti) < 1e-6, ("180-deg scan point is not the anti minimum", a_e, e_anti)
    g_dih = dihedral(g_pos)
    g_rel = (g_e - e_anti) * HA_TO_KCAL
    n_imag = sum(1 for re_, im in g_freqs if abs(im) > 1e-6)
    assert n_imag == 0 and all(re_ > 0 for re_, im in g_freqs), ("gauche is not a minimum", g_freqs[:3])
    assert 50.0 < g_dih < 80.0, g_dih
    assert 0 < g_rel <= gap + 1e-6, ("optimized gauche above the grid value", g_rel, gap)
    assert g_e <= result[phis[i_g]][1] + 1e-8 and g_e <= result[60][1] + 1e-8
    barrier_ag = float(rel[i_b])
    barrier_syn = float(rel[0])
    data = {
        "meta": {
            "method": METHOD,
            "basis": BASIS,
            "program": f"PySCF {pyscf.__version__}",
            "script": SCRIPT,
            "units": {"dihedral": "degree", "energy": "Hartree", "relEnergy": "kcal/mol", "xyz": "Angstrom"},
            "system": "n-butane C4H10, C1-C2-C3-C4 dihedral (0 = syn eclipsed, 180 = anti)",
            "notes": "Relaxed scan: each point is a geomeTRIC optimization with only the C-C-C-C dihedral fixed. "
                     "HF/6-31G(d) chosen for cost; no electron correlation and no dispersion, energies without "
                     "zero-point correction. Points 0-170 deg were started from the optimized anti structure rigidly "
                     "rotated about the central bond; points 190-360 deg from mirror images of the 170-0 deg "
                     "structures; every point was optimized independently. relEnergy is relative to the anti (180 deg) point "
                     "(1 Ha = 627.5094740631 kcal/mol). Gauche minimum and barriers are grid values "
                     f"({STEP} deg step), not interpolated. xyz: middle C-C bond on the z axis "
                     "(C2 -> C3 = +z, midpoint at origin), C1 in the xz plane.",
            "conversion": {"hartreeToKcalPerMol": HA_TO_KCAL},
            "antiEnergy": round(float(e_anti), 8),
            "gaucheDihedral": [float(g) for g in gauche],
            "antiGaucheGap": round(gap, 4),
            "barriers": {
                "antiToGauche": round(barrier_ag, 4),
                "antiToGaucheDihedral": float(phis[i_b]),
                "gaucheToAnti": round(barrier_ag - gap, 4),
                "syn": round(barrier_syn, 4),
                "synFromGauche": round(barrier_syn - gap, 4),
                "note": "antiToGauche and syn are relative to anti; gaucheToAnti and synFromGauche relative "
                        "to the gauche minimum (kcal/mol)",
            },
            "gaucheMinimum": {
                "dihedral": round(g_dih, 2),
                "energy": round(g_e, 8),
                "relEnergy": round(g_rel, 4),
                "lowestFrequency": round(min(re_ for re_, _ in g_freqs), 1),
                "note": "unconstrained HF/6-31G(d) optimization started from the 70-deg scan structure; "
                        "harmonic frequencies all real (no imaginary frequency); relEnergy relative to anti "
                        "(kcal/mol). The 180-deg scan point equals the unconstrained anti minimum "
                        "(energy difference below 1e-6 Ha).",
            },
            "antiGaucheGapNote": f"{STEP}-degree grid value; see gaucheMinimum for the fully optimized minimum",
        },
        "points": [{"dihedral": float(p), "energy": round(float(e), 8), "relEnergy": round(float(r), 4),
                    "xyz": xyz_list(result[p][0])} for p, e, r in zip(phis, E, rel)],
    }
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    assert len(text.encode("utf-8")) <= MAX_BYTES, len(text)
    OUT.write_text(text, encoding="utf-8")

    print(f"n-butane {METHOD}/{BASIS}: {len(phis)} points, {STEP} deg step")
    print(f"  E(anti) = {e_anti:.8f} Ha")
    print(f"  gauche minima at {gauche} deg: {gap:.3f} kcal/mol above anti")
    print(f"  anti -> gauche barrier (at {phis[i_b]} deg): {barrier_ag:.3f} kcal/mol;  syn barrier: {barrier_syn:.3f} kcal/mol")
    print(f"  gauche minimum (unconstrained): dihedral {g_dih:.2f} deg, {g_rel:.4f} kcal/mol above anti, "
          f"lowest frequency {min(re_ for re_, _ in g_freqs):.1f} cm^-1, no imaginary frequency")
    print(f"  anti: unconstrained - 180-deg scan point = {a_e - e_anti:+.2e} Ha")
    print(f"  wrote {OUT.relative_to(ROOT)} ({len(text.encode('utf-8'))} bytes) in {time.time() - t0:.1f} s")


if __name__ == "__main__":
    sys.exit(main())
