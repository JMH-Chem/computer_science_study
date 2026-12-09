#!/usr/bin/env python3
"""Born-Oppenheimer molecular dynamics (BOMD) of one water molecule with PySCF forces and a
hand-written velocity Verlet integrator: energy conservation vs time step and SCF convergence.

Evidence for the ab-initio-molecular-dynamics concept page.
Run without arguments:  python scripts/examples/ab_initio_molecular_dynamics_bomd.py
Output -> python/expected/ab_initio_molecular_dynamics_bomd.txt   (a few minutes, single thread)

System and method
  * H2O, neutral singlet, RHF/6-31G (PySCF analytic gradients), gas phase, NVE (no thermostat).
  * Start geometry: O-H length and H-O-H angle from public/data/h2o_normal_modes.json
    (meta.geometry, a B3LYP/6-31G(d) minimum), then the first O-H bond is stretched by 0.10 A.
    All initial velocities are zero, so the run is deterministic.
  * Masses: PySCF atom_mass_list() (most abundant isotopes, amu) times nist.AMU2AU.
  * Time unit: 1 au of time = hbar / E_h (from pyscf.data.nist HBAR and HARTREE2J).
  * Each step: SCF started from the previous step's density matrix (the usual BOMD practice),
    converged to conv_tol (energy change, Ha; PySCF sets the orbital-gradient threshold to
    sqrt(conv_tol)); then the analytic nuclear gradient of that (possibly unconverged) solution.
Reported per run: E_tot = E_pot + kinetic energy; fluctuation = max - min of E_tot over the run;
drift = (mean E_tot over the last 50 fs) - (mean E_tot over the first 50 fs), in micro-Ha; averaging
over windows removes the bounded oscillation of velocity Verlet and leaves the systematic change.
If the SCF fails (trajectory blown up), the time of failure and the largest O-H length are printed.
"""
import json
import os
from pathlib import Path

for var in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[var] = "1"

import numpy as np  # noqa: E402
from pyscf import gto, lib, scf  # noqa: E402
from pyscf.data import nist  # noqa: E402

lib.num_threads(1)
ROOT = Path(__file__).resolve().parents[2]
AU_TIME_FS = nist.HBAR / nist.HARTREE2J * 1e15
BOHR = nist.BOHR  # Angstrom per bohr
T_TOTAL_FS = 200.0
WINDOW_FS = 50.0  # drift = mean E_tot of the last 50 fs - mean E_tot of the first 50 fs


def start_geometry():
    g = json.loads((ROOT / "public" / "data" / "h2o_normal_modes.json").read_text())["meta"]["geometry"]
    r, half = g["OH"], np.deg2rad(g["HOH"]) / 2
    h1 = np.array([0.0, r * np.sin(half), r * np.cos(half)])
    h2 = np.array([0.0, -r * np.sin(half), r * np.cos(half)])
    h1 = h1 * (r + 0.10) / r  # stretch the first O-H bond by 0.10 A
    xyz = np.array([[0.0, 0.0, 0.0], h1, h2]) / BOHR  # bohr
    return g, xyz


class Model:
    def __init__(self, conv_tol):
        self.conv_tol = conv_tol
        self.dm = None
        self.cycles = []

    def energy_force(self, xyz_bohr):
        mol = gto.M(atom=[("O", xyz_bohr[0]), ("H", xyz_bohr[1]), ("H", xyz_bohr[2])], unit="Bohr",
                    basis="6-31G", verbose=0, symmetry=False)
        mf = scf.RHF(mol)
        mf.conv_tol = self.conv_tol
        mf.max_cycle = 100
        mf.kernel(dm0=self.dm)
        if not mf.converged:
            raise RuntimeError("SCF did not converge within max_cycle")
        self.cycles.append(mf.cycles)
        self.dm = mf.make_rdm1()
        grad = mf.nuc_grad_method().kernel()
        return float(mf.e_tot), -grad, mol


def run(dt_fs, conv_tol, report=False):
    _, x = start_geometry()
    model = Model(conv_tol)
    e_pot, f, mol = model.energy_force(x)
    m = mol.atom_mass_list() * nist.AMU2AU
    v = np.zeros_like(x)
    dt = dt_fs / AU_TIME_FS
    nstep = int(round(T_TOTAL_FS / dt_fs))
    times, etot, rows, rmax = [], [], [], 0.0
    for step in range(nstep + 1):
        ekin = 0.5 * float(np.sum(m[:, None] * v * v))
        t = step * dt_fs
        times.append(t)
        etot.append(e_pot + ekin)
        if report and abs(t / 20.0 - round(t / 20.0)) < 1e-9:
            r1 = np.linalg.norm(x[1] - x[0]) * BOHR
            r2 = np.linalg.norm(x[2] - x[0]) * BOHR
            rows.append((t, r1, r2, e_pot, ekin, e_pot + ekin))
        rmax = max(rmax, np.linalg.norm(x[1] - x[0]) * BOHR, np.linalg.norm(x[2] - x[0]) * BOHR)
        if step == nstep:
            break
        a = f / m[:, None]
        x = x + v * dt + 0.5 * a * dt * dt          # velocity Verlet: positions
        try:
            e_pot, f_new, _ = model.energy_force(x)
        except RuntimeError:
            return {"failed": (step + 1) * dt_fs, "rmax": rmax, "nstep": nstep}
        v = v + 0.5 * (a + f_new / m[:, None]) * dt  # velocity Verlet: velocities
        f = f_new
    etot, times = np.array(etot), np.array(times)
    first = etot[times <= WINDOW_FS].mean()
    last = etot[times >= T_TOTAL_FS - WINDOW_FS].mean()
    return {
        "nstep": nstep,
        "fluct": float(etot.max() - etot.min()),
        "drift": float(last - first),
        "cycles": float(np.mean(model.cycles[1:])),
        "rows": rows,
    }


def main():
    g, x0 = start_geometry()
    print("BOMD of H2O, RHF/6-31G (PySCF analytic gradients), velocity Verlet, NVE, no thermostat")
    print(f"start: r(O-H) = {g['OH']} A and angle {g['HOH']} deg (public/data/h2o_normal_modes.json "
          f"meta.geometry), first O-H stretched by +0.10 A, all velocities zero")
    print(f"1 au of time = {AU_TIME_FS:.6f} fs; total simulated time {T_TOTAL_FS:.0f} fs per run")
    print()

    ref = run(0.25, 1e-10, report=True)
    print("reference run: dt = 0.25 fs, SCF conv_tol = 1e-10 Ha (every 20 fs)")
    print(f"{'t/fs':>6} {'r(O-H1)/A':>10} {'r(O-H2)/A':>10} {'E_pot/Ha':>15} {'E_kin/Ha':>11} {'E_tot/Ha':>15}")
    for t, r1, r2, ep, ek, et in ref["rows"]:
        print(f"{t:6.1f} {r1:10.4f} {r2:10.4f} {ep:15.8f} {ek:11.8f} {et:15.8f}")
    print()

    print("A. time step (SCF conv_tol = 1e-10 Ha)")
    print(f"{'dt/fs':>6} {'steps':>6} {'E_tot max-min/uHa':>18} {'drift/uHa':>10} {'SCF cycles/step':>16}")
    done = {0.25: ref}
    for dt in [0.25, 0.5, 1.0, 1.5, 2.0]:
        r = done[dt] if dt in done else run(dt, 1e-10)
        done[dt] = r
        if "failed" in r:
            print(f"{dt:6.2f} {r['nstep']:6d}   blew up: SCF failed at t = {r['failed']:.1f} fs, "
                  f"largest r(O-H) before that = {r['rmax']:.2f} A")
            continue
        print(f"{dt:6.2f} {r['nstep']:6d} {r['fluct'] * 1e6:18.2f} {r['drift'] * 1e6:10.2f} {r['cycles']:16.1f}")
    print()

    print("B. SCF convergence threshold (dt = 0.5 fs, SCF started from the previous density)")
    print(f"{'conv_tol/Ha':>11} {'E_tot max-min/uHa':>18} {'drift/uHa':>10} {'SCF cycles/step':>16}")
    for tol in [1e-10, 1e-6, 1e-4, 1e-3]:
        r = done[0.5] if tol == 1e-10 else run(0.5, tol)
        print(f"{tol:11.0e} {r['fluct'] * 1e6:18.2f} {r['drift'] * 1e6:10.2f} {r['cycles']:16.1f}")


if __name__ == "__main__":
    main()
