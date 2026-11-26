from pathlib import Path
import json, zipfile, tempfile, re, subprocess, sys
from PIL import Image
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1]).resolve()
manifest=json.loads((root/'extension/manifest.json').read_text())
for f in (root/'extension').glob('*.js'):
 subprocess.run(['node','--check',str(f)],check=True)
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
 for f in sorted((root/'extension').rglob('*')):
  if f.is_file():z.write(f,f.relative_to(root/'extension'))
 z.write(root/'README.md','HUONG-DAN.md')
 z.write(root/'TEST-REPORT.md','KIEM-THU.md')
 for f in sorted(root.rglob('*')):
  rel=f.relative_to(root)
  if f.is_file() and not any(x in rel.parts for x in ['.git','node_modules','output']):z.write(f,Path('development')/rel)
with tempfile.TemporaryDirectory() as td:
 with zipfile.ZipFile(out) as z:
  assert z.testzip() is None
  assert 'manifest.json' in z.namelist()
  assert not any('..' in Path(n).parts or n.startswith('/') for n in z.namelist())
  z.extractall(td)
 base=Path(td)
 refs=[manifest['background']['service_worker'],manifest['action']['default_popup'],*manifest['icons'].values()]
 for cs in manifest['content_scripts']:refs.extend(cs['js'])
 refs+=re.findall(r'(?:src|href)="([^"]+)"',(base/'popup.html').read_text())
 for ref in refs:assert (base/ref).is_file(),ref
 for size,file in manifest['icons'].items():
  with Image.open(base/file) as im:assert im.size==(int(size),int(size));im.verify()
print(json.dumps({'file':str(out),'bytes':out.stat().st_size,'version':manifest['version'],'manifestAtRoot':True,'references':'valid','zipCRC':'valid'}))
