import numpy as np
import pytest

import huckel


def test_benzene_levels():
    r = huckel.molecule("benzene")
    assert np.allclose(r["x"], [2, 1, 1, -1, -1, -2], atol=1e-10)
    assert r["E_pi_x"] == pytest.approx(8.0)


def test_butadiene_levels():
    r = huckel.molecule("butadiene")
    golden = (1 + 5**0.5) / 2
    expected = [golden, golden - 1, -(golden - 1), -golden]
    assert np.allclose(r["x"], expected, atol=1e-10)
    assert np.allclose(r["x"][[0, 1]], [1.618, 0.618], atol=1e-3)


def test_ethylene():
    r = huckel.molecule("ethylene")
    assert np.allclose(r["x"], [1, -1])
    assert r["E_pi_x"] == pytest.approx(2.0)


def test_cyclobutadiene_degenerate_half_filled():
    r = huckel.molecule("cyclobutadiene")
    assert np.allclose(r["x"], [2, 0, 0, -2], atol=1e-10)
    assert np.allclose(r["occupations"], [2, 1, 1, 0])


def test_coefficients_orthonormal():
    C = huckel.molecule("hexatriene")["coefficients"]
    assert np.allclose(C.T @ C, np.eye(6), atol=1e-10)


def test_electron_count_conserved():
    for name, (_, n_el) in huckel.MOLECULES.items():
        assert huckel.molecule(name)["occupations"].sum() == pytest.approx(n_el)


def test_unknown_molecule_raises():
    with pytest.raises(KeyError):
        huckel.molecule("unobtainium")
