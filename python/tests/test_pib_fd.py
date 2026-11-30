import numpy as np

import pib_fd


def test_ground_state_relative_error_below_one_percent():
    r = pib_fd.solve(L=1.0, n_grid=200, n_states=5, verbose=False)
    assert abs(r["rel_err"][0]) < 0.01


def test_error_decreases_with_finer_grid():
    errs = [abs(pib_fd.solve(n_grid=n, n_states=1, verbose=False)["rel_err"][0]) for n in (25, 50, 100, 200)]
    assert all(a > b for a, b in zip(errs, errs[1:]))


def test_energies_scale_as_n_squared():
    r = pib_fd.solve(n_grid=400, n_states=4, verbose=False)
    ratios = r["E_fd"] / r["E_fd"][0]
    assert np.allclose(ratios, [1, 4, 9, 16], rtol=1e-3)


def test_wavefunctions_normalized_on_grid():
    r = pib_fd.solve(n_grid=200, n_states=3, verbose=False)
    h = r["x"][1] - r["x"][0]
    assert np.allclose(np.sum(r["psi"] ** 2, axis=0) * h, 1.0)
