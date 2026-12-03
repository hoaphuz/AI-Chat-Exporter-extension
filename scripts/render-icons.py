# Chạy trong thư mục assets/: python3 ../scripts/render-icons.py  (cần: pip install playwright && playwright install chromium)
import pathlib
from playwright.sync_api import sync_playwright
A=pathlib.Path('.').resolve(); R=A.parent
icon=(A/'logo/icon.svg').read_text(); small=(A/'logo/icon-small.svg').read_text()
FONT="system-ui,'Segoe UI','Noto Sans',Arial,sans-serif"
def banner(w,h,big,sub=True):
    s=h*0.42 if big else h*0.5
    return f"""<html><body style="margin:0;width:{w}px;height:{h}px;display:flex;align-items:center;gap:{h*0.08}px;padding:0 {h*0.14}px;box-sizing:border-box;
background:radial-gradient(circle at 85% 20%,#a78bfa55,transparent 45%),linear-gradient(135deg,#0f1b3d,#1e1b4b 60%,#2e1065);font-family:{FONT};color:#fff">
<div style="width:{s}px;height:{s}px;flex:none;filter:drop-shadow(0 12px 30px #0008)">{icon}</div>
<div><div style="font-weight:800;font-size:{h*0.13}px;letter-spacing:-.02em;line-height:1.1">AI Chat Exporter</div>
{f'<div style="font-size:{h*0.052}px;color:#c7d2fe;margin-top:{h*0.03}px;line-height:1.4">Xuất hội thoại Google AI Mode, ChatGPT, Claude<br>sang Markdown · HTML · JSON</div>' if sub else ''}
{f'<div style="display:flex;gap:10px;margin-top:{h*0.05}px">'+''.join(f'<span style="border:1px solid #ffffff40;border-radius:999px;padding:{h*0.01}px {h*0.03}px;font-size:{h*0.035}px;color:#e0e7ff">{t}</span>' for t in ['Chrome','Firefox','Mã nguồn mở'])+'</div>' if big else ''}
</div></body></html>"""
with sync_playwright() as p:
    b=p.chromium.launch()
    def shot(html,w,h,out,transparent=False):
        pg=b.new_page(viewport={'width':w,'height':h})
        pg.set_content(html); pg.screenshot(path=str(out),omit_background=transparent); pg.close()
    def svgpng(svg,n,out):
        shot(f'<html><body style="margin:0;background:transparent">{svg.replace("<svg ",f"<svg width={n} height={n} ",1)}</body></html>',n,n,out,True)
    for n in (16,19,32,38,48,64,96,128,256,512):
        svgpng(small if n<=19 else icon,n,R/'icons'/f'icon-{n}.png' if n in (16,32,48,128) else A/'logo'/f'icon-{n}.png')
    for n in (16,32,48,128): (A/'logo'/f'icon-{n}.png').write_bytes((R/'icons'/f'icon-{n}.png').read_bytes())
    shot(banner(1280,640,True),1280,640,A/'store/social-preview-1280x640.png')
    shot(banner(440,280,False),440,280,A/'store/promo-small-440x280.png')
    shot(banner(1400,560,True),1400,560,A/'store/promo-marquee-1400x560.png')
    # preview sheet
    uis=''.join(f'<div style="text-align:center;font-size:12px;color:#5f6b7a"><div style="color:#1f2328">{(A/"ui"/f).read_text()}</div>{f[:-4]}</div>' for f in sorted(x.name for x in (A/'ui').iterdir()))
    sizes=''.join(f'<div style="text-align:center;font-size:12px;color:#5f6b7a"><img src="file://{A}/logo/icon-{n}.png" width="{n}" height="{n}"><br>{n}px</div>' for n in (16,19,32,48,64,128))
    sheet=f"""<html><body style="margin:0;padding:32px;font-family:{FONT};background:#f6f7f9;width:1000px">
<h2 style="margin:0 0 16px">Biểu tượng tiện ích</h2><div style="display:flex;gap:28px;align-items:flex-end;background:#fff;padding:24px;border-radius:14px">{sizes}
<div style="background:#1f232a;padding:14px;border-radius:10px;display:flex;gap:14px;align-items:flex-end"><img src="file://{A}/logo/icon-16.png"><img src="file://{A}/logo/icon-32.png" width=32><img src="file://{A}/logo/icon-48.png" width=48></div>
<div style="width:64px;height:64px;color:#7c3aed">{(A/'logo/icon-mono.svg').read_text()}</div></div>
<h2 style="margin:28px 0 16px">Biểu tượng giao diện (24px, nét 2px)</h2><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:18px;background:#fff;padding:24px;border-radius:14px">{uis}</div>
<h2 style="margin:28px 0 16px">Ảnh cho GitHub &amp; cửa hàng</h2><img src="file://{A}/store/social-preview-1280x640.png" width="620" style="border-radius:10px"> <img src="file://{A}/store/promo-small-440x280.png" width="340" style="border-radius:10px;vertical-align:top">
</body></html>"""
    pg=b.new_page(viewport={'width':1064,'height':800}); pathlib.Path('/tmp/sheet.html').write_text(sheet); pg.goto('file:///tmp/sheet.html'); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/sheet.png',full_page=True)
    b.close()
