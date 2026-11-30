import numpy as np
import pytest

import hf_h2_sto3g as hf

# Szabo & Ostlund, Modern Quantum Chemistry, sec. 3.5: H2 STO-3G (zeta=1.24), R=1.4 bohr.
SZABO_E_TOTAL = -1.1167


@pytest.fixture(scope="module")
def result():
    return hf.run_scf(R=1.4, verbose=False)


def test_total_energy_matches_szabo_ostlund(result):
    assert result["E_total"] == pytest.approx(SZABO_E_TOTAL, abs=1e-3)


def test_scf_converges(result):
    assert result["converged"]
    assert result["iterations"] < 50


def test_energy_history_non_increasing_after_initial_guess(result):
    hist = np.array(result["energy_history"])
    assert len(hist) >= 2
    assert np.all(np.diff(hist) <= 1e-12)


def test_overlap_normalized_and_symmetric(result):
    S = result["S"]
    assert np.allclose(np.diag(S), 1.0, atol=1e-5)
    assert np.allclose(S, S.T)


def test_orbitals_orthonormal_in_overlap_metric(result):
    C, S = result["coefficients"], result["S"]
    assert np.allclose(C.T @ S @ C, np.eye(2), atol=1e-10)


def test_boys_function_small_t_limit():
    assert hf.boys_f0(0.0) == 1.0
    assert hf.boys_f0(1e-6) == pytest.approx(1.0 - 1e-6 / 3.0, rel=1e-12)


def test_scan_minimum_between_1p3_and_1p5_bohr():
    Rs = np.arange(1.0, 2.01, 0.05)
    curve = hf.scan(Rs, verbose=False)
    R_min = min(curve, key=lambda t: t[1])[0]
    assert 1.3 <= R_min <= 1.5


def test_verbose_output_lists_iterations(capsys):
    hf.run_scf(R=1.4)
    out = capsys.readouterr().out
    assert "iter" in out and "E_total" in out
    assert out.strip().splitlines()[-2].startswith("E_total = ")
