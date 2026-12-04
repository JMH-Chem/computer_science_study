#!/usr/bin/env python3
"""Correlation-method hierarchy for H2O at one fixed geometry, 6-31G(d), frozen O 1s core (PySCF).

Evidence for the post-hf-methods page.
Run without arguments:  python scripts/examples/posthf_h2o_hierarchy.py
Output -> python/expected/posthf_h2o_hierarchy.txt

Same geometry and basis as scripts/examples/dft_vs_hf_h2o.py (O-H 0.958 A, H-O-H 104.5 deg).
Frozen core: the O 1s orbital is kept doubly occupied in every correlated method,
so all correlation energies below are valence correlation energies in this basis.
FCI is done as a CASCI over all 17 non-core orbitals with 8 electrons (= frozen-core FCI),
which is the exact answer for this basis and this frozen core.
Only differences between methods are meant to be read; no experimental values are used.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

from pyscf import cc, ci, gto, lib, mcscf, mp, scf  # noqa: E402

lib.num_threads(1)

GEOM = """
O   0.000000  0.000000  0.000000
H   0.757481  0.586504  0.000000
H  -0.757481  0.586504  0.000000
"""
BASIS = "6-31G(d)"
NCORE = 1  # frozen O 1s
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)


def main():
    mol = gto.M(atom=GEOM, unit="Angstrom", basis=BASIS, charge=0, spin=0, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-11
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")

    e_mp2 = mp.MP2(mf, frozen=NCORE).run().e_corr

    myci = ci.CISD(mf, frozen=NCORE)
    myci.conv_tol = 1e-10
    myci.kernel()
    if not myci.converged:
        raise RuntimeError("CISD did not converge")

    mycc = cc.CCSD(mf, frozen=NCORE)
    mycc.conv_tol = 1e-10
    mycc.conv_tol_normt = 1e-8
    mycc.kernel()
    if not mycc.converged:
        raise RuntimeError("CCSD did not converge")
    e_t = mycc.ccsd_t()
    t1diag = float((mycc.t1**2).sum() ** 0.5 / (2 * mycc.nocc) ** 0.5)

    nmo = mol.nao - NCORE
    nelec = mol.nelectron - 2 * NCORE
    cas = mcscf.CASCI(mf, nmo, nelec)
    cas.fcisolver.conv_tol = 1e-10
    cas.fcisolver.max_cycle = 200
    e_fci_tot = cas.kernel()[0]
    e_fci = e_fci_tot - mf.e_tot

    rows = [
        ("HF", 0.0),
        ("MP2", e_mp2),
        ("CISD", myci.e_corr),
        ("CCSD", mycc.e_corr),
        ("CCSD(T)", mycc.e_corr + e_t),
        ("FCI", e_fci),
    ]
    e_cct = mycc.e_corr + e_t
    print(f"H2O, fixed geometry (O-H 0.958 A, H-O-H 104.5 deg), {BASIS}, frozen O 1s, PySCF {__import__('pyscf').__version__}")
    print(f"basis functions = {mol.nao}, correlated electrons = {nelec}, correlated orbitals = {nmo}")
    print(f"{'method':<9} {'E_total / Ha':>15} {'E_corr / Ha':>13} {'% of FCI':>9} {'% of CCSD(T)':>13} {'E - E(FCI) / kcal/mol':>22}")
    for name, ec in rows:
        pf, pc = 100 * ec / e_fci + 0.0, 100 * ec / e_cct + 0.0  # +0.0 avoids printing -0.00
        print(f"{name:<9} {mf.e_tot + ec:15.8f} {ec:13.8f} {pf:9.2f} {pc:13.2f} "
              f"{(ec - e_fci) * HA_TO_KCAL:22.2f}")
    print(f"(T) correction = {e_t:.8f} Ha")
    print(f"T1 diagnostic (CCSD) = {t1diag:.4f}")


if __name__ == "__main__":
    main()
