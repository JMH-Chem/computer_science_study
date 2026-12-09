#!/usr/bin/env python3
"""Check for the thermostat-barostat page: is the low kinetic-energy fluctuation of a single Nose-Hoover
thermostat on the tethered anharmonic ring a statistical or integration artefact?

Run without arguments:  python scripts/examples/thermostat_barostat_nh_check.py   (about 1-2 minutes)
Output (stdout) -> python/expected/thermostat_barostat_nh_check.txt

Model: identical to the PyRunner code on the page (python/expected/thermostat_barostat_fluctuation.txt):
ring of N = 32 unit-mass particles in 1D, on-site potential x^2/2 + x^4/4, nearest-neighbour springs
(constant 1), k_B T = 1, R = 16 independent replicas, start x = 0 and Maxwell velocities.
Nose-Hoover chain of length M (M = 1 is a single Nose-Hoover thermostat), first mass Q, others Q/N,
simple Trotter splitting around velocity Verlet. Canonical value of std(T)/<T> is sqrt(2/N) = 0.25.
Here: 24000 steps x dt (same total time 1200 for both dt), first 2000 steps discarded, two seeds.
NumPy only, deterministic (RandomState).
"""
import numpy as np

N, R, T0 = 32, 16, 1.0


def force(x):
    return -x - x**3 + np.roll(x, 1, axis=1) + np.roll(x, -1, axis=1) - 2 * x


def chain_half(v, xi, Q, h):
    M = len(Q)

    def G(k):
        if k == 0:
            return ((v * v).sum(axis=1)[:, None] - N * T0) / Q[0]
        return (Q[k - 1] * xi[k - 1] ** 2 - T0) / Q[k]

    xi[M - 1] += 0.5 * h * G(M - 1)
    for k in range(M - 2, -1, -1):
        xi[k] *= np.exp(-0.25 * h * xi[k + 1])
        xi[k] += 0.5 * h * G(k)
        xi[k] *= np.exp(-0.25 * h * xi[k + 1])
    v = v * np.exp(-h * xi[0])
    for k in range(M - 1):
        xi[k] *= np.exp(-0.25 * h * xi[k + 1])
        xi[k] += 0.5 * h * G(k)
        xi[k] *= np.exp(-0.25 * h * xi[k + 1])
    xi[M - 1] += 0.5 * h * G(M - 1)
    return v


def run(M, Q0, dt, seed, total_time=1200.0, eq_time=100.0):
    rng = np.random.RandomState(seed)
    x = np.zeros((R, N))
    v = rng.normal(0.0, np.sqrt(T0), (R, N))
    f = force(x)
    Q = [Q0] + [Q0 / N] * (M - 1)
    xi = [np.zeros((R, 1)) for _ in range(M)]
    Ts = []
    n_steps, n_eq = int(round(total_time / dt)), int(round(eq_time / dt))
    for step in range(n_steps):
        v = chain_half(v, xi, Q, 0.5 * dt)
        v += 0.5 * dt * f
        x += dt * v
        f = force(x)
        v += 0.5 * dt * f
        v = chain_half(v, xi, Q, 0.5 * dt)
        if step >= n_eq:
            Ts.append((v * v).sum(axis=1) / N)
    Ts = np.array(Ts)
    return Ts.mean(), Ts.std() / Ts.mean()


def main():
    print(f"tethered anharmonic ring, N = {N}, R = {R} replicas, k_BT = {T0}; canonical std(T)/<T> = {np.sqrt(2 / N):.3f}")
    print("total time 1200 (first 100 discarded) for every row")
    print(" M   Q     dt     seed   <T>     std(T)/<T>")
    for M in (1, 3):
        for Q0 in (1.0, 50.0):
            for dt in (0.05, 0.025):
                for seed in (3, 4):
                    m, rel = run(M, Q0, dt, seed)
                    print(f" {M}  {Q0:4.0f}  {dt:5.3f}   {seed}     {m:.3f}   {rel:.3f}")


if __name__ == "__main__":
    main()
