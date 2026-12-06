#!/usr/bin/env python3
"""One- and two-particle density matrices of H2O: RHF idempotency and FCI natural occupations (PySCF).

Evidence for the density-matrix page.
Run without arguments:  python scripts/examples/density_matrix_h2o.py
Output -> python/expected/density_matrix_h2o.txt

Same molecule, basis and frozen core as scripts/examples/coupled_cluster_theory_h2o_stretch.py
(H2O, 6-31G, O 1s frozen, H-O-H 104.5 deg; O-H = 0.958 A and 2 x 0.958 A).

Conventions (spin-summed, PySCF):
  RHF AO density   D = 2 C_occ C_occ^T  -> Tr(D S) = N,  D S D = 2 D  (idempotency with overlap S)
  1-RDM (MO)       gamma_pq = sum_sigma <a+_p,sigma a_q,sigma>, eigenvalues n_i in [0, 2]
  2-RDM (MO)       dm2[p,q,r,s] = sum_{sigma,tau} <a+_p,sigma a+_r,tau a_s,tau a_q,sigma>
                   sum_pq dm2[p,p,q,q] = N(N - 1)
  energy           E = E_core + sum h_pq gamma_pq + 1/2 sum (pq|rs) dm2[p,q,r,s]
Idempotency of gamma/2 means every n_i is 0 or 2, i.e. sum_i n_i (2 - n_i) = 0.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import gto, lib, mcscf, scf  # noqa: E402

lib.num_threads(1)

BASIS = "6-31G"
NCORE = 1
R0_OH = 0.958
THETA = np.deg2rad(104.5)
SCALES = (1.0, 2.0)


def geometry(scale):
    r = R0_OH * scale
    x = r * np.sin(THETA / 2)
    y = r * np.cos(THETA / 2)
    return f"O 0 0 0; H {x:.6f} {y:.6f} 0; H {-x:.6f} {y:.6f} 0"


def run(scale):
    mol = gto.M(atom=geometry(scale), unit="Angstrom", basis=BASIS, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")
    S = mf.get_ovlp()
    D = mf.make_rdm1()
    out = {
        "N": mol.nelectron,
        "nao": mol.nao,
        "trDS": float(np.trace(D @ S)),
        "dsd": float(np.abs(D @ S @ D - 2 * D).max()),
        "dd": float(np.abs(D @ D - 2 * D).max()),
        "e_hf": mf.e_tot,
    }
    norb = mol.nao - NCORE
    nact = mol.nelectron - 2 * NCORE
    cas = mcscf.CASCI(mf, norb, nact)
    cas.fcisolver.conv_tol = 1e-12
    cas.fcisolver.max_cycle = 300
    e_fci = cas.kernel()[0]
    dm1, dm2 = cas.fcisolver.make_rdm12(cas.ci, norb, nact)
    h1, ecore = cas.get_h1eff()
    eri = cas.get_h2eff()
    from pyscf import ao2mo

    eri = ao2mo.restore(1, eri, norb)
    e_rdm = ecore + np.einsum("pq,pq", h1, dm1) + 0.5 * np.einsum("pqrs,pqrs", eri, dm2)
    n = np.sort(np.linalg.eigvalsh(dm1))[::-1]
    out.update(
        {
            "e_fci": e_fci,
            "e_rdm": float(e_rdm),
            "nact": nact,
            "noon": n,
            "tr1": float(np.trace(dm1)),
            "tr2": float(np.einsum("ppqq", dm2)),
            "nonidem": float(np.sum(n * (2 - n))),
            "hf_nonidem": 0.0,
            "c0sq": float(cas.ci[0, 0] ** 2),
        }
    )
    return out


def main():
    print(f"H2O, {BASIS}, PySCF {__import__('pyscf').__version__}; FCI with O 1s frozen (occupation 2 not listed)")
    for s in SCALES:
        r = run(s)
        print()
        print(f"R(O-H) = {s * R0_OH:.3f} A, basis functions = {r['nao']}, electrons = {r['N']}")
        print(f"  RHF: E = {r['e_hf']:.8f} Ha,  Tr(D S) = {r['trDS']:.10f},  "
              f"max|D S D - 2D| = {round(r['dsd'], 12) + 0.0:.1e},  max|D D - 2D| = {r['dd']:.4f}")
        print(f"  FCI: E = {r['e_fci']:.8f} Ha,  E from (h, gamma, (pq|rs), Gamma) = {r['e_rdm']:.8f} Ha,  "
              f"c0^2 = {r['c0sq']:.4f}")
        print(f"  FCI active-space 1-RDM: Tr(gamma) = {r['tr1']:.6f} (= {r['nact']}),  "
              f"sum_pq Gamma_ppqq = {r['tr2']:.6f} (= N(N-1) = {r['nact'] * (r['nact'] - 1)})")
        print("  natural orbital occupation numbers n_i (active, largest first):")
        print("   " + " ".join(f"{x:.4f}" for x in r["noon"]))
        print(f"  sum_i n_i (2 - n_i): RHF = 0 (all n_i = 2 or 0),  FCI = {r['nonidem']:.4f}")


if __name__ == "__main__":
    main()
