#!/usr/bin/env python3
"""H2 dissociation curves (RHF, UHF, FCI, CASSCF(2,2)) in cc-pVDZ with PySCF.

Run without arguments from anywhere:  python scripts/gen_h2_dissociation.py
Output: public/data/h2_dissociation.json (deterministic: fixed grid, tight convergence,
energies rounded to 1e-8 Ha). Progress goes to stderr, a summary to stdout.

UHF: at every R the calculation is started twice -- from the RHF density and from a
broken-symmetry guess (alpha electron on atom A, beta electron on atom B, built from the
H-atom UHF density) -- and each solution is followed through internal stability analysis.
The lowest converged, stable solution is kept. Near equilibrium both collapse to the RHF
solution; beyond the Coulson-Fischer point the broken-symmetry solution is lower.
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import pyscf
from pyscf import fci, gto, mcscf, scf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "h2_dissociation.json"
SCRIPT = "scripts/gen_h2_dissociation.py"

BASIS = "cc-pVDZ"
R_MIN, R_MAX, R_STEP = 0.40, 4.00, 0.05  # Angstrom
CONV_TOL = 1e-11
CF_THRESHOLD = 1e-6  # Ha: RHF - UHF above this -> symmetry broken
MAX_BYTES = 200_000


def log(msg):
    print(msg, file=sys.stderr, flush=True)


def r8(x):
    return round(float(x), 8)


def make_mol(R):
    return gto.M(atom=[("H", (0.0, 0.0, 0.0)), ("H", (0.0, 0.0, float(R)))], basis=BASIS,
                 unit="Angstrom", verbose=0, symmetry=False)


def hydrogen_atom():
    """UHF for one H atom (exact within the basis: one electron)."""
    mol = gto.M(atom=[("H", (0.0, 0.0, 0.0))], basis=BASIS, spin=1, verbose=0, symmetry=False)
    mf = scf.UHF(mol)
    mf.conv_tol = CONV_TOL
    e = mf.kernel()
    assert mf.converged, "H atom UHF did not converge"
    return mf, float(e)


def run_rhf(mol):
    mf = scf.RHF(mol)
    mf.conv_tol = CONV_TOL
    mf.max_cycle = 200
    mf.kernel()
    assert mf.converged, "RHF did not converge"
    return mf


def follow_stability(mf, max_iter=10):
    """Re-converge from the unstable direction until UHF is internally stable."""
    for _ in range(max_iter):
        mo_new, _, stable, _ = mf.stability(internal=True, external=False, return_status=True)
        if stable:
            return mf
        dm = mf.make_rdm1(mo_new, mf.mo_occ)
        mf.kernel(dm0=dm)
        if not mf.converged:
            raise RuntimeError("UHF did not converge after stability rotation")
    raise RuntimeError("UHF stability following did not terminate")


def run_uhf(mol, rhf, atom_dm):
    """Lowest stable UHF among an RHF-start and a broken-symmetry start."""
    nao_atom = atom_dm[0].shape[0]
    nao = mol.nao_nr()
    assert nao == 2 * nao_atom
    # Broken-symmetry guess: atom A carries the alpha electron, atom B the beta electron.
    da = np.zeros((nao, nao))
    db = np.zeros((nao, nao))
    da[:nao_atom, :nao_atom] = atom_dm[0]
    db[:nao_atom, :nao_atom] = atom_dm[1]
    da[nao_atom:, nao_atom:] = atom_dm[1]
    db[nao_atom:, nao_atom:] = atom_dm[0]
    dm_rhf = rhf.make_rdm1() / 2
    candidates = []
    for name, dm0 in (("rhf-start", np.array([dm_rhf, dm_rhf])), ("broken-symmetry", np.array([da, db]))):
        mf = scf.UHF(mol)
        mf.conv_tol = CONV_TOL
        mf.max_cycle = 300
        mf.kernel(dm0=dm0)
        if not mf.converged:
            raise RuntimeError(f"UHF ({name}) did not converge")
        mf = follow_stability(mf)
        candidates.append(mf)
    best = min(candidates, key=lambda m: m.e_tot)
    s2 = float(best.spin_square()[0])
    return float(best.e_tot), s2


def run_casscf(rhf):
    mc = mcscf.CASSCF(rhf, 2, 2)
    mc.conv_tol = 1e-10
    mc.verbose = 0
    mc.kernel()
    assert mc.converged, "CASSCF did not converge"
    return float(mc.e_tot)


def run_fci(rhf):
    cis = fci.FCI(rhf)
    cis.conv_tol = 1e-12
    e, _ = cis.kernel()
    return float(e)


def main():
    t0 = time.time()
    n = int(round((R_MAX - R_MIN) / R_STEP)) + 1
    grid = [round(R_MIN + i * R_STEP, 2) for i in range(n)]

    atom_mf, e_h = hydrogen_atom()
    atom_dm = atom_mf.make_rdm1()
    atom_limit = 2 * e_h

    curves = {"RHF": [], "UHF": [], "FCI": [], "CASSCF(2,2)": []}
    s2 = []
    for R in grid:
        mol = make_mol(R)
        rhf = run_rhf(mol)
        e_uhf, s2_uhf = run_uhf(mol, rhf, atom_dm)
        e_cas = run_casscf(rhf)
        e_fci = run_fci(rhf)
        curves["RHF"].append(float(rhf.e_tot))
        curves["UHF"].append(e_uhf)
        curves["CASSCF(2,2)"].append(e_cas)
        curves["FCI"].append(e_fci)
        s2.append(s2_uhf)
        log(f"R={R:.2f}  RHF={rhf.e_tot:.8f}  UHF={e_uhf:.8f} <S2>={s2_uhf:.4f}  "
            f"CAS={e_cas:.8f}  FCI={e_fci:.8f}")

    # ---------------------------------------------------------------- physics checks
    tol = 1e-8
    E = {k: np.array(v) for k, v in curves.items()}
    S2 = np.array(s2)
    for i, R in enumerate(grid):
        assert E["FCI"][i] <= E["CASSCF(2,2)"][i] + tol, ("FCI > CASSCF", R)
        assert E["CASSCF(2,2)"][i] <= E["RHF"][i] + tol, ("CASSCF > RHF", R)
        assert E["FCI"][i] <= E["UHF"][i] + tol, ("FCI > UHF", R)
        assert E["UHF"][i] <= E["RHF"][i] + tol, ("UHF > RHF", R)
    last = -1
    for k in ("FCI", "UHF", "CASSCF(2,2)"):
        assert abs(E[k][last] - atom_limit) < 1e-3, (k, E[k][last], atom_limit)
    assert E["RHF"][last] - atom_limit > 0.1, ("RHF not clearly above the atom limit", E["RHF"][last])

    i_eq = int(np.argmin(E["FCI"]))
    assert 0 < i_eq < len(grid) - 1, "FCI minimum on the grid edge"
    diff = E["RHF"] - E["UHF"]
    broken = np.nonzero(diff > CF_THRESHOLD)[0]
    assert broken.size > 0, "UHF never broke symmetry"
    i_cf = int(broken[0])
    assert np.all(diff[i_cf:] > CF_THRESHOLD), "UHF returned to RHF after the Coulson-Fischer point"
    assert i_cf > i_eq, "symmetry broken already at equilibrium"
    assert np.all(np.abs(diff[: i_cf]) <= CF_THRESHOLD), "UHF differs from RHF before the CF point"
    assert np.all(np.abs(S2[: i_cf]) < 1e-6), "<S2> nonzero before the CF point"
    assert S2[last] > 0.99 and S2[last] <= 1.0 + 1e-6, S2[last]
    assert np.all(np.diff(S2) > -1e-6), "<S2> not non-decreasing"

    data = {
        "meta": {
            "method": ["RHF", "UHF", "FCI", "CASSCF(2,2)"],
            "basis": BASIS,
            "program": f"PySCF {pyscf.__version__}",
            "script": SCRIPT,
            "units": {"R": "Angstrom", "energy": "Hartree", "uhfS2": "dimensionless (<S^2>, hbar^2 = 1)"},
            "system": "H2, singlet ground state",
            "notes": "UHF: lowest internally stable solution from an RHF start and a broken-symmetry "
                     "(alpha on one H, beta on the other) start. FCI and CASSCF(2,2) use RHF orbitals "
                     "as the starting point. atomLimit = 2 x UHF energy of an H atom in the same basis "
                     "(exact for one electron in this basis).",
            "equilibrium": {"R": grid[i_eq], "E": r8(E["FCI"][i_eq]), "method": "FCI", "note": "grid minimum"},
            "cfPoint": {"R": grid[i_cf], "threshold": CF_THRESHOLD,
                        "note": "first grid point where E(RHF) - E(UHF) > threshold (Coulson-Fischer point)"},
        },
        "R": grid,
        "curves": {k: [r8(x) for x in curves[k]] for k in ("RHF", "UHF", "FCI", "CASSCF(2,2)")},
        "uhfS2": [round(max(0.0, float(x)), 6) for x in s2],
        "atomLimit": r8(atom_limit),
    }
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    assert len(text.encode("utf-8")) <= MAX_BYTES, "JSON too large"
    OUT.write_text(text, encoding="utf-8")

    print(f"H2 / {BASIS}: {len(grid)} points, R = {grid[0]}-{grid[-1]} A")
    print(f"  FCI minimum: R = {grid[i_eq]:.2f} A, E = {E['FCI'][i_eq]:.8f} Ha")
    print(f"  Coulson-Fischer point (first grid R with RHF-UHF > {CF_THRESHOLD:g} Ha): {grid[i_cf]:.2f} A")
    print(f"  atomLimit = {atom_limit:.8f} Ha;  at R={grid[-1]}: RHF-limit = {E['RHF'][last] - atom_limit:.4f} Ha, "
          f"FCI-limit = {E['FCI'][last] - atom_limit:.2e} Ha, <S2>(UHF) = {S2[last]:.4f}")
    print(f"  wrote {OUT.relative_to(ROOT)} ({len(text.encode('utf-8'))} bytes) in {time.time() - t0:.1f} s")


if __name__ == "__main__":
    sys.exit(main())
