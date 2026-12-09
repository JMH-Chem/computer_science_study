#!/usr/bin/env python3
"""Dipole moment and polarizability of H2O as field derivatives of the energy (PySCF).

Evidence for the molecular-property page.
Run without arguments:  python scripts/examples/molecular_property_h2o_field.py
Output -> python/expected/molecular_property_h2o_field.txt

System: H2O, neutral singlet (charge 0, spin 0), fixed geometry O-H 0.958 A, H-O-H 104.5 deg
(the same geometry as scripts/examples/dft_vs_hf_h2o.py). Molecule in the yz plane, C2 axis = z,
H atoms on the +z side. Origin of the field operator = centre of nuclear charge.

Conventions (atomic units unless stated):
  perturbed one-electron operator   h(F) = h + F . r      (electron charge -1)
  E(F) = E0 - mu . F - 1/2 F . alpha . F - ...
  finite field  mu_z    = -[E(+h) - E(-h)] / 2h
                alpha_zz = -[E(+h) - 2 E(0) + E(-h)] / h^2
  expectation   mu = sum_A Z_A R_A - Tr(D r)   (PySCF dip_moment)
  analytic alpha: coupled-perturbed HF (CPHF) linear response, solved with pyscf.scf.cphf
  units: 1 a.u. of dipole = AU2DEBYE D (pyscf.data.nist), 1 a.u. of polarizability = a0^3 = BOHR^3 A^3
"""
import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np  # noqa: E402
from pyscf import gto, lib, mp, scf  # noqa: E402
from pyscf.data import nist  # noqa: E402
from pyscf.scf import cphf  # noqa: E402

lib.num_threads(1)

R0_OH = 0.958
THETA = np.deg2rad(104.5)
_X = R0_OH * np.sin(THETA / 2)
_Z = R0_OH * np.cos(THETA / 2)
GEOM = f"O 0 0 0; H 0 {_X:.6f} {_Z:.6f}; H 0 {-_X:.6f} {_Z:.6f}"
BASES = ("6-31G(d)", "cc-pVDZ", "aug-cc-pVDZ", "aug-cc-pVTZ")
H_STEP = 1e-3
A3 = nist.BOHR ** 3  # a.u. of polarizability in A^3


class Field:
    def __init__(self, basis):
        self.mol = gto.M(atom=GEOM, unit="Angstrom", basis=basis, charge=0, spin=0, verbose=0)
        mol = self.mol
        z = mol.atom_charges()
        self.centre = z @ mol.atom_coords() / z.sum()
        with mol.with_common_orig(self.centre):
            self.r = mol.intor_symmetric("int1e_r", comp=3)
        self.h0 = scf.hf.get_hcore(mol)

    def scf(self, F, tol=1e-12):
        mf = scf.RHF(self.mol)
        mf.conv_tol = tol
        hc = self.h0 + np.einsum("x,xij->ij", F, self.r)
        mf.get_hcore = lambda *args: hc
        mf.kernel()
        if not mf.converged:
            raise RuntimeError("RHF did not converge")
        return mf

    def energy(self, comp, h, tol=1e-12, method="hf"):
        F = np.zeros(3)
        F[comp] = h
        mf = self.scf(F, tol)
        if method == "hf":
            return mf.e_tot
        pt = mp.MP2(mf)
        pt.kernel()
        return mf.e_tot + pt.e_corr


def cphf_alpha(mf, r):
    """Static RHF polarizability tensor from the coupled-perturbed HF equations."""
    mo_e, mo_c, mo_occ = mf.mo_energy, mf.mo_coeff, mf.mo_occ
    orbo = mo_c[:, mo_occ > 0]
    orbv = mo_c[:, mo_occ == 0]
    nocc, nvir = orbo.shape[1], orbv.shape[1]
    h1 = lib.einsum("xpq,pa,qi->xai", r, orbv, orbo)
    vresp = mf.gen_response(mo_c, mo_occ, hermi=1)

    def fvind(x):
        x = x.reshape(-1, nvir, nocc)
        dm = np.array([orbv @ (2 * u) @ orbo.T for u in x])
        dm = dm + dm.transpose(0, 2, 1)
        v1 = vresp(dm)
        return lib.einsum("xpq,pa,qi->xai", v1, orbv, orbo).reshape(len(x), -1)

    u = cphf.solve(fvind, mo_e, mo_occ, h1, None, max_cycle=100, tol=1e-9, verbose=0)[0]
    e2 = np.einsum("xai,yai->xy", h1, u)
    return -2 * (e2 + e2.T)


def ff_mu_alpha(fd, comp, h, e0, tol=1e-12, method="hf"):
    ep = fd.energy(comp, h, tol, method)
    em = fd.energy(comp, -h, tol, method)
    return -(ep - em) / (2 * h), -(ep - 2 * e0 + em) / h ** 2


def main():
    print(f"H2O (charge 0, singlet), O-H {R0_OH} A, H-O-H 104.5 deg; C2 axis = z, molecule in yz plane; "
          f"PySCF {__import__('pyscf').__version__}")
    print(f"units: 1 a.u. dipole = {nist.AU2DEBYE:.6f} D,  1 a.u. polarizability = a0^3 = {A3:.6f} A^3")
    print(f"finite field: central differences, h = {H_STEP} a.u., RHF conv_tol 1e-12")
    print()
    print("1) RHF: expectation-value dipole vs finite-field dipole, CPHF vs finite-field polarizability")
    print(f"{'basis':<12} {'nbf':>4} {'E(RHF) / Ha':>14} {'mu_z <r> / au':>14} {'mu_z FF / au':>13} "
          f"{'mu / D':>7} {'a_xx':>7} {'a_yy':>7} {'a_zz':>7} {'a_zz FF':>8} {'a_iso / au':>10} {'a_iso / A^3':>11}")
    keep = {}
    for basis in BASES:
        fd = Field(basis)
        mf0 = fd.scf(np.zeros(3))
        mu_exp = mf0.dip_moment(unit="au", verbose=0)[2]
        a = cphf_alpha(mf0, fd.r)
        mu_ff, a_ff = ff_mu_alpha(fd, 2, H_STEP, mf0.e_tot)
        iso = np.trace(a) / 3
        print(f"{basis:<12} {fd.mol.nao:>4} {mf0.e_tot:>14.8f} {mu_exp:>14.6f} {mu_ff:>13.6f} "
              f"{mu_exp * nist.AU2DEBYE:>7.4f} {a[0, 0]:>7.3f} {a[1, 1]:>7.3f} {a[2, 2]:>7.3f} {a_ff:>8.3f} "
              f"{iso:>10.3f} {iso * A3:>11.4f}")
        keep[basis] = (fd, mf0, mu_exp, a)

    print()
    fd, mf0, mu_ref, a = keep["aug-cc-pVDZ"]
    a_ref = a[2, 2]
    print(f"2) step size h (aug-cc-pVDZ, RHF): error of finite-field values vs <r> dipole {mu_ref:.6f} "
          f"and CPHF a_zz {a_ref:.6f} a.u.")
    print(f"  E(0) = {mf0.e_tot:.12f} Ha (conv_tol 1e-12)")
    print(f"{'h / au':>8} {'E(+h) / Ha':>18} {'E(-h) / Ha':>18} {'d(mu_z)':>10} {'d(a_zz)':>10}")
    for h in (1e-1, 3e-2, 1e-2, 3e-3, 1e-3, 1e-4, 1e-5):
        ep = fd.energy(2, h)
        em = fd.energy(2, -h)
        m1 = -(ep - em) / (2 * h)
        a1 = -(ep - 2 * mf0.e_tot + em) / h ** 2
        print(f"{h:>8.0e} {ep:>18.12f} {em:>18.12f} {m1 - mu_ref:>+10.2e} {a1 - a_ref:>+10.2e}")

    print()
    print("3) MP2 (all electrons), aug-cc-pVDZ: expectation value with the unrelaxed density vs finite field")
    pt = mp.MP2(mf0)
    pt.kernel()
    e0_mp2 = mf0.e_tot + pt.e_corr
    dm_mo = pt.make_rdm1()
    dm_ao = mf0.mo_coeff @ dm_mo @ mf0.mo_coeff.T
    mol = fd.mol
    z = mol.atom_charges()
    nuc = z @ (mol.atom_coords() - fd.centre)
    mu_unrel = nuc[2] - np.einsum("ij,ji", fd.r[2], dm_ao)
    mu_mp2, a_mp2 = ff_mu_alpha(fd, 2, H_STEP, e0_mp2, 1e-12, method="mp2")
    print(f"  E(MP2) = {e0_mp2:.8f} Ha")
    print(f"  mu_z: RHF {mu_ref:.6f} au ({mu_ref * nist.AU2DEBYE:.4f} D),  "
          f"MP2 unrelaxed-density <r> {mu_unrel:.6f} au ({mu_unrel * nist.AU2DEBYE:.4f} D),  "
          f"MP2 finite field {mu_mp2:.6f} au ({mu_mp2 * nist.AU2DEBYE:.4f} D)")
    print(f"  a_zz: RHF (CPHF) {a_ref:.3f} au,  MP2 finite field {a_mp2:.3f} au")


if __name__ == "__main__":
    main()
