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


# --- HeH+ (Szabo & Ostlund sec. 3.5.3): R=1.4632 bohr, zeta_He=2.0925, zeta_H=1.24 ---
SZABO_HEH_E_TOTAL = -2.860662


@pytest.fixture(scope="module")
def heh():
    return hf.run_scf_heh(verbose=False)


def test_heh_total_energy_matches_szabo_ostlund(heh):
    assert heh["converged"]
    assert heh["E_total"] == pytest.approx(SZABO_HEH_E_TOTAL, abs=1e-4)


def test_heh_needs_real_iterations(heh):
    assert heh["iterations"] > 3


def test_heh_energy_history_non_increasing(heh):
    assert np.all(np.diff(heh["energy_history"]) <= 1e-12)


def test_heh_density_change_recorded_and_shrinks(heh):
    dp = heh["density_change_history"]
    assert len(dp) == heh["iterations"]
    assert dp[-1] < 1e-10 < dp[0]


def test_heh_damping_same_energy_different_iterations(heh):
    damped = hf.run_scf_heh(damping=0.5, verbose=False)
    assert damped["converged"]
    assert damped["E_total"] == pytest.approx(heh["E_total"], abs=1e-9)
    assert damped["iterations"] != heh["iterations"]


def test_heh_zero_guess_converges_to_same_energy(heh):
    zero = hf.run_scf_heh(guess="zero", verbose=False)
    assert zero["E_total"] == pytest.approx(heh["E_total"], abs=1e-9)


def test_heh_invalid_damping_rejected():
    with pytest.raises(ValueError):
        hf.run_scf_heh(damping=1.0, verbose=False)
