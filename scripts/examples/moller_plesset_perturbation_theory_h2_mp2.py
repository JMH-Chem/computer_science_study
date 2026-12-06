#!/usr/bin/env python3
"""RMP2 and UMP2 along the H2 dissociation curve, cc-pVDZ (PySCF), compared with FCI.

Evidence for the moller-plesset-perturbation-theory page.
Run without arguments:  python scripts/examples/moller_plesset_perturbation_theory_h2_mp2.py
Output -> python/expected/moller_plesset_perturbation_theory_h2_mp2.txt

The FCI energies and the atom limit are read from public/data/h2_dissociation.json
(same basis, written by scripts/gen_h2_dissociation.py); RHF/UHF/MP2 are recomputed here.
The RHF energy is printed next to the JSON value as a consistency check.
UHF is started from a broken-symmetry guess (alpha on atom A, beta on atom B, as for the JSON);
where it collapses to RHF the UMP2 column equals RMP2.
"""
import json
import os
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import gto, lib, mp, scf  # noqa: E402

lib.num_threads(1)

ROOT = Path(__file__).resolve().parent.parent.parent
DATA = ROOT / "public" / "data" / "h2_dissociation.json"
BASIS = "cc-pVDZ"
RS = (0.75, 1.0, 1.25, 1.5, 2.0, 3.0, 4.0)
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)


def broken_symmetry_dm(mol, mf_r):
    """alpha density on the first atom's functions, beta on the second's (from the RHF density)."""
    dm = mf_r.make_rdm1() / 2
    labels = mol.ao_labels(fmt=False)
    a_idx = [i for i, l in enumerate(labels) if l[0] == 0]
    b_idx = [i for i, l in enumerate(labels) if l[0] == 1]
    da, db = dm.copy(), dm.copy()
    for i in a_idx:
        db[i, :] *= 0.2
        db[:, i] *= 0.2
    for i in b_idx:
        da[i, :] *= 0.2
        da[:, i] *= 0.2
    return np.array([da, db])


def main():
    d = json.loads(DATA.read_text(encoding="utf8"))
    idx = {round(r, 2): i for i, r in enumerate(d["R"])}
    atom = d["atomLimit"]
    print(f"H2, {BASIS}, all electrons, PySCF {__import__('pyscf').__version__}; E(FCI) and 2E(H) from public/data/h2_dissociation.json")
    print(f"{'R/A':>5} {'RHF(json)':>12} {'RHF(here)':>12} {'gap/Ha':>8} {'RMP2-FCI':>10} {'UMP2-FCI':>10} {'<S2>UHF':>8} "
          f"{'RMP2-2E(H)':>11} {'FCI-2E(H)':>10}  (energies in Ha)")
    for R in RS:
        mol = gto.M(atom=f"H 0 0 0; H 0 0 {R}", unit="Angstrom", basis=BASIS, verbose=0)
        mf = scf.RHF(mol)
        mf.conv_tol = 1e-11
        mf.kernel()
        e_rmp2 = mp.MP2(mf).run().e_tot
        nocc = mol.nelectron // 2
        gap = mf.mo_energy[nocc] - mf.mo_energy[nocc - 1]
        umf = scf.UHF(mol)
        umf.conv_tol = 1e-11
        umf.kernel(dm0=broken_symmetry_dm(mol, mf))
        umf = umf.newton().run() if not umf.converged else umf
        if umf.e_tot > mf.e_tot - 1e-8:  # collapsed onto RHF
            e_ump2, s2 = e_rmp2, 0.0
        else:
            e_ump2 = mp.UMP2(umf).run().e_tot
            s2 = umf.spin_square()[0]
        i = idx[round(R, 2)]
        e_fci = d["curves"]["FCI"][i]
        print(f"{R:5.2f} {d['curves']['RHF'][i]:12.8f} {mf.e_tot:12.8f} {gap:8.4f} {e_rmp2 - e_fci:10.6f} "
              f"{e_ump2 - e_fci:10.6f} {s2:8.4f} {e_rmp2 - atom:11.6f} {e_fci - atom:10.6f}")


if __name__ == "__main__":
    main()
