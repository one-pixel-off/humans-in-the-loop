from PIL import Image, ImageMath, ImageFilter
from pathlib import Path
root=Path('assets')
for folder in ['hero-sequence','hero-sequence-small']:
    out=root/(folder+'-rim');out.mkdir(exist_ok=True)
    for src in sorted((root/folder).glob('*.webp')):
        im=Image.open(src).convert('RGBA');r,g,b,a=im.split()
        rf,gf,bf=[c.convert('F') for c in (r,g,b)]
        gain=ImageMath.unsafe_eval('0.035 + min(max(max(min(g,b)-r*1.12-3,0)*0.04, max(r-g*2.8-8,0)*0.04),0.95)',r=rf,g=gf,b=bf)
        gain=ImageMath.unsafe_eval("convert(k*200, 'L')",k=gain).filter(ImageFilter.GaussianBlur(2))
        gain=ImageMath.unsafe_eval("convert(k, 'F')/200",k=gain)
        channels=[ImageMath.unsafe_eval("convert(c*k, 'L')",c=c,k=gain) for c in (rf,gf,bf)]
        Image.merge('RGBA',(*channels,a)).save(out/src.name,quality=85,method=4)
    print(folder, 'done',flush=True)
