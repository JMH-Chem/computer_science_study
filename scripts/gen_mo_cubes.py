#!/usr/bin/env python3
"""Generate MO cube files, xyz files and mo_index.json with PySCF (RHF/STO-3G).

Run without arguments from anywhere:  python scripts/gen_mo_cubes.py
Output is deterministic: fixed geometries, tight SCF convergence, a sign
convention for MO phases and fixed-precision cube values.
"""
from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path

import numpy as np
import pyscf
from pyscf import gto, scf
from pyscf.tools import cubegen

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"
CUBE_DIR = DATA / "cubes"
XYZ_DIR = DATA / "xyz"

BASIS = "STO-3G"
BOHR = 0.52917721092  # Angstrom per bohr (PySCF's value, used for the margin conversion)
MARGIN_ANG = 3.0
MAX_GRID = 40
TARGET_SPACING_ANG = 0.2
MAX_CUBE_BYTES = 1_500_000
MAX_DATA_BYTES = 15_000_000
DEGENERACY_TOL = 1e-6  # Hartree


# ---------------------------------------------------------------- geometries
def geom_h2():
    return [("H", (-0.37, 0.0, 0.0)), ("H", (0.37, 0.0, 0.0))]  # R = 0.74 A


def geom_h2o():
    r, ang = 0.958, math.radians(104.5)
    half = ang / 2
    return [
        ("O", (0.0, 0.0, 0.0)),
        ("H", (r * math.sin(half), r * math.cos(half), 0.0)),
        ("H", (-r * math.sin(half), r * math.cos(half), 0.0)),
    ]


def geom_ethylene():
    cc, ch, ang = 1.339, 1.087, math.radians(121.3)  # ang = H-C=C
    x = cc / 2
    # Angle measured from the +x axis for the carbon at +x: 180 deg - angle(H-C-C).
    t = math.pi - ang
    atoms = [("C", (x, 0.0, 0.0)), ("C", (-x, 0.0, 0.0))]
    for sx in (1, -1):
        for sy in (1, -1):
            atoms.append(("H", (sx * (x + ch * math.cos(t)), sy * ch * math.sin(t), 0.0)))
    return atoms


def geom_butadiene():
    """Planar s-trans 1,3-butadiene. C1=C2 1.34, C2-C3 1.46, C-H 1.09 A, angle C-C-C 123 deg.

    These are idealised textbook-level values (not a specific reference geometry).
    """
    cdc, cc, ch = 1.34, 1.46, 1.09
    ccc = math.radians(123.0)
    c2 = np.array([0.0, 0.0, 0.0])
    c3 = np.array([cc, 0.0, 0.0])
    c1 = c2 + cdc * np.array([math.cos(ccc), math.sin(ccc), 0.0])
    c4 = c3 + cdc * np.array([-math.cos(ccc), -math.sin(ccc), 0.0])  # s-trans: mirrored through the C2-C3 midpoint

    def unit(v):
        return v / np.linalg.norm(v)

    def rot(v, a):
        c, s = math.cos(a), math.sin(a)
        return np.array([c * v[0] - s * v[1], s * v[0] + c * v[1], 0.0])

    atoms = [("C", c1), ("C", c2), ("C", c3), ("C", c4)]
    # internal CH: opposite to the sum of the two C-C unit vectors
    atoms.append(("H", c2 - ch * unit(unit(c1 - c2) + unit(c3 - c2))))
    atoms.append(("H", c3 - ch * unit(unit(c4 - c3) + unit(c2 - c3))))
    # terminal CH2: two H at +-120 deg from the C-C bond direction
    for c, nb in ((c1, c2), (c4, c3)):
        d = unit(nb - c)
        atoms.append(("H", c + ch * rot(d, math.radians(120))))
        atoms.append(("H", c + ch * rot(d, -math.radians(120))))
    # centre at the origin (xy plane stays z = 0)
    cen = np.mean([a[1] for a in atoms if a[0] == "C"], axis=0)
    return [(s, tuple(float(v) for v in (np.array(p) - cen))) for s, p in atoms]


def geom_benzene():
    rc, rh = 1.397, 1.397 + 1.084
    atoms = []
    for k in range(6):
        a = math.radians(60 * k)
        atoms.append(("C", (rc * math.cos(a), rc * math.sin(a), 0.0)))
    for k in range(6):
        a = math.radians(60 * k)
        atoms.append(("H", (rh * math.cos(a), rh * math.sin(a), 0.0)))
    return atoms


# id, Korean name, English name, formula, geometry, mode ('all' = every MO, 'pi' = pi MOs)
MOLECULES = [
    ("h2", "수소 분자", "Hydrogen", "H2", geom_h2, "all"),
    ("h2o", "물", "Water", "H2O", geom_h2o, "all"),
    ("ethylene", "에틸렌", "Ethylene", "C2H4", geom_ethylene, "pi"),
    ("butadiene", "1,3-부타디엔 (s-trans)", "1,3-Butadiene (s-trans)", "C4H6", geom_butadiene, "pi"),
    ("benzene", "벤젠", "Benzene", "C6H6", geom_benzene, "pi"),
]


# ---------------------------------------------------------------- helpers
def format_formula(atoms):
    counts = {}
    for s, _ in atoms:
        counts[s] = counts.get(s, 0) + 1
    order = ["C", "H"] + sorted(k for k in counts if k not in ("C", "H"))
    if "C" not in counts:
        order = sorted(counts)
    return "".join(f"{k}{counts[k] if counts[k] > 1 else ''}" for k in order if k in counts)


def write_xyz(path, name, atoms):
    lines = [str(len(atoms)), f"{name} RHF/{BASIS} input geometry (Angstrom)"]
    for s, (x, y, z) in atoms:
        lines.append(f"{s:2s} {x: .6f} {y: .6f} {z: .6f}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def fix_sign(vec):
    """Deterministic phase: the first AO (in basis order) with |c| > 0.3 max|c| gets a positive coefficient.

    (argmax is unstable when symmetry-equivalent coefficients tie.)
    """
    i = int(np.argmax(np.abs(vec) > 0.3 * np.abs(vec).max()))
    return -vec if vec[i] < 0 else vec


def canonical_basis(coeffs, energies, ovlp, tol=DEGENERACY_TOL):
    """Replace every degenerate MO group by a reproducible basis.

    PySCF returns an arbitrary rotation inside a degenerate subspace (it changes from run to run).
    Each group is rebuilt by projecting AO basis functions, taken in AO order, onto the subspace
    and Gram-Schmidt orthonormalising in the overlap metric. The span (and hence the physics)
    is unchanged; only the arbitrary rotation is fixed.
    """
    out = coeffs.copy()
    n = coeffs.shape[1]
    i = 0
    while i < n:
        j = i + 1
        while j < n and abs(energies[j] - energies[i]) < tol:
            j += 1
        g = j - i
        if g > 1:
            sub = coeffs[:, i:j]
            new = []
            for a in range(coeffs.shape[0]):
                v = sub @ (sub.T @ ovlp[:, a])
                for u in new:
                    v = v - u * (u @ ovlp @ v)
                nrm = math.sqrt(float(v @ ovlp @ v))
                if nrm > 1e-3:
                    new.append(v / nrm)
                if len(new) == g:
                    break
            assert len(new) == g, "could not build a canonical degenerate basis"
            out[:, i:j] = np.array(new).T
        i = j
    return out


def pz_weight(mol, mo_coeff_col, ovlp):
    """Fraction of the MO norm carried by pz AOs (antisymmetric under z -> -z in a z=0 plane)."""
    pz = np.array([("pz" in lab) for lab in mol.ao_labels()])
    c = mo_coeff_col
    tot = float(c @ ovlp @ c)
    # Mulliken-style: restrict to pz AOs; for a planar molecule sigma and pi do not mix,
    # so the pz block is the full pi part.
    cp = np.where(pz, c, 0.0)
    return float(cp @ ovlp @ cp) / tot


def cube_dims(mol):
    coords = mol.atom_coords() * BOHR
    ext = coords.max(axis=0) - coords.min(axis=0) + 2 * MARGIN_ANG
    return [int(min(MAX_GRID, math.ceil(e / TARGET_SPACING_ANG) + 1)) for e in ext]


def rewrite_cube(path, title):
    """Re-write PySCF's cube with deterministic comments and 5-significant-digit values."""
    lines = path.read_text().splitlines()
    natm = abs(int(lines[2].split()[0]))
    header = lines[3 : 6 + natm]
    nx, ny, nz = (int(lines[3 + i].split()[0]) for i in range(3))
    vals = np.array(" ".join(lines[6 + natm :]).split(), dtype=float)
    assert vals.size == nx * ny * nz, (vals.size, nx, ny, nz)
    out = [title, "Orbital value psi(r) in atomic units (bohr^-3/2); outer loop x, then y, then z", lines[2]]
    out += header
    # Flush numerical noise (|psi| < 1e-8 a.u. is far below any isovalue) so the output is bit-reproducible.
    vals = np.where(np.abs(vals) < 1e-8, 0.0, vals)
    body = [f"{v:.4e}" for v in vals]
    for i in range(0, len(body), 6):
        out.append(" ".join(body[i : i + 6]))
    path.write_text("\n".join(out) + "\n", encoding="utf-8")


def occ_label(i, homo):
    d = i - homo
    if d == 0:
        return "HOMO"
    if d == 1:
        return "LUMO"
    return f"HOMO{d:+d}" if d < 0 else f"LUMO+{d - 1}"


# ---------------------------------------------------------------- main
def run_molecule(mid, name_ko, name_en, formula_hint, geom_fn, mode):
    atoms = geom_fn()
    mol = gto.M(atom=[(s, tuple(map(float, p))) for s, p in atoms], basis=BASIS, unit="Angstrom", verbose=0, symmetry=False)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-12
    mf.max_cycle = 200
    mf.kernel()
    assert mf.converged, f"SCF did not converge for {mid}"

    nocc = int(np.sum(mf.mo_occ > 0))
    homo = nocc - 1
    nmo = mf.mo_coeff.shape[1]
    ovlp = mol.intor("int1e_ovlp")
    coeffs = canonical_basis(mf.mo_coeff, mf.mo_energy, ovlp)
    coeffs = np.array([fix_sign(coeffs[:, i]) for i in range(nmo)]).T

    pi_flags = [False] * nmo
    if mode == "pi":
        for i in range(nmo):
            w = pz_weight(mol, coeffs[:, i], ovlp)
            assert w < 1e-8 or w > 1 - 1e-8, f"{mid} MO {i}: mixed sigma/pi (pz weight {w})"
            pi_flags[i] = w > 0.5
        sel = [i for i in range(nmo) if pi_flags[i] or i in (homo, homo + 1)]
    else:
        sel = list(range(nmo))

    write_xyz(XYZ_DIR / f"{mid}.xyz", name_en, atoms)
    nx, ny, nz = cube_dims(mol)
    margin_bohr = MARGIN_ANG / BOHR

    pi_idx = [i for i in sel if pi_flags[i]]
    orbitals = []
    for i in sel:
        if pi_flags[i]:
            label = f"π{pi_idx.index(i) + 1}"
        else:
            label = occ_label(i, homo)
        role = occ_label(i, homo) if i in (homo, homo + 1) else None
        fname = f"cubes/{mid}_{label.replace('+', 'p').replace('-', 'm').replace('π', 'pi')}.cube"
        cube_path = DATA / fname
        cubegen.orbital(mol, str(cube_path), coeffs[:, i], nx=nx, ny=ny, nz=nz, margin=margin_bohr)
        rewrite_cube(cube_path, f"{name_en} MO {label} (RHF/{BASIS})")
        size = cube_path.stat().st_size
        assert size <= MAX_CUBE_BYTES, f"{fname} is {size} bytes"
        orbitals.append(
            {
                "index": int(i + 1),
                "label": label,
                "role": role,
                "energy": round(float(mf.mo_energy[i]), 8),
                "occupation": int(round(float(mf.mo_occ[i]))),
                "isPi": bool(pi_flags[i]),
                "file": fname,
            }
        )

    if mid == "benzene":
        e = [o["energy"] for o in orbitals if o["isPi"]]
        raw = [float(mf.mo_energy[i]) for i in pi_idx]
        assert len(raw) == 6, f"benzene: expected 6 pi MOs, got {len(raw)}"
        assert abs(raw[1] - raw[2]) < DEGENERACY_TOL, (raw[1], raw[2])
        assert abs(raw[3] - raw[4]) < DEGENERACY_TOL, (raw[3], raw[4])
        assert raw[0] < raw[1] - 1e-3 and raw[2] < raw[3] - 1e-3 and raw[4] < raw[5] - 1e-3, raw
        assert [o["occupation"] for o in orbitals if o["isPi"]] == [2, 2, 2, 0, 0, 0]
    if mode == "pi":
        expected = {"ethylene": 2, "butadiene": 4, "benzene": 6}[mid]
        assert len(pi_idx) == expected, f"{mid}: {len(pi_idx)} pi MOs"

    formula = format_formula(atoms)
    assert formula == formula_hint, (formula, formula_hint)
    return {
        "id": mid,
        "name": name_ko,
        "nameEn": name_en,
        "formula": formula,
        "xyz": f"xyz/{mid}.xyz",
        "totalEnergy": round(float(mf.e_tot), 8),
        "orbitals": orbitals,
    }


def main():
    for d in (CUBE_DIR, XYZ_DIR):
        d.mkdir(parents=True, exist_ok=True)
        for f in d.iterdir():
            if f.is_file():
                f.unlink()
    molecules = [run_molecule(*m) for m in MOLECULES]
    index = {
        "meta": {
            "method": "RHF",
            "basis": BASIS,
            "program": f"PySCF {pyscf.__version__}",
            "script": "scripts/gen_mo_cubes.py",
            "units": {"energy": "Hartree", "length": "Angstrom"},
        },
        "molecules": molecules,
    }
    (DATA / "mo_index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    total = sum(f.stat().st_size for f in DATA.rglob("*") if f.is_file())
    assert total <= MAX_DATA_BYTES, f"public/data is {total} bytes"
    for m in molecules:
        print(f"{m['id']:10s} E_tot = {m['totalEnergy']:.8f} Ha  ({len(m['orbitals'])} cubes)")
    print(f"total data size: {total / 1e6:.2f} MB")


if __name__ == "__main__":
    sys.exit(main())
