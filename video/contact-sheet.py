"""Make one contact sheet per scene from <outdir>/stills/*.png -> <outdir>/sheets/NN.png. Usage: python contact-sheet.py <outdir>"""
import sys, glob, os
from PIL import Image
d = sys.argv[1]
files = sorted(glob.glob(os.path.join(d, 'stills', '*.png')))
groups = {}
for f in files:
    groups.setdefault(os.path.basename(f)[:2], []).append(f)
os.makedirs(os.path.join(d, 'sheets'), exist_ok=True)
W, H = 960, 540
for k, fs in groups.items():
    cols = 2
    rows = (len(fs) + 1) // 2
    sheet = Image.new('RGB', (cols * W, rows * H), 'white')
    for i, f in enumerate(fs):
        im = Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS)
        sheet.paste(im, ((i % cols) * W, (i // cols) * H))
    sheet.save(os.path.join(d, 'sheets', f'{k}.png'))
print(len(groups), 'sheets')
