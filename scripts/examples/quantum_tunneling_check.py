"""사각 장벽 투과 확률의 해석식을 슈뢰딩거 방정식의 수치 적분으로 검산합니다.

원자 단위(ħ = m = 1). 장벽은 0 <= x <= a 에서 높이 V0, 그 밖에서는 0 입니다.
오른쪽(x > a)에는 투과파 exp(ikx)만 있다고 놓고 방정식 psi'' = 2 (V - E) psi 를
장벽 안을 거쳐 x = 0 까지 룽게–쿠타(4차)로 거꾸로 적분합니다. x = 0 에서 psi를
입사파 A exp(ikx) + 반사파 B exp(-ikx)로 나누면 투과 확률은 T = 1 / |A|^2 입니다.
해석식: T = 1 / (1 + V0^2 sinh^2(kappa a) / (4 E (V0 - E))), kappa = sqrt(2 (V0 - E)).
"""
import numpy as np


def t_analytic(E, V0, a):
    kappa = np.sqrt(2.0 * (V0 - E))
    return 1.0 / (1.0 + V0**2 * np.sinh(kappa * a) ** 2 / (4.0 * E * (V0 - E)))


def t_numeric(E, V0, a, steps=20000):
    k = np.sqrt(2.0 * E)
    # 상태 벡터 (psi, psi'). x = a 에서 투과파 psi = 1, psi' = i k
    y = np.array([1.0 + 0.0j, 1j * k])
    h = -a / steps                     # 오른쪽에서 왼쪽으로 적분
    q = 2.0 * (V0 - E)

    def f(v):
        return np.array([v[1], q * v[0]])

    for _ in range(steps):
        k1 = f(y)
        k2 = f(y + 0.5 * h * k1)
        k3 = f(y + 0.5 * h * k2)
        k4 = f(y + h * k3)
        y = y + h * (k1 + 2 * k2 + 2 * k3 + k4) / 6.0
    A = 0.5 * (y[0] + y[1] / (1j * k))     # x = 0 에서의 입사파 진폭
    return 1.0 / abs(A) ** 2


print(" E     V0    a      T_해석식        T_수치적분")
for E, V0, a in [(0.5, 1.0, 1.0), (0.5, 1.0, 2.0), (0.2, 1.0, 3.0), (0.9, 1.0, 1.5)]:
    print(f"{E:4.1f}  {V0:4.1f}  {a:4.1f}  {t_analytic(E, V0, a):.10e}  {t_numeric(E, V0, a):.10e}")
