#!/usr/bin/env python3
"""Check of the analytic Eckart transmission probability against direct integration of the Schrodinger equation.

Evidence for the tunneling-correction page.
Run without arguments:  python scripts/examples/tunneling_correction_eckart_check.py
Output -> python/expected/tunneling_correction_eckart_check.txt

Model units: mass 1, hbar 1. Potential V(x) = A y/(1+y) + B y/(1+y)^2, y = exp(x/L), with
A = V1 - V2, B = (sqrt(V1) + sqrt(V2))^2 (barrier top V1 above the reactant side, V2 above the product side)
and L chosen so that V''(top) = -omega^2 (omega = |imaginary frequency|).
Numerical route: start with a purely transmitted wave exp(i k' x) at x = +40 L, integrate psi'' = 2 (V - E) psi
to x = -40 L (scipy DOP853, rtol 1e-11), split into incoming and reflected waves, P = (k'/k) / |incoming|^2.
Analytic route: the formula used on the page (function eckart_P of the PyRunner code).
"""
import numpy as np
from scipy.integrate import solve_ivp


def p_analytic(E, V1, V2, hw):
    A = V1 - V2
    B = (np.sqrt(V1) + np.sqrt(V2)) ** 2
    c = (B * B - A * A) / (2 * hw * B ** 1.5)
    a, b = c * np.sqrt(E), c * np.sqrt(E - A)
    d2 = ((B * B - A * A) / (B * hw)) ** 2 - 1
    cd = np.cosh(np.pi * np.sqrt(d2)) if d2 >= 0 else np.cos(np.pi * np.sqrt(-d2))
    return (np.cosh(2 * np.pi * (a + b)) - np.cosh(2 * np.pi * (a - b))) / (np.cosh(2 * np.pi * (a + b)) + cd)


def p_numeric(E, V1, V2, w):
    A = V1 - V2
    B = (np.sqrt(V1) + np.sqrt(V2)) ** 2
    L = np.sqrt((B * B - A * A) ** 2 / (8 * B ** 3 * w * w))

    def V(x):
        t = np.exp(-abs(x) / L)  # y/(1+y)^2 = t/(1+t)^2 for both signs of x
        return A / (1 + np.exp(-x / L)) + B * t / (1 + t) ** 2

    k, kp, X = np.sqrt(2 * E), np.sqrt(2 * (E - A)), 40 * L
    sol = solve_ivp(lambda x, u: [u[1], 2 * (V(x) - E) * u[0]], [X, -X],
                    [np.exp(1j * kp * X), 1j * kp * np.exp(1j * kp * X)], rtol=1e-11, atol=1e-13, method="DOP853")
    psi, dpsi = sol.y[0, -1], sol.y[1, -1]
    incoming = (psi + dpsi / (1j * k)) / 2 / np.exp(-1j * k * X)
    return (kp / k) / abs(incoming) ** 2


print("Eckart barrier: analytic P(E) vs numerical integration of the Schrodinger equation (mass 1, hbar 1)")
print("   V1    V2   omega     E          analytic          numerical    rel. diff")
for V1, V2, w in [(1.0, 0.6, 0.15), (1.0, 1.0, 0.3), (1.0, 0.6, 0.9)]:
    for E in [0.45, 0.7, 0.95, 1.2]:
        if E <= V1 - V2:
            continue
        pa, pn = p_analytic(E, V1, V2, w), p_numeric(E, V1, V2, w)
        print(f"  {V1:4.2f}  {V2:4.2f}  {w:5.2f}  {E:5.2f}  {pa:16.10e}  {pn:16.10e}  {abs(pa - pn) / pn:9.1e}")
