#!/usr/bin/env python3
"""Size consistency test: He atom vs. two He atoms 100 A apart, cc-pVDZ, all electrons (PySCF).

Evidence for the post-hf-methods page.
Run without arguments:  python scripts/examples/posthf_size_consistency.py
Output -> python/expected/posthf_size_consistency.txt

For a size-consistent method E(He...He, 100 A) must equal 2 x E(He): the two atoms
cannot interact at this distance. The last column shows the deviation.
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

from pyscf import cc, ci, gto, lib, mp, scf  # noqa: E402

lib.num_threads(1)

BASIS = "cc-pVDZ"
DIST = 100.0  # Angstrom
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)


def energies(atom):
    mol = gto.M(atom=atom, unit="Angstrom", basis=BASIS, charge=0, spin=0, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-12
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("RHF did not converge")
    out = {"HF": mf.e_tot}
    out["MP2"] = mp.MP2(mf).run().e_tot
    myci = ci.CISD(mf)
    myci.conv_tol = 1e-12
    myci.kernel()
    if not myci.converged:
        raise RuntimeError("CISD did not converge")
    out["CISD"] = myci.e_tot
    mycc = cc.CCSD(mf)
    mycc.conv_tol = 1e-12
    mycc.conv_tol_normt = 1e-9
    mycc.kernel()
    if not mycc.converged:
        raise RuntimeError("CCSD did not converge")
    out["CCSD"] = mycc.e_tot
    return out


def main():
    mono = energies("He 0 0 0")
    dimer = energies(f"He 0 0 0; He 0 0 {DIST}")
    print(f"He atom and He...He at {DIST:.0f} A, {BASIS}, all electrons, PySCF {__import__('pyscf').__version__}")
    print(f"{'method':<6} {'E(He) / Ha':>15} {'2 x E(He) / Ha':>16} {'E(He...He) / Ha':>16} {'diff / Ha':>12} {'diff / kcal/mol':>16}")
    for k in ("HF", "MP2", "CISD", "CCSD"):
        d = round(dimer[k] - 2 * mono[k], 10) + 0.0  # avoid printing -0.00000000
        print(f"{k:<6} {mono[k]:15.8f} {2 * mono[k]:16.8f} {dimer[k]:16.8f} {d:12.8f} {d * HA_TO_KCAL:16.4f}")


if __name__ == "__main__":
    main()
