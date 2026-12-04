"""1차원 상자 속 입자 — 유한차분(finite difference)으로 슈뢰딩거 방정식 풀기.

원자 단위(ħ = m = 1)에서 H = -½ d²/dx², 0 < x < L, 벽에서 ψ = 0.
해석해: E_n = n² π² / (2 L²).

사용 예:
    import pib_fd as p
    p.solve(L=1.0, n_grid=200, n_states=5)
"""

import numpy as np


def grid(L, n_grid):
    """벽(x=0, x=L)을 뺀 내부 격자점 n_grid개와 간격 h."""
    # 벽에서는 ψ=0으로 고정이므로 미지수는 내부 점의 ψ 값뿐이다.
    h = L / (n_grid + 1)
    x = h * np.arange(1, n_grid + 1)
    return x, h


def hamiltonian(L, n_grid):
    """유한차분 해밀토니안 행렬(n_grid × n_grid, 삼중대각).

    2계 도함수 근사 ψ''(x_i) ≈ (ψ_{i-1} - 2ψ_i + ψ_{i+1}) / h² 를 쓰면
    -½ψ'' 는 대각 1/h², 바로 옆 대각 -1/(2h²) 인 행렬이 된다.
    """
    _, h = grid(L, n_grid)
    main = np.full(n_grid, 1.0 / h**2)
    off = np.full(n_grid - 1, -0.5 / h**2)
    return np.diag(main) + np.diag(off, 1) + np.diag(off, -1)


def analytic_energies(L, n_states):
    """해석해 E_n = n²π²/(2L²), n = 1..n_states."""
    n = np.arange(1, n_states + 1)
    return n**2 * np.pi**2 / (2.0 * L**2)


def solve(L=1.0, n_grid=200, n_states=5, verbose=True):
    """해밀토니안을 대각화해 낮은 준위 n_states개를 해석해와 비교한다."""
    H = hamiltonian(L, n_grid)
    # 실대칭 행렬이므로 eigh: 고유값을 오름차순으로, 고유벡터는 정규직교.
    E, psi = np.linalg.eigh(H)
    E_fd = E[:n_states]
    E_exact = analytic_energies(L, n_states)
    rel_err = (E_fd - E_exact) / E_exact

    x, h = grid(L, n_grid)
    # 격자 위 규격화: Σ |ψ_i|² h = 1 이 되도록 크기를 맞춘다.
    psi = psi[:, :n_states] / np.sqrt(h)

    if verbose:
        print(f"particle in a box  L = {L}  n_grid = {n_grid}  h = {h:.6f}")
        print(f"{'n':>2}  {'E_fd':>14}  {'E_exact':>14}  {'rel.err':>11}")
        for k in range(n_states):
            print(f"{k + 1:>2}  {E_fd[k]:14.8f}  {E_exact[k]:14.8f}  {rel_err[k]:11.3e}")
    return {"x": x, "E_fd": E_fd, "E_exact": E_exact, "rel_err": rel_err, "psi": psi}


if __name__ == "__main__":
    solve()
