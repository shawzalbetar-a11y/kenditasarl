from pathlib import Path
import json, zipfile, hashlib

root = Path(__file__).resolve().parent.parent
inventory = json.loads((root / 'docs/phase09a2/file-inventory.json').read_text(encoding='utf-8'))
files = list((root / 'docs/phase09a2').rglob('*'))
files += list((root / 'scripts').glob('phase09a2-*'))
files += [root / p for p in inventory['changedExisting'] + inventory['newRuntime'] if p.startswith('src/')]
files += [root / 'KENDINTASARLA_PHASE09A2_PERFORMANCE_AND_UX_REPORT.md', root / 'KENDINTASARLA_PHASE09A2_ACCEPTANCE_RESULTS.json']
files = sorted({p for p in files if p.is_file()})
archive = root / 'KENDINTASARLA_PHASE09A2_EVIDENCE.zip'
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for p in files:
        z.write(p, p.relative_to(root).as_posix())
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    assert not any('.env' in name for name in z.namelist())
result = {'archive': archive.name, 'entries': len(files), 'bytes': archive.stat().st_size, 'sha256': hashlib.sha256(archive.read_bytes()).hexdigest(), 'crcVerified': True}
(root / 'KENDINTASARLA_PHASE09A2_EVIDENCE.manifest.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps(result))
