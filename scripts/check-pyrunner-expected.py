"""Run every PyRunner code string found in concept MDX files and compare with its expected output file.

Usage: python scripts/check-pyrunner-expected.py [--strict]   (exit 1 on any mismatch)

Outputs are compared character by character. A few examples print roundoff-level residuals or follow
chaotic/branching numerics (minimisation paths, long MD runs), so their digits depend on which BLAS
kernel the CPU selects. Those are listed in PLATFORM_SENSITIVE: for them a differing output passes
if the code runs and prints the same number of lines, and the difference is shown as a NOTE.
--strict compares every output exactly (use on the machine that generated the expected files).
"""
import difflib, pathlib, re, subprocess, sys

STRICT = "--strict" in sys.argv
PLATFORM_SENSITIVE = {
    "direct_inversion_in_iterative_subspace_toy.txt",
    "energy_minimization_lj_cluster.txt",
    "hf_heh_sto3g.txt",
    "matrix_decomposition_four.txt",
    "numerical_integration_rules.txt",
    "thermostat_barostat_fluctuation.txt",
}

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONCEPTS = ROOT / "src" / "content" / "concepts"
bad = 0
total = 0
for mdx in sorted(CONCEPTS.glob("*.mdx")):
    text = mdx.read_text(encoding="utf8")
    imports = dict(
        (m.group(1), (mdx.parent / m.group(2)).resolve())
        for m in re.finditer(r"import\s+(\w+)\s+from\s+'([^']+\.txt)\?raw'", text)
    )
    codes = dict((m.group(1), m.group(2)) for m in re.finditer(r"export const (\w+) = `(.*?)`;", text, re.S))
    for m in re.finditer(r"<PyRunner\b(.*?)/>", text, re.S):
        attrs = m.group(1)
        c = re.search(r"code=\{(\w+)\}", attrs)
        e = re.search(r"expected=\{(\w+)\}", attrs)
        if not c or not e:
            continue
        total += 1
        code = codes[c.group(1)].replace("\\`", "`").replace("\\\\", "\\")
        expected = imports[e.group(1)].read_text(encoding="utf8")
        out = subprocess.run([sys.executable, "-c", code], cwd=ROOT / "python", capture_output=True, text=True)
        name = imports[e.group(1)].name
        exp_lines = expected.rstrip().splitlines()
        got_lines = out.stdout.rstrip().splitlines()
        ok = out.returncode == 0 and got_lines == exp_lines
        if not ok:
            diff = [
                line for line in difflib.unified_diff(exp_lines, got_lines, "expected", "actual", lineterm="", n=0)
                if not line.startswith(("---", "+++", "@@"))
            ]
            soft = (
                not STRICT and name in PLATFORM_SENSITIVE
                and out.returncode == 0 and len(got_lines) == len(exp_lines)
            )
            print(f"{'NOTE (platform-sensitive)' if soft else 'MISMATCH'} {mdx.name}: {c.group(1)} vs {name}")
            for line in diff[:12]:
                print("    " + line[:160])
            if out.returncode != 0:
                print(out.stderr[-400:])
            if not soft:
                bad += 1
print(f"{total - bad}/{total} PyRunner outputs match their expected files")
sys.exit(1 if bad else 0)
