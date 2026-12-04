"""Format contract (docs/work-orders.md section 8, "M3 data contract") and physics checks for the
pre-computed PySCF data in public/data/. Reads only the JSON files; PySCF is not needed."""
import json
import math
from pathlib import Path

import numpy as np
import pytest

DATA = Path(__file__).resolve().parents[2] / "public" / "data"
HA_TO_KCAL = 627.5094740631
MAX_BYTES = 200_000


def load(name):
    path = DATA / name
    assert path.stat().st_size <= MAX_BYTES, f"{name} larger than {MAX_BYTES} bytes"
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def h2():
    return load("h2_dissociation.json")


@pytest.fixture(scope="module")
def h2o():
    return load("h2o_normal_modes.json")


@pytest.fixture(scope="module")
def hcn():
    return load("hcn_isomerization.json")


@pytest.fixture(scope="module")
def butane():
    return load("butane_torsion.json")


# ---------------------------------------------------------------- meta (all files)
@pytest.mark.parametrize(
    "name,script",
    [
        ("h2_dissociation.json", "scripts/gen_h2_dissociation.py"),
        ("h2o_normal_modes.json", "scripts/gen_normal_modes.py"),
        ("hcn_isomerization.json", "scripts/gen_hcn_isomerization.py"),
        ("butane_torsion.json", "scripts/gen_butane_torsion.py"),
    ],
)
def test_meta_complete(name, script):
    meta = load(name)["meta"]
    for key in ("method", "basis", "program", "script", "units"):
        assert key in meta, f"{name}: meta.{key} missing"
    assert meta["method"]
    assert isinstance(meta["basis"], str) and meta["basis"]
    assert meta["program"].startswith("PySCF ") and meta["program"].split()[1][0].isdigit()
    assert meta["script"] == script
    assert (DATA.parents[1] / script).is_file()
    assert isinstance(meta["units"], dict) and meta["units"]


def xyz_ok(xyz, symbols=None):
    for row in xyz:
        assert len(row) == 4 and isinstance(row[0], str)
        assert all(isinstance(v, (int, float)) and math.isfinite(v) for v in row[1:])
    if symbols is not None:
        assert [r[0] for r in xyz] == symbols


# ---------------------------------------------------------------- H2 dissociation
def test_h2_format(h2):
    assert set(h2) == {"meta", "R", "curves", "uhfS2", "atomLimit"}
    R = h2["R"]
    assert 60 <= len(R) <= 80
    assert R[0] == pytest.approx(0.4) and R[-1] == pytest.approx(4.0)
    assert np.all(np.diff(R) > 0)
    assert set(h2["curves"]) == {"RHF", "UHF", "FCI", "CASSCF(2,2)"}
    for k, v in h2["curves"].items():
        assert len(v) == len(R), k
        assert all(-2.0 < x < 0.0 for x in v), k  # Hartree, bound H2
    assert len(h2["uhfS2"]) == len(R)
    assert -1.1 < h2["atomLimit"] < -0.9
    assert h2["meta"]["basis"] == "cc-pVDZ"
    assert set(h2["meta"]["method"]) == {"RHF", "UHF", "FCI", "CASSCF(2,2)"}
    assert {"R", "E"} <= set(h2["meta"]["equilibrium"])
    assert "R" in h2["meta"]["cfPoint"]


def test_h2_variational_ordering(h2):
    c = {k: np.array(v) for k, v in h2["curves"].items()}
    tol = 2e-8  # rounding of the stored values
    assert np.all(c["FCI"] <= c["CASSCF(2,2)"] + tol)
    assert np.all(c["CASSCF(2,2)"] <= c["RHF"] + tol)
    assert np.all(c["FCI"] <= c["UHF"] + tol)
    assert np.all(c["UHF"] <= c["RHF"] + tol)


def test_h2_dissociation_limit(h2):
    lim = h2["atomLimit"]
    c = h2["curves"]
    for k in ("FCI", "UHF", "CASSCF(2,2)"):
        assert abs(c[k][-1] - lim) < 1e-3, k
    assert c["RHF"][-1] - lim > 0.1  # RHF fails to dissociate correctly


def test_h2_equilibrium_and_cf_point(h2):
    R = np.array(h2["R"])
    fci = np.array(h2["curves"]["FCI"])
    i = int(np.argmin(fci))
    eq = h2["meta"]["equilibrium"]
    assert eq["R"] == pytest.approx(R[i]) and eq["E"] == pytest.approx(fci[i])
    assert 0.6 < eq["R"] < 0.9
    diff = np.array(h2["curves"]["RHF"]) - np.array(h2["curves"]["UHF"])
    i_cf = int(np.nonzero(diff > 1e-6)[0][0])
    assert h2["meta"]["cfPoint"]["R"] == pytest.approx(R[i_cf])
    assert R[i_cf] > eq["R"]
    near_eq = np.abs(R - eq["R"]) < 0.2
    assert np.all(np.abs(diff[near_eq]) < 1e-7)  # UHF = RHF near equilibrium


def test_h2_spin_contamination(h2):
    s2 = np.array(h2["uhfS2"])
    assert np.all(s2 >= 0) and np.all(s2 <= 1.0 + 1e-6)
    assert s2[0] < 1e-6 and s2[-1] > 0.99
    assert np.all(np.diff(s2) >= -1e-6)


# ---------------------------------------------------------------- H2O normal modes
def h2o_arrays(h2o):
    sym = [a["el"] for a in h2o["atoms"]]
    pos = np.array([[a["x"], a["y"], a["z"]] for a in h2o["atoms"]])
    mass = np.array([{"O": 15.999, "H": 1.008}[s] for s in sym])
    return sym, pos, mass


def test_h2o_format(h2o):
    assert set(h2o) >= {"meta", "atoms", "modes"}
    assert [a["el"] for a in h2o["atoms"]] == ["O", "H", "H"]
    for a in h2o["atoms"]:
        assert set(a) == {"el", "x", "y", "z"}
    assert len(h2o["modes"]) == 3
    for k, m in enumerate(h2o["modes"]):
        assert {"index", "frequency", "label", "displacements"} <= set(m)
        assert m["index"] == k + 1
        assert isinstance(m["label"], str) and m["label"]
        d = np.array(m["displacements"])
        assert d.shape == (3, 3)
        assert np.linalg.norm(d, axis=1).max() == pytest.approx(1.0, abs=2e-5)
    for key in ("geometry", "zpe"):
        assert key in h2o["meta"]
    assert h2o["meta"]["method"] == "B3LYP" and h2o["meta"]["basis"] == "6-31G(d)"


def test_h2o_frequencies_ordered(h2o):
    f = [m["frequency"] for m in h2o["modes"]]
    assert all(isinstance(x, (int, float)) and x > 0 for x in f)
    assert f[0] < f[1] < f[2]
    labels = [m["label"] for m in h2o["modes"]]
    assert labels[0].startswith("굽힘") and labels[1].startswith("대칭 신축") and labels[2].startswith("비대칭 신축")
    assert "a₁" in labels[0] and "a₁" in labels[1] and "b₂" in labels[2]
    # zero-point energy = sum(nu)/2
    zpe = 0.5 * sum(f) / 219474.63136320 * HA_TO_KCAL
    assert h2o["meta"]["zpe"] == pytest.approx(zpe, abs=1e-3)


def test_h2o_geometry_standard_orientation(h2o):
    sym, pos, mass = h2o_arrays(h2o)
    assert np.allclose(pos[:, 0], 0.0)  # molecular plane = yz
    assert np.allclose((mass[:, None] * pos).sum(0) / mass.sum(), 0.0, atol=1e-4)  # COM at origin
    assert pos[0, 1] == 0.0  # O on the C2 (z) axis
    assert pos[1, 1] == pytest.approx(-pos[2, 1]) and pos[1, 2] == pytest.approx(pos[2, 2])
    r = np.linalg.norm(pos[1] - pos[0])
    cosang = np.dot(pos[1] - pos[0], pos[2] - pos[0]) / r**2
    assert h2o["meta"]["geometry"]["OH"] == pytest.approx(r, abs=2e-5)
    assert h2o["meta"]["geometry"]["HOH"] == pytest.approx(math.degrees(math.acos(cosang)), abs=2e-3)


def test_h2o_modes_physical(h2o):
    sym, pos, mass = h2o_arrays(h2o)
    D = np.array([m["displacements"] for m in h2o["modes"]])
    for d in D:
        assert np.abs((mass[:, None] * d).sum(0)).max() < 1e-3 * mass.sum()  # COM fixed
    gram = np.einsum("a,iax,jax->ij", mass, D, D)
    nrm = np.sqrt(np.diag(gram))
    assert np.abs(gram / np.outer(nrm, nrm) - np.eye(3)).max() < 1e-3  # mass-weighted orthogonal
    # C2(z) symmetry: a1 symmetric, b2 antisymmetric
    rot = np.diag([-1.0, -1.0, 1.0])
    for d, sign in zip(D, (1, 1, -1)):
        dr = np.array([rot @ d[0], rot @ d[2], rot @ d[1]])
        assert np.allclose(dr, sign * d, atol=2e-5)


# ---------------------------------------------------------------- HCN isomerization
def test_hcn_format(hcn):
    assert set(hcn) == {"meta", "coordinate", "points"}
    assert set(hcn["coordinate"]) == {"name", "unit"} and hcn["coordinate"]["unit"] == "deg"
    pts = hcn["points"]
    assert len(pts) >= 19
    for p in pts:
        assert set(p) == {"angle", "energy", "relEnergy", "xyz"}
        xyz_ok(p["xyz"], ["C", "N", "H"])
        assert -100 < p["energy"] < -80
        x = np.array([r[1:] for r in p["xyz"]])
        assert np.allclose(x[0], 0.0) and x[1][0] == 0.0 and x[1][1] == 0.0 and x[1][2] > 0  # C origin, N on +z
        assert x[2][1] == 0.0 and x[2][0] >= 0.0  # H in the xz plane
        cosang = np.dot(x[2], x[1]) / (np.linalg.norm(x[2]) * np.linalg.norm(x[1]))
        assert math.degrees(math.acos(np.clip(cosang, -1, 1))) == pytest.approx(p["angle"], abs=0.02)
    angles = [p["angle"] for p in pts]
    assert angles[0] == 180 and angles[-1] == 0
    assert np.all(np.diff(angles) < 0) and np.all(-np.diff(angles) <= 10)
    for key in ("reactant", "product", "maxPoint"):
        assert key in hcn["meta"]


def test_hcn_profile(hcn):
    pts = hcn["points"]
    e = np.array([p["energy"] for p in pts])
    rel = np.array([p["relEnergy"] for p in pts])
    assert np.allclose(rel, (e - e[0]) * HA_TO_KCAL, atol=1e-3)
    assert rel[0] == 0.0 and np.all(rel >= -1e-4)
    i = int(np.argmax(rel))
    assert 0 < i < len(rel) - 1
    d = np.diff(rel)
    assert np.all(d[:i] > 0) and np.all(d[i:] < 0)  # exactly one interior maximum
    assert rel[-1] > 0  # HNC above HCN
    meta = hcn["meta"]
    assert abs(e[0] - meta["reactant"]["energy"]) < 1e-4
    assert abs(e[-1] - meta["product"]["energy"]) < 1e-4
    assert meta["maxPoint"]["angle"] == pts[i]["angle"]
    assert meta["maxPoint"]["relEnergy"] == pytest.approx(rel[i], abs=1e-3)
    if "ts" in meta:
        ts = meta["ts"]
        assert {"energy", "relEnergy", "imaginaryFrequency", "xyz"} <= set(ts)
        assert ts["imaginaryFrequency"] > 0
        assert ts["relEnergy"] >= meta["maxPoint"]["relEnergy"] - 1e-3


# ---------------------------------------------------------------- butane torsion
def test_butane_format(butane):
    assert set(butane) == {"meta", "points"}
    pts = butane["points"]
    dih = [p["dihedral"] for p in pts]
    assert dih[0] == 0 and dih[-1] == 360 and np.all(np.diff(dih) > 0)
    assert len(pts) in (25, 37)
    sym = ["C"] * 4 + ["H"] * 10
    for p in pts:
        assert set(p) == {"dihedral", "energy", "relEnergy", "xyz"}
        xyz_ok(p["xyz"], sym)
        x = np.array([r[1:] for r in p["xyz"]])
        mid = (x[1] + x[2]) / 2
        assert np.allclose(mid, 0.0, atol=2e-5)
        assert np.allclose(x[1][:2], 0.0, atol=2e-5) and x[2][2] > 0  # middle C-C bond on +z
        # dihedral C1-C2-C3-C4 from the stored structure
        b0, b1, b2 = x[0] - x[1], x[2] - x[1], x[3] - x[2]
        b1 /= np.linalg.norm(b1)
        v, w = b0 - b0 @ b1 * b1, b2 - b2 @ b1 * b1
        phi = math.degrees(math.atan2(np.cross(b1, v) @ w, v @ w)) % 360
        delta = abs(phi - p["dihedral"] % 360)
        assert min(delta, 360 - delta) < 0.05
    for key in ("antiGaucheGap", "barriers"):
        assert key in butane["meta"]


def test_butane_profile(butane):
    pts = butane["points"]
    dih = np.array([p["dihedral"] for p in pts])
    e = np.array([p["energy"] for p in pts])
    rel = np.array([p["relEnergy"] for p in pts])
    i_anti = int(np.nonzero(dih == 180)[0][0])
    assert np.allclose(rel, (e - e[i_anti]) * HA_TO_KCAL, atol=1e-3)
    assert int(np.argmin(rel)) == i_anti and rel[i_anti] == 0.0
    assert abs(rel[0] - rel[-1]) < 0.05
    assert rel[0] == pytest.approx(rel.max(), abs=0.05)
    assert np.allclose(rel, rel[::-1], atol=0.05)  # symmetric about 180 deg
    local_min = [dih[k] for k in range(1, len(dih) - 1) if rel[k] < rel[k - 1] and rel[k] < rel[k + 1]]
    gauche = [d for d in local_min if d != 180]
    assert len(gauche) == 2 and abs(gauche[0] - 60) <= 15 and abs(gauche[1] - 300) <= 15
    gap = rel[list(dih).index(gauche[0])]
    assert butane["meta"]["antiGaucheGap"] == pytest.approx(gap, abs=1e-3)
    assert gap > 0
    assert butane["meta"]["barriers"]["syn"] == pytest.approx(rel[0], abs=1e-3)


def test_butane_gauche_minimum(butane):
    meta = butane["meta"]
    gm = meta["gaucheMinimum"]
    assert {"dihedral", "energy", "relEnergy"} <= set(gm)
    assert 60.0 <= gm["dihedral"] <= 70.0
    assert 0.8 <= gm["relEnergy"] <= 1.0
    assert gm["relEnergy"] <= meta["antiGaucheGap"]  # optimized minimum at or below the grid value
    assert gm["relEnergy"] == pytest.approx((gm["energy"] - meta["antiEnergy"]) * HA_TO_KCAL, abs=1e-3)
    barrier_at = meta["barriers"]["antiToGaucheDihedral"]  # gauche basin: 0 < phi < anti-gauche barrier
    grid_min = min(p["energy"] for p in butane["points"] if 0 < p["dihedral"] < barrier_at)
    assert gm["energy"] <= grid_min + 1e-8
    assert isinstance(meta["antiGaucheGapNote"], str) and meta["antiGaucheGapNote"]
