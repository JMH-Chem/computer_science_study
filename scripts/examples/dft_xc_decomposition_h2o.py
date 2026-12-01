#!/usr/bin/env python3
"""Exchange and correlation energies of H2O evaluated on one density (the HF density), PySCF.

Evidence for the density-functional-theory page: why the LDA total energy lies above HF.
Run without arguments:  python scripts/examples/dft_xc_decomposition_h2o.py
Output -> python/expected/dft_xc_decomposition_h2o.txt
Same fixed geometry and basis (6-31G(d)) as scripts/examples/dft_vs_hf_h2o.py.
  E_x(HF)    : exact (Hartree-Fock) exchange energy of the HF density matrix
  E_x(LDA)   : Slater (LDA) exchange functional evaluated on the same density
  E_c(VWN)   : VWN correlation functional evaluated on the same density
"""
from pyscf import dft, gto, scf

GEOM = """
O   0.000000  0.000000  0.000000
H   0.757481  0.586504  0.000000
H  -0.757481  0.586504  0.000000
"""


def main():
    mol = gto.M(atom=GEOM, unit="Angstrom", basis="6-31G(d)", charge=0, spin=0, verbose=0)
    mf = scf.RHF(mol)
    mf.conv_tol = 1e-10
    mf.kernel()
    if not mf.converged:
        raise RuntimeError("SCF did not converge")
    dm = mf.make_rdm1()
    _, vk = mf.get_jk(mol, dm)
    ex_hf = -0.25 * float((dm * vk).sum())  # closed shell: E_x = -1/4 tr(P K)

    grids = dft.gen_grid.Grids(mol)
    grids.level = 3
    grids.build()
    ni = dft.numint.NumInt()
    _, ex_lda, _ = ni.nr_rks(mol, grids, "lda,", dm)
    _, ec_vwn, _ = ni.nr_rks(mol, grids, ",vwn", dm)

    print("H2O, fixed geometry (O-H 0.958 A, H-O-H 104.5 deg), 6-31G(d), HF density, PySCF")
    print(f"E_x(HF)              = {ex_hf:.6f} Ha")
    print(f"E_x(LDA, Slater)     = {ex_lda:.6f} Ha")
    print(f"E_c(VWN)             = {ec_vwn:.6f} Ha")
    print(f"E_x(LDA) - E_x(HF)   = {ex_lda - ex_hf:.6f} Ha")
    print(f"E_x(LDA) + E_c(VWN) - E_x(HF) = {ex_lda + ec_vwn - ex_hf:.6f} Ha")


if __name__ == "__main__":
    main()
