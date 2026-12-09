"""밀착 결합 모형 본문의 Chart 데이터: 2원자 기저 1차원 사슬의 두 밴드.

모형: 원자 A, B 의 자리 에너지가 α ± Δ (α = 0), 이웃 사이 결합은 모두 β = -1 (에너지 단위 |β|), 겹침 무시.
세포(A + B) 하나의 길이가 a, 에너지는 E± = ±sqrt(Δ^2 + 4 cos^2(ka/2)) (β = -1, α = 0).
Δ = 0 과 Δ = 0.5 에서 ka/π = -1 .. 1 (0.1 간격)의 낮은·높은 밴드를 출력합니다.
실행: python scripts/examples/tight_binding_model_curve.py  (NumPy 만 사용, 단일 스레드)
"""
import numpy as np

alpha, beta = 0.0, -1.0

def two_atom_bands(ka, delta):
    off = beta * (1 + np.exp(-1j * ka))
    H = np.array([[alpha + delta, off], [np.conj(off), alpha - delta]])
    return np.round(np.linalg.eigvalsh(H), 10) + 0.0     # -0.0000 표기를 피하려고 10자리로 반올림

print("모형: α = 0, β = -1 (단위 |β|), 세포당 원자 2개 (A, B), 자리 에너지 α ± Δ")
print(" ka/pi   Δ=0 낮은  Δ=0 높은  Δ=0.5 낮은  Δ=0.5 높은")
for i in range(-10, 11):
    x = i / 10
    lo0, hi0 = two_atom_bands(x * np.pi, 0.0)
    lo1, hi1 = two_atom_bands(x * np.pi, 0.5)
    print(f"{x:+6.2f}   {lo0 + 0.0:8.4f}  {hi0 + 0.0:8.4f}  {lo1 + 0.0:9.4f}  {hi1 + 0.0:9.4f}")
