#!/usr/bin/env python3
"""HCN <-> HNC isomerization: relaxed scan along the H-C-N angle, HF/6-31G(d) (PySCF + geomeTRIC).

Run without arguments from anywhere:  python scripts/gen_hcn_isomerization.py
Output: public/data/hcn_isomerization.json. Progress goes to stderr, a summary to stdout.

Reaction coordinate: the H-C-N angle. 180 deg = linear HCN; as the angle decreases the H atom
swings around the C-N bond towards N; 0 deg = linear HNC (H on the far side of N).
The two end points (180 and 0 deg) are full, unconstrained optimizations of HCN and HNC.
Every interior point is a constrained optimization (geomeTRIC `$set angle`) of all other
coordinates at a fixed angle, started from the previous point's structure with H rotated to
the new angle. After the scan, a transition-state optimization (geomeTRIC, transition=True)
is started from the scan maximum and verified with an analytic Hessian (exactly one imaginary
frequency); it is stored as `meta.ts` only if that check passes.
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
from pyscf import gto, scf
from pyscf.geomopt import geometric_solver
from pyscf.hessian import thermo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "hcn_isomerization.json"
SCRIPT = "scripts/gen_hcn_isomerization.py"

METHOD = "HF"
BASIS = "6-31G(d)"
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
BOHR_TO_ANG = 0.529177210903  # src/lib/units.ts
STEP = 5  # degrees between scan points
MAX_BYTES = 200_000
CONV_PARAMS = {
    "convergence_energy": 1e-8,
    "convergence_grms": 1e-5,
    "convergence_gmax": 1.5e-5,
    "convergence_drms": 4e-5,
    "convergence_dmax": 6e-5,
}
SYMBOLS = ["C", "N", "H"]  # fixed atom order


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def make_mol(pos):
    return gto.M(atom=[(s, tuple(map(float, p))) for s, p in zip(SYMBOLS, pos)], unit="Angstrom",
                 basis=BASIS, verbose=0, symmetry=False)


def rhf(mol):
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    mf.max_cycle = 200
    return mf


def quiet_optimize(mf, constraint_text=None, **kwargs):
    """Run geomeTRIC in a temporary directory (constraint file included) with its log silenced."""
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
        params = dict(CONV_PARAMS)
        params.update(kwargs)
        return geometric_solver.kernel(mf, maxsteps=200, constraints=cons, assert_convergence=False, **params)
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


def hcn_angle(pos):
    a = pos[2] - pos[0]
    b = pos[1] - pos[0]
    c = np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))
    return math.degrees(math.acos(max(-1.0, min(1.0, c))))


def standard_orientation(pos):
    """C at origin, N on +z, H in the xz plane with x >= 0."""
    pos = np.asarray(pos, float) - pos[0]
    ez = pos[1] / np.linalg.norm(pos[1])
    h = pos[2] - ez * np.dot(pos[2], ez)
    if np.linalg.norm(h) < 1e-8:  # linear: any perpendicular
        h = np.array([1.0, 0.0, 0.0]) - ez * ez[0]
        if np.linalg.norm(h) < 1e-8:
            h = np.array([0.0, 1.0, 0.0]) - ez * ez[1]
    ex = h / np.linalg.norm(h)
    ey = np.cross(ez, ex)
    out = pos @ np.array([ex, ey, ez]).T
    out[np.abs(out) < 5e-6] = 0.0
    return out


def place_h(pos, angle_deg):
    """Keep C, N (standard orientation); rotate H about C in the xz plane to the given H-C-N angle."""
    pos = standard_orientation(pos)
    r_ch = np.linalg.norm(pos[2])
    a = math.radians(angle_deg)
    new = pos.copy()
    new[2] = [r_ch * math.sin(a), 0.0, r_ch * math.cos(a)]
    return new


def optimize(pos, angle=None, **kwargs):
    mol = make_mol(pos)
    cons = None if angle is None else f"$set\nangle 3 1 2 {angle:.6f}\n"
    conv, mol_opt = quiet_optimize(rhf(mol), constraint_text=cons, **kwargs)
    if not conv:
        raise RuntimeError(f"optimization did not converge (angle={angle})")
    new = mol_opt.atom_coords() * BOHR_TO_ANG
    mf = rhf(make_mol(new))
    e = mf.kernel()
    if not mf.converged:
        raise RuntimeError(f"final SCF did not converge (angle={angle})")
    return standard_orientation(new), float(e), mf


def frequencies(mf):
    hess = mf.Hessian().kernel()
    freq = np.asarray(thermo.harmonic_analysis(mf.mol, hess)["freq_wavenumber"], dtype=complex)
    return freq


def xyz_list(pos):
    return [[s, round(float(p[0]), 5) + 0.0, round(float(p[1]), 5) + 0.0, round(float(p[2]), 5) + 0.0]
            for s, p in zip(SYMBOLS, pos)]


def main():
    t0 = time.time()
    # ---------------------------------------------------------------- end points (full optimization)
    hcn0 = np.array([[0.0, 0.0, 0.0], [0.0, 0.0, 1.15], [0.0, 0.0, -1.07]])
    hnc0 = np.array([[0.0, 0.0, 0.0], [0.0, 0.0, 1.17], [0.0, 0.0, 2.16]])
    hcn_pos, e_hcn, mf_hcn = optimize(hcn0)
    log(f"HCN full optimization: E = {e_hcn:.8f} Ha, angle = {hcn_angle(hcn_pos):.3f}")
    hnc_pos, e_hnc, mf_hnc = optimize(hnc0)
    log(f"HNC full optimization: E = {e_hnc:.8f} Ha, angle = {hcn_angle(hnc_pos):.3f}")
    assert hcn_angle(hcn_pos) > 179.9, "HCN minimum is not linear"
    assert hcn_angle(hnc_pos) < 0.1, "HNC minimum is not linear"
    for name, mf in (("HCN", mf_hcn), ("HNC", mf_hnc)):
        f = frequencies(mf)
        assert np.all(np.abs(f.imag) < 1e-6) and np.all(f.real > 0), (name, f)
        log(f"  {name} frequencies: " + " ".join(f"{x.real:.1f}" for x in f))

    # ---------------------------------------------------------------- relaxed scan
    points = [(180.0, hcn_pos, e_hcn)]
    pos = hcn_pos
    for angle in range(180 - STEP, 0, -STEP):
        start = place_h(pos, angle)
        pos, e, _ = optimize(start, angle=float(angle))
        got = hcn_angle(pos)
        assert abs(got - angle) < 1e-2, ("constraint not satisfied", angle, got)
        points.append((float(angle), pos, e))
        log(f"angle {angle:5.1f}: E = {e:.8f} Ha  rel = {(e - e_hcn) * HA_TO_KCAL:8.3f} kcal/mol  "
            f"r(CN) = {np.linalg.norm(pos[1]):.4f}  ({time.time() - t0:.0f} s)")
    points.append((0.0, hnc_pos, e_hnc))

    energies = np.array([p[2] for p in points])
    rel = (energies - e_hcn) * HA_TO_KCAL
    angles = np.array([p[0] for p in points])

    # ---------------------------------------------------------------- physics checks
    assert abs(energies[0] - e_hcn) < 1e-4 and abs(energies[-1] - e_hnc) < 1e-4
    # the nearest constrained points must connect smoothly to the full optimizations
    assert energies[1] >= e_hcn - 1e-6 and energies[-2] >= e_hnc - 1e-6, "end point is not the minimum"
    assert np.all(energies >= e_hcn - 1e-6), "a scan point lies below the HCN minimum"
    d = np.sign(np.diff(rel))
    i_max = int(np.argmax(rel))
    assert 0 < i_max < len(points) - 1, "maximum on the scan edge"
    assert np.all(d[:i_max] > 0) and np.all(d[i_max:] < 0), "profile does not have exactly one interior maximum"
    assert rel[-1] > 0, "HNC not above HCN"

    # ---------------------------------------------------------------- transition state (optional)
    ts = None
    try:
        ts_pos, e_ts, mf_ts = optimize(points[i_max][1], transition=True, hessian="first+last")
        f = frequencies(mf_ts)
        n_imag = int(np.sum(np.abs(f.imag) > 1e-6))
        log(f"TS optimization: E = {e_ts:.8f} Ha, angle = {hcn_angle(ts_pos):.3f}, frequencies = "
            + " ".join(f"{x.imag:.1f}i" if abs(x.imag) > 1e-6 else f"{x.real:.1f}" for x in f))
        if n_imag == 1 and e_ts >= energies.max() - 1e-6:
            ts = {
                "energy": round(e_ts, 8),
                "relEnergy": round((e_ts - e_hcn) * HA_TO_KCAL, 4),
                "angle": round(hcn_angle(ts_pos), 3),
                "imaginaryFrequency": round(float(max(abs(x.imag) for x in f)), 1),
                "xyz": xyz_list(ts_pos),
            }
        else:
            log(f"  TS rejected: {n_imag} imaginary frequencies, E_ts - E_scanmax = {e_ts - energies.max():.2e} Ha")
    except RuntimeError as exc:
        log(f"  TS optimization failed: {exc}")

    meta = {
        "method": METHOD,
        "basis": BASIS,
        "program": f"PySCF {pyscf.__version__}",
        "script": SCRIPT,
        "units": {"angle": "degree", "energy": "Hartree", "relEnergy": "kcal/mol", "xyz": "Angstrom"},
        "system": "HCN <-> HNC (closed-shell singlet, RHF)",
        "notes": "Relaxed scan: at each fixed H-C-N angle all other coordinates are optimized with geomeTRIC. "
                 "The 180 deg and 0 deg points are unconstrained optimizations of HCN and HNC. "
                 "relEnergy is relative to the HCN minimum (1 Ha = 627.5094740631 kcal/mol). "
                 "xyz: C at origin, N on +z, H in the xz plane (x >= 0). Energies without zero-point correction.",
        "conversion": {"hartreeToKcalPerMol": HA_TO_KCAL},
        "reactant": {"name": "HCN", "energy": round(e_hcn, 8), "xyz": xyz_list(hcn_pos)},
        "product": {"name": "HNC", "energy": round(e_hnc, 8), "relEnergy": round(float(rel[-1]), 4),
                    "xyz": xyz_list(hnc_pos)},
        "maxPoint": {"angle": float(angles[i_max]), "energy": round(float(energies[i_max]), 8),
                     "relEnergy": round(float(rel[i_max]), 4),
                     "note": "highest point of the relaxed scan: an approximation to the transition state, "
                             "not a located saddle point"},
    }
    if ts is not None:
        ts["note"] = "saddle point from geomeTRIC transition-state optimization started at maxPoint; " \
                     "analytic Hessian has exactly one imaginary frequency"
        meta["ts"] = ts
    data = {
        "meta": meta,
        "coordinate": {"name": "H–C–N 각도", "unit": "deg"},
        "points": [{"angle": float(a), "energy": round(float(e), 8), "relEnergy": round(float(r), 4),
                    "xyz": xyz_list(p)} for (a, p, e), r in zip(points, rel)],
    }
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    assert len(text.encode("utf-8")) <= MAX_BYTES
    OUT.write_text(text, encoding="utf-8")

    print(f"HCN/HNC {METHOD}/{BASIS}: {len(points)} scan points, {STEP} deg step")
    print(f"  E(HCN) = {e_hcn:.8f} Ha, E(HNC) = {e_hnc:.8f} Ha, HNC - HCN = {rel[-1]:.3f} kcal/mol")
    print(f"  scan maximum: angle {angles[i_max]:.0f} deg, {rel[i_max]:.3f} kcal/mol above HCN "
          f"({rel[i_max] - rel[-1]:.3f} above HNC)")
    if ts:
        print(f"  TS: angle {ts['angle']:.2f} deg, {ts['relEnergy']:.3f} kcal/mol, "
              f"imaginary frequency {ts['imaginaryFrequency']:.1f}i cm^-1")
    else:
        print("  TS: not located (omitted)")
    print(f"  wrote {OUT.relative_to(ROOT)} ({len(text.encode('utf-8'))} bytes) in {time.time() - t0:.1f} s")


if __name__ == "__main__":
    sys.exit(main())
