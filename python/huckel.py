"""단순 휘켈 분자 오비탈(Hückel MO) 이론.

π 전자만 고려하고, 원자 i의 쿨롱 적분 H_ii = α, 결합한 이웃 i–j의
공명 적분 H_ij = β, 그 밖은 0, 겹침 S_ij = δ_ij 로 근사한다.
그러면 에너지는 E = α + xβ 꼴이 되고, x는 연결 행렬(adjacency)의 고유값이다.
β < 0 이므로 x가 클수록 에너지가 낮다(결합성 오비탈).

사용 예:
    import huckel as h
    h.report("benzene")
"""

import numpy as np

DEGENERACY_TOL = 1e-8


def chain(n):
    """탄소 n개가 일렬로 이어진 선형 폴리엔의 연결 행렬."""
    A = np.zeros((n, n))
    for i in range(n - 1):
        A[i, i + 1] = A[i + 1, i] = 1.0
    return A


def ring(n):
    """탄소 n개로 된 고리(양 끝 원자도 결합)의 연결 행렬."""
    A = chain(n)
    A[0, n - 1] = A[n - 1, 0] = 1.0
    return A


# 이름 → (연결 행렬, π 전자 수)
MOLECULES = {
    "ethylene": (chain(2), 2),
    "allyl_cation": (chain(3), 2),
    "allyl_radical": (chain(3), 3),
    "allyl_anion": (chain(3), 4),
    "butadiene": (chain(4), 4),
    "cyclobutadiene": (ring(4), 4),
    "benzene": (ring(6), 6),
    "hexatriene": (chain(6), 6),
}


def occupations(x, n_electrons):
    """에너지가 낮은(x가 큰) 오비탈부터 전자를 채운다.

    축퇴된 오비탈 묶음에 전자가 다 차지 않으면 묶음 안에 고르게 나눈다
    (예: 사이클로부타디엔의 비결합 오비탈 두 개에 전자 1개씩).
    """
    occ = np.zeros(len(x))
    left = n_electrons
    i = 0
    while i < len(x) and left > 0:
        j = i
        while j + 1 < len(x) and abs(x[j + 1] - x[i]) < DEGENERACY_TOL:
            j += 1
        group = j - i + 1
        n_in = min(left, 2 * group)
        occ[i : j + 1] = n_in / group
        left -= n_in
        i = j + 1
    return occ


def huckel(adjacency, n_electrons):
    """휘켈 행렬을 대각화한다.

    반환 dict:
      x            : 오비탈 에너지 E = α + xβ 의 x (내림차순 = 에너지 오름차순)
      coefficients : 열 k가 오비탈 k의 원자별 계수
      occupations  : 오비탈별 전자 수
      E_pi_x       : 총 π 에너지 E_π = n_π α + E_pi_x · β 의 β 계수
    """
    A = np.asarray(adjacency, dtype=float)
    # 휘켈 행렬은 α·1 + β·A 이므로 A의 고유값·고유벡터가 곧 답이다.
    x, C = np.linalg.eigh(A)
    # eigh는 오름차순을 주므로 뒤집어서 가장 안정한 오비탈을 맨 앞에 둔다.
    order = np.argsort(-x)
    x, C = x[order], C[:, order]
    occ = occupations(x, n_electrons)
    return {
        "x": x,
        "coefficients": C,
        "occupations": occ,
        "E_pi_x": float(np.sum(occ * x)),
        "n_electrons": n_electrons,
    }


def molecule(name):
    """미리 정의된 분자 이름으로 huckel()을 실행한다."""
    if name not in MOLECULES:
        raise KeyError(f"unknown molecule {name!r}; choose from {sorted(MOLECULES)}")
    A, n_el = MOLECULES[name]
    return huckel(A, n_el)


def report(name):
    """분자의 휘켈 준위와 총 π 에너지를 표로 출력하고 결과를 돌려준다."""
    r = molecule(name)
    print(f"Huckel: {name}  (n_pi = {r['n_electrons']})")
    print(f"{'MO':>3}  {'x (E = a + x b)':>16}  {'occ':>4}")
    for k, (xk, ok) in enumerate(zip(r["x"], r["occupations"]), start=1):
        print(f"{k:>3}  {xk:16.6f}  {ok:4.1f}")
    print(f"E_pi = {r['n_electrons']} a + {r['E_pi_x']:.6f} b")
    return r


if __name__ == "__main__":
    report("benzene")
