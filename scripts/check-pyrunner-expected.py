"""Run every PyRunner code string found in concept MDX files and compare with its expected output file.

Usage: python scripts/check-pyrunner-expected.py   (exit 1 on any mismatch)
"""
import pathlib, re, subprocess, sys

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
        ok = out.returncode == 0 and out.stdout.rstrip() == expected.rstrip()
        if not ok:
            bad += 1
            print(f"MISMATCH {mdx.name}: {c.group(1)} vs {imports[e.group(1)].name}")
            if out.returncode != 0:
                print(out.stderr[-400:])
print(f"{total - bad}/{total} PyRunner outputs match their expected files")
sys.exit(1 if bad else 0)
