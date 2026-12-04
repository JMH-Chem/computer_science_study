#!/usr/bin/env python3
"""HCN <-> HNC transition state and a simple IRC, HF/6-31G(d) (PySCF + geomeTRIC).

1. Start from the highest point of the relaxed scan in public/data/hcn_isomerization.json (H-C-N = 75 deg).
2. Transition-state optimization with geomeTRIC (transition=True), same settings as scripts/gen_hcn_isomerization.py.
3. Analytic Hessian at the TS: harmonic frequencies (exactly one imaginary) and the direction of that mode.
4. IRC: steepest descent in mass-weighted Cartesian coordinates from the TS, both directions, with a fixed
   arc-length step (a plain Euler integrator; production codes use better ones, e.g. Gonzalez-Schlegel).
5. A full optimization from each IRC end point, to see which minimum it belongs to.

Run without arguments:  python scripts/examples/ts_hcn_irc.py
Output -> python/expected/ts_hcn_irc.txt
"""
import os

# Single-threaded arithmetic so that the optimizations (and every printed digit) are reproducible.
for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[_var] = "1"

import json
import math
import shutil
import sys
import tempfile
from pathlib import Path

import numpy as np
from pyscf import gto, lib, scf
from pyscf.geomopt import geometric_solver
from pyscf.hessian import thermo

lib.num_threads(1)

ROOT = Path(__file__).resolve().parent.parent.parent
DATA = ROOT / "public" / "data" / "hcn_isomerization.json"
BASIS = "6-31G(d)"
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts
BOHR_TO_ANG = 0.529177210903  # src/lib/units.ts
SYMBOLS = ["C", "N", "H"]
CONV_PARAMS = {  # same as scripts/gen_hcn_isomerization.py
    "convergence_energy": 1e-8,
    "convergence_grms": 1e-5,
    "convergence_gmax": 1.5e-5,
    "convergence_drms": 4e-5,
    "convergence_dmax": 6e-5,
}
IRC_STEP = 0.05     # arc length per step, amu^(1/2) bohr
IRC_MAX = 400
IRC_GTOL = 2e-3     # stop when |mass-weighted gradient| falls below this (Ha / (amu^(1/2) bohr))


def make_mol(pos_ang):
    return gto.M(atom=[(s, tuple(map(float, p))) for s, p in zip(SYMBOLS, pos_ang)], unit="Angstrom",
                 basis=BASIS, verbose=0, symmetry=False)


def rhf(mol):
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    mf.max_cycle = 200
    return mf


def quiet_optimize(mf, constraint_text=None, **kwargs):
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
        params = dict(CONV_PARAMS)
        params.update(kwargs)
        cons = None
        if constraint_text:
            cons = os.path.join(workdir, "constraints.txt")
            with open(cons, "w") as f:
                f.write(constraint_text)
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


def energy_gradient(pos_ang, dm0=None):
    mf = rhf(make_mol(pos_ang))
    e = mf.kernel(dm0=dm0)
    if not mf.converged:
        raise RuntimeError("SCF did not converge")
    g = mf.nuc_grad_method().kernel()  # Ha/bohr, shape (3, 3)
    return float(e), g, mf.make_rdm1()


def fmt_freq(f):
    f = complex(f)
    return f"{f.imag:.1f}i" if abs(f.imag) > 1e-6 else f"{f.real:.1f}"


def irc_branch(ts_pos_ang, direction_mw, mass, e_ref):
    """Steepest descent in mass-weighted coordinates q = sqrt(m) x, fixed arc-length steps."""
    sq = np.sqrt(np.repeat(mass, 3))
    q = ts_pos_ang.reshape(-1) / BOHR_TO_ANG * sq          # amu^(1/2) bohr
    q = q + IRC_STEP * direction_mw                        # first step along the TS mode
    rows = []
    dm = None
    e_prev = None
    s = IRC_STEP
    for k in range(1, IRC_MAX + 1):
        pos = (q / sq * BOHR_TO_ANG).reshape(3, 3)
        e, g, dm = energy_gradient(pos, dm)
        gq = g.reshape(-1) / sq
        gn = float(np.linalg.norm(gq))
        rows.append((k, s, hcn_angle(pos), (e - e_ref) * HA_TO_KCAL, gn))
        if gn < IRC_GTOL or (e_prev is not None and e > e_prev):
            break
        e_prev = e
        q = q - IRC_STEP * gq / gn
        s += IRC_STEP
    return rows, pos


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    meta = data["meta"]
    e_hcn = meta["reactant"]["energy"]
    e_hnc = meta["product"]["energy"]
    imax = max(range(len(data["points"])), key=lambda i: data["points"][i]["energy"])
    start = np.array([p[1:] for p in data["points"][imax]["xyz"]], dtype=float)

    print("HCN <-> HNC, HF/6-31G(d). Energies relative to E(HCN) from public/data/hcn_isomerization.json")
    print(f"[start] relaxed-scan maximum: H-C-N = {data['points'][imax]['angle']:.1f} deg, "
          f"rel E = {data['points'][imax]['relEnergy']:.3f} kcal/mol")

    # ------------------------------------------------------------------ TS optimization
    conv, mol_ts = quiet_optimize(rhf(make_mol(start)), transition=True, hessian="first+last")
    ts_pos = mol_ts.atom_coords() * BOHR_TO_ANG
    mf_ts = rhf(make_mol(ts_pos))
    e_ts = mf_ts.kernel()
    g_ts = mf_ts.nuc_grad_method().kernel()
    print(f"[TS optimization (geomeTRIC, transition=True)] converged = {conv}")
    print(f"  H-C-N = {hcn_angle(ts_pos):.2f} deg   rel E = {(e_ts - e_hcn) * HA_TO_KCAL:.4f} kcal/mol   "
          f"max |gradient| = {np.abs(g_ts).max():.1e} Ha/bohr")
    print(f"  r(C-N) = {np.linalg.norm(ts_pos[1] - ts_pos[0]):.4f} A   r(C-H) = "
          f"{np.linalg.norm(ts_pos[2] - ts_pos[0]):.4f} A   r(N-H) = {np.linalg.norm(ts_pos[2] - ts_pos[1]):.4f} A")

    # ------------------------------------------------------------------ Hessian at the TS
    hess = mf_ts.Hessian().kernel()
    ha = thermo.harmonic_analysis(mf_ts.mol, hess)
    freqs = ha["freq_wavenumber"]
    n_imag = int(np.sum(np.abs(np.asarray(freqs, dtype=complex).imag) > 1e-6))
    print(f"  harmonic frequencies / cm-1: {'  '.join(fmt_freq(f) for f in freqs)}   "
          f"(imaginary: {n_imag})")

    mass = mf_ts.mol.atom_mass_list(isotope_avg=True)
    sq = np.sqrt(np.repeat(mass, 3))
    hmw = hess.transpose(0, 2, 1, 3).reshape(9, 9) / np.outer(sq, sq)
    hmw = 0.5 * (hmw + hmw.T)
    w, v = np.linalg.eigh(hmw)
    mode = v[:, 0]                                          # most negative curvature, mass-weighted
    cart = (mode / sq).reshape(3, 3)
    share = np.linalg.norm(cart, axis=1) ** 2
    share = share / share.sum()
    print("  imaginary mode, share of Cartesian displacement: "
          + "  ".join(f"{s} {x * 100:.1f}%" for s, x in zip(SYMBOLS, share)))
    probe = 0.02
    a_plus = hcn_angle(ts_pos + probe * cart / np.abs(cart).max())
    if a_plus < hcn_angle(ts_pos):
        mode = -mode                                         # make +mode point toward larger angle (HCN)
    a_plus = hcn_angle(ts_pos + probe * (mode / sq).reshape(3, 3) / np.abs(cart).max())
    a_minus = hcn_angle(ts_pos - probe * (mode / sq).reshape(3, 3) / np.abs(cart).max())
    print(f"  moving along +mode / -mode changes H-C-N from {hcn_angle(ts_pos):.2f} to "
          f"{a_plus:.2f} / {a_minus:.2f} deg")

    # ------------------------------------------------------------------ relaxed scan at the TS angle
    # Constrained optimization (H-C-N fixed, everything else relaxed), as in the scan of the data file,
    # but at the TS angle and two nearby angles: is the continuous relaxed-scan maximum the TS energy?
    ts_angle = hcn_angle(ts_pos)
    print("[relaxed scan points near the TS (H-C-N fixed, other coordinates optimized)]")
    for ang in (76.0, round(ts_angle, 3), 79.0):
        cons = f"$set\nangle 3 1 2 {ang:.6f}\n"
        conv_c, mol_c = quiet_optimize(rhf(make_mol(ts_pos)), constraint_text=cons)
        pos_c = mol_c.atom_coords() * BOHR_TO_ANG
        e_c = rhf(make_mol(pos_c)).kernel()
        print(f"  H-C-N = {hcn_angle(pos_c):7.3f} deg   converged = {conv_c}   rel E = {(e_c - e_hcn) * HA_TO_KCAL:.4f} kcal/mol")

    # ------------------------------------------------------------------ IRC, both directions
    for label, sign, target, e_target in (("toward larger angle", 1.0, "HCN", e_hcn),
                                          ("toward smaller angle", -1.0, "HNC", e_hnc)):
        rows, end = irc_branch(ts_pos, sign * mode, mass, e_hcn)
        print(f"[IRC {label}] step {IRC_STEP} amu^1/2 bohr, {len(rows)} gradient evaluations")
        print("     s   H-C-N/deg   rel E/kcal/mol   |g_mw|")
        show = sorted(set([0, 1, 3, 7, 15, 31, 63, 127, len(rows) - 1]) & set(range(len(rows))))
        for i in show:
            k, s, ang, rel, gn = rows[i]
            print(f"  {s:5.2f}   {ang:8.2f}   {rel:12.3f}   {gn:.1e}")
        conv_end, mol_end = quiet_optimize(rhf(make_mol(end)))
        pos = mol_end.atom_coords() * BOHR_TO_ANG
        e_end = rhf(make_mol(pos)).kernel()
        print(f"  full optimization from the IRC end point: converged = {conv_end}, H-C-N = {hcn_angle(pos):.2f} deg, "
              f"rel E = {round((e_end - e_hcn) * HA_TO_KCAL, 3) + 0.0:.3f} kcal/mol")
        print(f"  -> same minimum as {target} in the data file: |dE| = {abs(e_end - e_target) * HA_TO_KCAL:.4f} kcal/mol")


if __name__ == "__main__":
    main()
