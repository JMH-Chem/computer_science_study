"""블로흐 정리 본문의 Chart 데이터: 1차원 약한 주기 퍼텐셜의 세 밴드 (평면파 기저).

모형: V(x) = 2 V1 cos(Gx), G = 2π/a, 원자 단위(ħ = m = 1; 길이 bohr, 에너지 Ha).
a = 4.0 bohr, V1 = 0.05 Ha 은 특정 물질이 아닌 모형 값입니다.
기저 e^{i(k + mG)x}, m = -10..10 에서 H 를 대각화하고, 낮은 세 고유값을 k a / π = -1 .. 1 에서 출력합니다.
실행: python scripts/examples/bloch_theorem_band_curve.py  (NumPy 만 사용, 단일 스레드)
"""
import numpy as np

a, V1, M = 4.0, 0.05, 10
G = 2 * np.pi / a
ms = np.arange(-M, M + 1)

print(f"모형: a = {a} bohr, V1 = {V1} Ha, 평면파 {2 * M + 1}개, 원자 단위")
print(" k a/pi     E1(Ha)    E2(Ha)    E3(Ha)")
for i in range(-20, 21):
    x = i / 20
    k = x * np.pi / a
    H = np.diag(0.5 * (k + ms * G) ** 2) + V1 * (np.eye(len(ms), k=1) + np.eye(len(ms), k=-1))
    E = np.linalg.eigvalsh(H)[:3]
    print(f"{x:+7.2f}   {E[0]:8.4f}  {E[1]:8.4f}  {E[2]:8.4f}")
