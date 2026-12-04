#!/usr/bin/env python3
"""Read public/data/h2_dissociation.json (RHF/UHF/FCI/CASSCF(2,2), cc-pVDZ) and print the
derived numbers quoted on the electron-correlation page. No new quantum chemistry is done here;
every value is read from, or computed by simple arithmetic on, the JSON written by
scripts/gen_h2_dissociation.py (PySCF 2.15.1).

Run without arguments:  python scripts/examples/correlation_h2_summary.py
Output -> python/expected/correlation_h2_summary.txt
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
DATA = ROOT / "public" / "data" / "h2_dissociation.json"
HA_TO_KCAL = 627.5094740631  # src/lib/units.ts (CODATA 2018)


def main():
    d = json.loads(DATA.read_text(encoding="utf8"))
    R, c, s2, atom = d["R"], d["curves"], d["uhfS2"], d["atomLimit"]
    meta = d["meta"]
    idx = {round(r, 2): i for i, r in enumerate(R)}

    def row(r):
        i = idx[round(r, 2)]
        return {k: c[k][i] for k in ("RHF", "UHF", "FCI", "CASSCF(2,2)")}, s2[i]

    print(f"H2, {meta['basis']}, {meta['program']} (data: public/data/h2_dissociation.json)")
    req = meta["equilibrium"]["R"]
    e, _ = row(req)
    ec = e["FCI"] - e["RHF"]
    print(f"FCI minimum on the grid: R = {req:.2f} A, E(FCI) = {e['FCI']:.8f} Ha, E(RHF) = {e['RHF']:.8f} Ha")
    print(f"E_corr = E(FCI) - E(RHF) at R = {req:.2f} A: {ec:.8f} Ha = {ec * HA_TO_KCAL:.2f} kcal/mol "
          f"({100 * ec / e['FCI']:.2f} % of E(FCI))")
    print(f"2 x E(H) (atomLimit) = {atom:.8f} Ha")
    print(f"De(FCI)  = 2E(H) - E(FCI, R = {req:.2f})  = {(atom - e['FCI']) * HA_TO_KCAL:.2f} kcal/mol")
    print(f"De(RHF)  = 2E(H) - E(RHF, R = {req:.2f})  = {(atom - e['RHF']) * HA_TO_KCAL:.2f} kcal/mol")
    cf = meta["cfPoint"]["R"]
    print(f"Coulson-Fischer point (first R with E(RHF) - E(UHF) > {meta['cfPoint']['threshold']:g} Ha): R = {cf:.2f} A")
    print(f"{'R / A':>6} {'RHF - 2E(H)':>12} {'UHF - 2E(H)':>12} {'FCI - 2E(H)':>12} {'RHF - FCI':>11} {'CAS - FCI':>11} {'<S2> UHF':>9}  (Ha)")
    for r in (req, 1.0, cf, 1.5, 2.0, 3.0, 4.0):
        e, s = row(r)
        print(f"{r:6.2f} {e['RHF'] - atom:12.6f} {e['UHF'] - atom:12.6f} {e['FCI'] - atom:12.6f} "
              f"{e['RHF'] - e['FCI']:11.6f} {e['CASSCF(2,2)'] - e['FCI']:11.6f} {s:9.6f}")
    e4, _ = row(4.0)
    e0, _ = row(req)
    print(f"CASSCF(2,2) - FCI: R = {req:.2f} A {(e0['CASSCF(2,2)'] - e0['FCI']) * HA_TO_KCAL:.2f} kcal/mol, "
          f"R = 4.00 A {(e4['CASSCF(2,2)'] - e4['FCI']) * HA_TO_KCAL:.2f} kcal/mol")
    print(f"R = 4.00 A: E(RHF) - 2E(H) = {(e4['RHF'] - atom):.8f} Ha = {(e4['RHF'] - atom) * HA_TO_KCAL:.2f} kcal/mol")


if __name__ == "__main__":
    main()
