"""H₂(와 HeH⁺) 분자의 제한 하트리–폭(RHF) 계산 — STO-3G 최소 기저 집합.

Szabo & Ostlund, "Modern Quantum Chemistry" 3.5절의 방식을 따라
모든 적분을 s형 가우스 함수의 해석식으로 직접 계산한다.
numpy와 표준 라이브러리만 사용한다. 원자 단위(길이 bohr, 에너지 Hartree).

사용 예:
    import hf_h2_sto3g as m
    result = m.run_scf(R=1.4)
    m.scan([1.0, 1.2, 1.4, 1.6, 2.0])
    m.run_scf_heh()                  # 이핵 분자 HeH⁺: 수렴 과정이 보인다
    m.run_scf_heh(damping=0.5)       # 감쇠를 주면 반복 수가 달라진다
"""

import math

import numpy as np

# ---------------------------------------------------------------------------
# 1. 기저 함수: STO-3G
# ---------------------------------------------------------------------------
# 슬레이터형 1s 오비탈(지수 ζ=1)을 가우스 함수 3개의 선형 결합으로 근사한
# 축약 계수 d_i 와 지수 α_i (Szabo–Ostlund 표 3.8의 STO-3G 값).
# 가우스 함수를 쓰는 이유: 두 가우스 함수의 곱이 다시 하나의 가우스 함수가
# 되므로(가우스 곱 정리) 모든 적분을 닫힌 식으로 계산할 수 있다.
STO3G_D = np.array([0.444635, 0.535328, 0.154329])
STO3G_ALPHA = np.array([0.109818, 0.405771, 2.22766])


def contracted_1s(zeta):
    """지수 ζ인 슬레이터 1s를 근사하는 (지수, 규격화 포함 계수) 배열을 돌려준다."""
    # 슬레이터 지수가 ζ로 바뀌면 가우스 지수는 ζ² 배로 바뀐다(길이 척도 변환).
    alpha = STO3G_ALPHA * zeta**2
    # 원시 가우스 exp(-αr²)의 규격화 상수 (2α/π)^(3/4)를 계수에 미리 곱해 둔다.
    coef = STO3G_D * (2.0 * alpha / math.pi) ** 0.75
    return alpha, coef


# ---------------------------------------------------------------------------
# 2. 원시 가우스 함수 사이의 적분 (해석식)
# ---------------------------------------------------------------------------
def boys_f0(t):
    """보이스 함수 F0(t) = ∫₀¹ exp(-t s²) ds. 핵 인력·전자 반발 적분에 나온다."""
    # t→0 에서는 erf 식이 0/0 꼴이 되므로 테일러 전개 1 - t/3 을 쓴다.
    if t < 1e-8:
        return 1.0 - t / 3.0
    return 0.5 * math.sqrt(math.pi / t) * math.erf(math.sqrt(t))


def overlap_prim(a, b, rab2):
    """겹침 적분 (A|B). rab2 = |R_A - R_B|²."""
    p = a + b
    return (math.pi / p) ** 1.5 * math.exp(-a * b / p * rab2)


def kinetic_prim(a, b, rab2):
    """운동 에너지 적분 (A|-½∇²|B)."""
    p = a + b
    mu = a * b / p
    return mu * (3.0 - 2.0 * mu * rab2) * overlap_prim(a, b, rab2)


def nuclear_prim(a, b, rab2, rpc2, zc):
    """전하 zc인 핵 C에 대한 인력 적분 (A|-Zc/r_C|B). rpc2 = |R_P - R_C|²."""
    # P는 두 가우스의 곱이 만드는 새 가우스의 중심(가중 평균 위치).
    p = a + b
    return -2.0 * math.pi / p * zc * math.exp(-a * b / p * rab2) * boys_f0(p * rpc2)


def eri_prim(a, b, c, d, rab2, rcd2, rpq2):
    """2전자 반발 적분 (AB|CD) — 화학자 표기."""
    p, q = a + b, c + d
    pre = 2.0 * math.pi**2.5 / (p * q * math.sqrt(p + q))
    gauss = math.exp(-a * b / p * rab2 - c * d / q * rcd2)
    return pre * gauss * boys_f0(p * q / (p + q) * rpq2)


# ---------------------------------------------------------------------------
# 3. 축약 기저 함수 사이의 적분 행렬
# ---------------------------------------------------------------------------
def gaussian_center(a, ra, b, rb):
    """가우스 곱 정리: exp(-a|r-A|²)·exp(-b|r-B|²)의 새 중심 P = (aA + bB)/(a+b)."""
    return (a * ra + b * rb) / (a + b)


def one_electron_integrals(centers, charges, basis):
    """겹침 S, 운동 T, 핵 인력 V 행렬을 만든다.

    basis[i] = (지수 배열, 계수 배열): 원자 i에 놓인 축약 1s 함수 하나.
    """
    n = len(centers)
    S, T, V = np.zeros((n, n)), np.zeros((n, n)), np.zeros((n, n))
    for i in range(n):
        for j in range(n):
            rab2 = float(np.sum((centers[i] - centers[j]) ** 2))
            # 축약 함수 적분 = 원시 적분에 계수를 곱해 모두 더한 것.
            for a, ca in zip(*basis[i]):
                for b, cb in zip(*basis[j]):
                    w = ca * cb
                    S[i, j] += w * overlap_prim(a, b, rab2)
                    T[i, j] += w * kinetic_prim(a, b, rab2)
                    rp = gaussian_center(a, centers[i], b, centers[j])
                    for rc, zc in zip(centers, charges):
                        rpc2 = float(np.sum((rp - rc) ** 2))
                        V[i, j] += w * nuclear_prim(a, b, rab2, rpc2, zc)
    return S, T, V


def two_electron_integrals(centers, basis):
    """모든 (ij|kl) 2전자 적분을 4차원 배열로 만든다."""
    n = len(centers)
    eri = np.zeros((n, n, n, n))
    prims = [list(zip(*b)) for b in basis]
    for i in range(n):
        for j in range(n):
            for k in range(n):
                for l in range(n):
                    eri[i, j, k, l] = _contracted_eri(centers, prims, i, j, k, l)
    return eri


def _contracted_eri(centers, prims, i, j, k, l):
    """축약 함수 네 개에 대한 (ij|kl): 원시 적분 3⁴ = 81개의 가중합."""
    ri, rj, rk, rl = centers[i], centers[j], centers[k], centers[l]
    rab2 = float(np.sum((ri - rj) ** 2))
    rcd2 = float(np.sum((rk - rl) ** 2))
    total = 0.0
    for a, ca in prims[i]:
        for b, cb in prims[j]:
            rp = gaussian_center(a, ri, b, rj)
            for c, cc in prims[k]:
                for d, cd in prims[l]:
                    rq = gaussian_center(c, rk, d, rl)
                    rpq2 = float(np.sum((rp - rq) ** 2))
                    w = ca * cb * cc * cd
                    total += w * eri_prim(a, b, c, d, rab2, rcd2, rpq2)
    return total


# ---------------------------------------------------------------------------
# 4. SCF 절차의 각 단계
# ---------------------------------------------------------------------------
def symmetric_orthogonalizer(S):
    """대칭 직교화 행렬 X = S^(-1/2).

    기저 함수는 서로 겹치므로(S ≠ 1) 로타안 방정식 FC = SCε 는 일반화 고유값
    문제다. X로 기저를 바꾸면 F' = XᵀFX 의 보통 고유값 문제 F'C' = C'ε 가 된다.
    """
    s, U = np.linalg.eigh(S)
    return U @ np.diag(s**-0.5) @ U.T


def density_matrix(C, n_occ):
    """밀도 행렬 P_μν = 2 Σ_a C_μa C_νa (닫힌 껍질: 오비탈마다 전자 2개)."""
    Cocc = C[:, :n_occ]
    return 2.0 * Cocc @ Cocc.T


def fock_matrix(Hcore, P, eri):
    """폭 행렬 F = H_core + G(P).

    G_μν = Σ_λσ P_λσ [ (μν|σλ) - ½ (μλ|σν) ]  — 쿨롱(J) 항과 교환(K) 항.
    """
    J = np.einsum("ls,mnsl->mn", P, eri)
    K = np.einsum("ls,mlsn->mn", P, eri)
    return Hcore + J - 0.5 * K


def solve_roothaan(F, X):
    """FC = SCε 를 직교화된 기저에서 풀고 원래 기저의 계수 C로 되돌린다."""
    Fp = X.T @ F @ X
    eps, Cp = np.linalg.eigh(Fp)
    return eps, X @ Cp


def electronic_energy(P, Hcore, F):
    """전자 에너지 E_elec = ½ Σ_μν P_νμ (H_μν + F_μν)."""
    return 0.5 * float(np.sum(P * (Hcore + F)))


def nuclear_repulsion(centers, charges):
    """핵 사이 쿨롱 반발 에너지 Σ Z_A Z_B / R_AB (본–오펜하이머 근사에서 상수)."""
    e = 0.0
    for a in range(len(centers)):
        for b in range(a):
            e += charges[a] * charges[b] / float(np.linalg.norm(centers[a] - centers[b]))
    return e


def h2_geometry(R):
    """z축 위에 R(bohr)만큼 떨어진 두 수소 원자."""
    centers = [np.array([0.0, 0.0, 0.0]), np.array([0.0, 0.0, float(R)])]
    charges = [1.0, 1.0]
    return centers, charges


# ---------------------------------------------------------------------------
# 5. SCF 반복
# ---------------------------------------------------------------------------
def run_scf(R=1.4, zeta=1.24, max_iter=50, tol=1e-10, verbose=True):
    """H₂ RHF/STO-3G 계산을 수행하고 결과 dict를 돌려준다.

    R: 결합 길이(bohr), zeta: 수소 1s 슬레이터 지수(분자 환경 최적값 1.24).
    """
    centers, charges = h2_geometry(R)
    n_occ = 1  # 전자 2개 → 점유 오비탈 1개

    # (1) 적분: 계산 전체에서 변하지 않으므로 한 번만 구한다.
    basis = [contracted_1s(zeta), contracted_1s(zeta)]  # 두 원자 모두 같은 1s
    S, T, V = one_electron_integrals(centers, charges, basis)
    eri = two_electron_integrals(centers, basis)
    Hcore = T + V  # 전자-전자 반발을 뺀 1전자 해밀토니안
    E_nuc = nuclear_repulsion(centers, charges)
    X = symmetric_orthogonalizer(S)

    # (2) 초기 추측: 전자 반발을 무시한 H_core를 대각화해 첫 오비탈을 얻는다.
    eps, C = solve_roothaan(Hcore, X)
    P = density_matrix(C, n_occ)

    if verbose:
        print(f"H2 RHF/STO-3G  R = {R:.4f} bohr  zeta = {zeta:.2f}")
        print(f"{'iter':>4}  {'E_elec':>16}  {'E_total':>16}  {'dE':>12}")

    history, E_old, converged, it = [], None, False, 0
    for it in range(1, max_iter + 1):
        # (3) 현재 밀도로 폭 행렬을 만들고 에너지를 계산한다.
        F = fock_matrix(Hcore, P, eri)
        E_elec = electronic_energy(P, Hcore, F)
        history.append(E_elec + E_nuc)
        dE = 0.0 if E_old is None else E_elec - E_old

        # (4) 폭 행렬을 대각화해 새 오비탈과 새 밀도를 얻는다.
        eps, C = solve_roothaan(F, X)
        P_new = density_matrix(C, n_occ)
        dP = float(np.max(np.abs(P_new - P)))

        if verbose:
            dE_text = "-" if E_old is None else f"{dE:.3e}"
            print(f"{it:>4}  {E_elec:16.10f}  {E_elec + E_nuc:16.10f}  {dE_text:>12}")

        # (5) 수렴 판정: 에너지와 밀도가 더 이상 변하지 않으면 자기 일관(SCF) 해.
        if E_old is not None and abs(dE) < tol and dP < tol:
            converged = True
            break
        P, E_old = P_new, E_elec

    E_total = E_elec + E_nuc
    if verbose:
        _print_summary(converged, it, E_elec, E_nuc, E_total, eps)

    return {
        "R": float(R),
        "zeta": float(zeta),
        "converged": converged,
        "iterations": it,
        "E_elec": E_elec,
        "E_nuc": E_nuc,
        "E_total": E_total,
        "orbital_energies": eps.copy(),
        "coefficients": C.copy(),
        "density": P.copy(),
        "energy_history": history,
        "S": S,
        "Hcore": Hcore,
    }


def _print_summary(converged, it, E_elec, E_nuc, E_total, eps):
    """수렴 결과를 사람이 읽기 좋게 출력한다."""
    state = "converged" if converged else "NOT converged"
    print(f"SCF {state} in {it} iterations")
    print(f"E_elec  = {E_elec:.10f} Ha")
    print(f"E_nuc   = {E_nuc:.10f} Ha")
    print(f"E_total = {E_total:.10f} Ha")
    print("orbital energies (Ha): " + "  ".join(f"{e:.6f}" for e in eps))


# ---------------------------------------------------------------------------
# 6. 이핵 분자 HeH⁺ — 대칭이 없어 SCF 반복이 실제로 필요한 예
# ---------------------------------------------------------------------------
# H₂는 두 원자가 같아서 분자 오비탈이 대칭만으로 (φ_A + φ_B)/규격화 로 정해지고,
# 첫 추측이 곧 답이 된다. HeH⁺는 두 원자가 달라 전자가 He 쪽으로 얼마나
# 치우칠지를 반복으로 찾아야 하므로, 수렴 과정을 눈으로 볼 수 있다.
def heh_geometry(R):
    """z축 위의 He(Z=2)와 H(Z=1). 전자는 2개(양이온)."""
    centers = [np.array([0.0, 0.0, 0.0]), np.array([0.0, 0.0, float(R)])]
    charges = [2.0, 1.0]
    return centers, charges


def rms(M):
    """행렬 원소의 제곱평균제곱근 — 밀도 행렬이 얼마나 바뀌었는지 재는 척도."""
    return float(np.sqrt(np.mean(M**2)))


def initial_density(guess, Hcore, X, n_occ):
    """초기 밀도: 'core'는 H_core 대각화, 'zero'는 P=0(Szabo–Ostlund 방식)."""
    if guess == "core":
        _, C = solve_roothaan(Hcore, X)
        return density_matrix(C, n_occ)
    if guess == "zero":
        return np.zeros_like(Hcore)
    raise ValueError(f"guess must be 'core' or 'zero', not {guess!r}")


def run_scf_heh(R=1.4632, zeta_he=2.0925, zeta_h=1.24, guess="core", damping=0.0,
                max_iter=50, tol=1e-10, verbose=True):
    """HeH⁺ RHF/STO-3G 계산 (Szabo–Ostlund 3.5.3절).

    damping: 0~1. 새 밀도에 이전 밀도를 이 비율만큼 섞는다
             (P_다음 = (1-damping)·P_새 + damping·P_이전). 크면 진동은 줄지만 느려진다.
    """
    if not 0.0 <= damping < 1.0:
        raise ValueError("damping must be in [0, 1)")
    centers, charges = heh_geometry(R)
    n_occ = 1

    # (1) 적분: 원자마다 지수가 다른 축약 1s 함수를 쓴다.
    basis = [contracted_1s(zeta_he), contracted_1s(zeta_h)]
    S, T, V = one_electron_integrals(centers, charges, basis)
    eri = two_electron_integrals(centers, basis)
    Hcore = T + V
    E_nuc = nuclear_repulsion(centers, charges)
    X = symmetric_orthogonalizer(S)

    # (2) 초기 추측
    P = initial_density(guess, Hcore, X, n_occ)

    if verbose:
        print(f"HeH+ RHF/STO-3G  R = {R:.4f} bohr  zeta(He) = {zeta_he}  zeta(H) = {zeta_h}")
        print(f"guess = {guess}  damping = {damping}")
        print(f"{'iter':>4}  {'E_elec':>16}  {'E_total':>16}  {'dE':>12}  {'rms(dP)':>10}")

    history, dP_history, E_old, converged, it = [], [], None, False, 0
    for it in range(1, max_iter + 1):
        # (3) 현재 밀도 → 폭 행렬 → 에너지
        F = fock_matrix(Hcore, P, eri)
        E_elec = electronic_energy(P, Hcore, F)
        history.append(E_elec + E_nuc)

        # (4) 대각화 → 새 밀도. 바뀐 정도(RMS)로 자기 일관성을 잰다.
        eps, C = solve_roothaan(F, X)
        P_new = density_matrix(C, n_occ)
        dP = rms(P_new - P)
        dP_history.append(dP)
        dE = 0.0 if E_old is None else E_elec - E_old

        if verbose:
            dE_text = "-" if E_old is None else f"{dE:.3e}"
            print(f"{it:>4}  {E_elec:16.10f}  {E_elec + E_nuc:16.10f}  {dE_text:>12}  {dP:10.3e}")

        # (5) 수렴 판정
        if E_old is not None and abs(dE) < tol and dP < tol:
            converged = True
            break
        # (6) 감쇠(damping): 이전 밀도를 섞어 다음 반복의 입력으로 쓴다.
        P = (1.0 - damping) * P_new + damping * P
        E_old = E_elec

    E_total = E_elec + E_nuc
    if verbose:
        _print_summary(converged, it, E_elec, E_nuc, E_total, eps)
        print("MO coefficients (He 1s, H 1s) of occupied orbital: "
              + "  ".join(f"{c:.6f}" for c in C[:, 0] * np.sign(C[0, 0])))

    return {
        "R": float(R),
        "converged": converged,
        "iterations": it,
        "E_elec": E_elec,
        "E_nuc": E_nuc,
        "E_total": E_total,
        "orbital_energies": eps.copy(),
        "coefficients": C.copy(),
        "density": P_new.copy(),
        "energy_history": history,
        "density_change_history": dP_history,
        "S": S,
        "Hcore": Hcore,
    }


# ---------------------------------------------------------------------------
# 7. 결합 길이 스캔 (퍼텐셜 에너지 곡선)
# ---------------------------------------------------------------------------
def scan(R_values, zeta=1.24, verbose=True):
    """여러 결합 길이에서 SCF를 돌려 [(R, E_total), ...]를 돌려준다."""
    results = []
    if verbose:
        print(f"{'R/bohr':>8}  {'E_total/Ha':>14}")
    for R in R_values:
        E = run_scf(R=R, zeta=zeta, verbose=False)["E_total"]
        results.append((float(R), E))
        if verbose:
            print(f"{R:8.3f}  {E:14.8f}")
    return results


if __name__ == "__main__":
    run_scf()
