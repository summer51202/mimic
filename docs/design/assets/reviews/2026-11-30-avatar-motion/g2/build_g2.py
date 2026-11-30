"""Build G2 sheets and previews using the approved G1 PNGs. Requires Pillow."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent
ASSETS = OUT.parents[5] / "web/public/pixel-ui/v1"
CLASSES = ("warrior", "mage", "ranger", "rogue", "physician", "bard", "alchemist", "cartographer")
SIZES = {"desktop": (128, 160, 64, 156), "phone": (104, 128, 52, 125)}
TIMES = [320, 320, 140, 140, 160, 140, 120]
CLEAR = (0, 0, 0, 0)
REVISED = {"warrior", "mage", "physician", "alchemist"}
# Belt top and eye rectangles, separately placed on each approved sprite.
POSE = {
    "warrior": ((91, (66,53,73,57), (78,54,83,57)), (73, (54,45,59,48), (64,45,68,48))),
    "mage": ((95, (60,56,67,61), (73,57,78,61)), (75, (51,47,56,50), (61,46,66,50))),
    "ranger": ((91, (58,43,67,48), (73,43,79,48)), (71, (49,34,56,38), (61,34,66,38))),
    "rogue": ((91, (56,42,64,46), (71,43,76,47)), (71, (48,35,54,39), (60,37,64,40))),
    "physician": ((86, (66,37,74,43), (80,37,85,42)), (71, (55,32,61,36), (67,32,72,36))),
    "bard": ((102, (63,48,69,52), (77,49,81,52)), (82, (52,40,57,43), (62,41,66,43))),
    "alchemist": ((93, (60,44,67,49), (73,44,78,49)), (77, (48,37,55,41), (59,37,64,40))),
    "cartographer": ((88, (61,39,68,44), (73,40,78,44)), (71, (52,32,57,36), (61,33,65,36))),
}


def nearest(base, rgb):
    palette = [c for _, c in base.getcolors(32) if c[3]]
    return min(palette, key=lambda c: sum((a-b)**2 for a,b in zip(c, rgb)))


def blink(base, eyes):
    frame = base.copy()
    draw = ImageDraw.Draw(frame)
    for x1,y1,x2,y2 in eyes:
        candidates = [base.getpixel((x,y2)) for x in range(x1,x2)]
        skin = next((c for c in candidates if c[3] and c[0]>165 and c[0]-c[2]>24),
                    nearest(base, (236,164,112)))
        ink = nearest(base, (55, 29, 24))
        mid = (y1+y2)//2
        for y in range(y1,y2):
            for x in range(x1,x2):
                r,g,b,a = base.getpixel((x,y))
                # Preserve brows, outer contour, and glasses frames.
                if a and (min(r,g,b)>185 or max(r,g,b)<145):
                    draw.point((x,y),fill=skin)
        end=min(y2-1,mid+1)
        draw.line([(x1,mid),(x1+1,end),(x2-2,end)],fill=ink)
    return frame


def move_patch(frame, base, polygon, dx, dy):
    mask = Image.new("L",base.size)
    ImageDraw.Draw(mask).polygon(polygon,fill=255)
    if dx == dy == 0:
        return
    # Only lift pixels owned by the patch. A transparent sample does not erase other art.
    selection = [(x,y,base.getpixel((x,y))) for y in range(base.height)
                 for x in range(base.width) if mask.getpixel((x,y)) and base.getpixel((x,y))[3]]
    for x,y,_ in selection:
        frame.putpixel((x,y),CLEAR)
    for x,y,c in selection:
        frame.putpixel((x+dx,y+dy),c)


def gleam(frame, base, box, level, upward=True):
    x1,y1,x2,y2 = box
    target = (y2-3 if upward else y1+2) + (1 if not upward else -1) * level * (y2-y1-5)//3
    glint = nearest(base,(241,228,215))
    for y in range(y1,y2):
        for x in range(x1,x2):
            r,g,b,a = base.getpixel((x,y))
            if a and min(r,g,b)>75 and max(r,g,b)-min(r,g,b)<62 and abs(y-target)<=1:
                frame.putpixel((x,y),glint)


def sparks(frame, base, points, color, size=1, hollow=False):
    draw = ImageDraw.Draw(frame)
    for x,y in points:
        for by in range(y,y+size):
            for bx in range(x,x+size):
                if not base.getpixel((bx,by))[3] and (not hollow or bx in (x,x+size-1) or by in (y,y+size-1)):
                    draw.point((bx,by),fill=color)


def empty_points(frame, base, points, color):
    for point in points:
        if not base.getpixel(point)[3]:
            frame.putpixel(point,color)


def special(name, base, phone, step):
    frame = base.copy()
    draw = ImageDraw.Draw(frame)
    warm = nearest(base,(250,232,209))
    if name == "warrior":
        box = (79,90,95,106) if phone else (96,112,116,133)
        light = nearest(base,(226,224,230))
        core = nearest(base,(255,249,239))
        center = ([194,187,179,172] if phone else [242,231,221,212])[step]
        for y in range(box[1],box[3]):
            for x in range(box[0],box[2]):
                r,g,b,a = base.getpixel((x,y))
                distance = abs(x+y-center)
                if a and min(r,g,b)>75 and max(r,g,b)-min(r,g,b)<62 and distance<=2:
                    frame.putpixel((x,y),core if distance<=1 else light)
        regions = [box]
    elif name == "mage":
        box = (76,41,89,52) if phone else (94,52,108,65)
        x,y = (82,46) if phone else (101,58)
        white = (255,255,255,255)
        blue = nearest(base,(185,221,253))
        for py in range(box[1],box[3]):
            for px in range(box[0],box[2]):
                r,g,b,a = base.getpixel((px,py))
                if a and b>r+25 and b>g+12 and (step==1 or step in (0,2) and abs(px-x)+abs(py-y)<=3):
                    frame.putpixel((px,py),blue)
        if step==1:
            frame.putpixel((x-1,y-1),white)
        coords = ([[(92,46)],[(93,41),(93,51)],[(93,45)],[]] if phone else
                  [[(110,58)],[(112,53),(110,46),(112,62)],[(112,56)],[]])
        points = [(px+dx,py+dy) for px,py in coords[step]
                  for dx,dy in ((0,0),(-1,0),(1,0),(0,-1),(0,1))]
        empty_points(frame,base,points,blue)
        for point in coords[step]:
            empty_points(frame,base,[point],white)
        regions = [box,(90,39,96,54) if phone else (108,44,115,65)]
    elif name == "ranger":
        poly = ([(13,88),(26,88),(28,105),(28,110),(16,109),(9,101),(8,95)] if phone else
                [(14,108),(29,108),(35,114),(35,140),(20,140),(13,130),(8,124)])
        delta = [(-1,-1),(-2,-2),(-1,-1),(0,0)][step]
        move_patch(frame,base,poly,*delta)
        regions = [(6,86,30,111) if phone else (6,106,37,141)]
    elif name == "rogue":
        poly = ([(64,49),(69,47),(71,48),(72,52),(65,53)] if phone else
                [(73,61),(78,57),(82,57),(84,61),(75,64)])
        # Move just the red thread at the tip, maintaining the collar connection.
        delta = [1,2,1,0][step]
        if delta:
            mask = Image.new("L",base.size)
            ImageDraw.Draw(mask).polygon(poly,fill=255)
            x1,y1,x2,y2 = mask.getbbox()
            for y in range(y1,y2):
                for x in range(x1,x2):
                    r,g,b,a = base.getpixel((x,y))
                    if mask.getpixel((x,y)) and a and r>g*1.6 and r>90:
                        draw.point((x,y-delta),fill=(r,g,b,a))
        box = (10,92,25,106) if phone else (9,111,24,130)
        if step in (1,2):
            gleam(frame,base,box,step)
        regions = [box,(63,46,74,54) if phone else (72,55,86,65)]
    elif name == "physician":
        cx,cy = (17,25) if phone else (18,30)
        radius = ([11,13,12,0] if phone else [12,15,14,0])[step]
        if radius:
            box = (cx-radius,cy-radius,cx+radius,cy+radius)
            if step==1:
                draw.ellipse(box,outline=warm,width=1 if phone else 2)
            elif step==0:
                draw.arc(box,100,252,fill=warm,width=1)
            else:
                points = [(cx+round(radius*dx),cy+round(radius*dy))
                          for dx,dy in ((-1,0),(-.7,-.7),(0,-1),(.7,-.7),
                                        (1,0),(.7,.7),(0,1),(-.7,.7))]
                empty_points(frame,base,points,warm)
        regions = [(4,12,31,39) if phone else (3,15,34,46)]
    elif name == "bard":
        hand = ([(35,73),(46,72),(50,75),(48,79),(37,80)] if phone else
                [(42,91),(54,91),(60,94),(59,99),(49,101),(43,98)])
        amount = [1,2,1,0][step]
        # Shift hand colors over the instrument without punching transparent holes in it.
        mask = Image.new("L",base.size)
        ImageDraw.Draw(mask).polygon(hand,fill=255)
        if amount:
            for y in range(base.height-2):
                for x in range(base.width):
                    if mask.getpixel((x,y)) and base.getpixel((x,y))[3]:
                        frame.putpixel((x,y+amount),base.getpixel((x,y)))
            x,y = (51,76) if phone else (61,95)
            draw.line([(x,y+1),(x+3,y-1),(x+5,y-4)],fill=warm)
        coords = ([[],[(94,62),(94,72),(76,87)],[(94,66)],[]] if phone else
                  [[],[(116,71),(117,84),(110,96),(102,105)],[(118,77),(114,93)],[]])
        sparks(frame,base,coords[step],warm,2 if phone else 1)
        regions = [(34,70,59,83),(75,61,98,90)] if phone else [(41,89,69,104),(101,69,120,107)]
    elif name == "alchemist":
        coords = ([[(76,36)],[(77,33),(82,38)],[(78,29),(83,34)],[(78,26),(80,26)]] if phone else
                  [[(89,43)],[(90,40),(96,45),(93,35)],[(91,35),(97,40),(94,30)],
                   [(94,27),(97,28)]])
        pale = nearest(base,(234,242,217))
        for i,(x,y) in enumerate(coords[step]):
            diameter = 3 if phone or i%2 else 4
            if step==3:
                empty_points(frame,base,[(x,y)],pale)
            else:
                edge = [(x+dx,y+dy) for dx in range(diameter) for dy in range(diameter)
                        if (dx in (0,diameter-1)) != (dy in (0,diameter-1))]
                empty_points(frame,base,edge,pale)
        regions = [(75,25,87,42) if phone else (88,26,102,49)]
    else:
        x,y = (79,34) if phone else (98,42)
        offset = [-1,1,-1,0][step]
        if offset:
            face = nearest(base,(245,222,173))
            ink = nearest(base,(84,57,28))
            draw.rectangle((x-1,y-2,x+1,y+2),fill=face)
            draw.line((x-offset,y+2,x+offset,y-2),fill=ink)
        regions = [(x-2,y-3,x+3,y+3)]
    return frame, regions


def gif_frame(frame, palette, scale):
    indexed = Image.new("P",frame.size)
    indexed.putpalette([channel for color in palette for channel in color[:3]])
    indices = {color:i for i,color in enumerate(palette)}
    indexed.putdata([indices.get(c,0) for c in frame.get_flattened_data()])
    return indexed.resize((frame.width*scale,frame.height*scale),Image.Resampling.NEAREST)


def save_gif(path, frames, order, times, scale):
    colors = sorted({c for frame in frames for c in frame.get_flattened_data() if c[3]})
    indexed = [gif_frame(frame, [CLEAR]+colors,scale) for frame in frames]
    sequence = [indexed[i] for i in order]
    sequence[0].save(path,save_all=True,append_images=sequence[1:],
                     duration=[times[i] for i in order],loop=0,disposal=2,transparency=0,optimize=False)


def preview():
    layout = json.loads((ASSETS/"scenes/home/layout.json").read_text(encoding="utf-8"))
    web = "../../../../../../web/public/pixel-ui/v1"
    for variant, (w,h,ax,ay) in SIZES.items():
        view = layout[variant]
        sw,sh = view["width"],view["height"]
        layers = next(value for value in view.values() if isinstance(value,list)
                      and any(isinstance(x,dict) and x.get("id")=="fire" for x in value))
        def layer(src,x,y,width,height,depth):
            return (f'<img alt="" src="{src}" style="left:{x/sw*100}%;top:{y/sh*100}%;'
                    f'width:{width/sw*100}%;height:{height/sh*100}%;z-index:{depth}">')
        scenery = layer(web+"/"+view["architecture"]["asset_id"],0,0,sw,sh,0)
        for index,name in enumerate(("groundLight","fire","mimiku"),1):
            item = next(a for a in layers if a["id"]==name)
            src = web+"/"+item["asset_id"]
            if name != "groundLight":
                path = ASSETS/"motion"/f'{"campfire" if name=="fire" else "mimiku-idle"}-{variant}.png'
                sheet = Image.open(path).convert("RGBA")
                fw,fh=item["width"],item["height"]
                assert sheet.width%fw==0 and sheet.height==fh, path
                count = sheet.width//fw
                src = web+"/motion/"+path.name
                w_pct,h_pct = fw/sw*100,fh/sh*100
                scenery += (f'<span class="motion" aria-hidden="true" style="left:{item["x"]/sw*100}%;'
                            f'top:{item["y"]/sh*100}%;width:{w_pct}%;height:{h_pct}%;'
                            f'z-index:{index if name=="fire" else 5};background-image:url({src});'
                            f'background-size:{count*100}% 100%;--end:{count/(count-1)*100}%;'
                            f'animation:cycle {count*(200 if name=="fire" else 320)}ms steps({count}) infinite"></span>')
                continue
            scenery += layer(src,item["x"],item["y"],item["width"],item["height"],index if name!="mimiku" else 5)
        cards=[]
        for name in CLASSES:
            gx,gy=view["avatarSlots"][name]["ground"]
            avatar=layer(f"avatar-{name}-{variant}.gif",gx-ax,gy-ay,w,h,4)
            cards.append(f'<figure><div class="scene" style="aspect-ratio:{sw}/{sh}">{scenery+avatar}</div><figcaption>{name}</figcaption></figure>')
        file="preview.html" if variant=="desktop" else "preview-phone.html"
        (OUT/file).write_text(f'''<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MIMIC G2 · {variant}</title><style>
body{{margin:24px;background:#191614;color:#ffebd6;font:16px system-ui}}a{{color:#ffd3a1}}
main{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr));gap:16px}}
figure{{margin:0;background:#2a211c}}.scene{{position:relative;overflow:hidden}}
img,.motion{{position:absolute;image-rendering:pixelated}}.motion{{background-repeat:no-repeat}}
@keyframes cycle{{to{{background-position-x:var(--end)}}}}figcaption{{padding:8px 12px}}</style>
<h1>MIMIC G2 · {variant}</h1><p>特色動作修正版 · <a href="preview.html">Desktop</a> ·
<a href="preview-phone.html">Phone</a> · 重新整理可同步重播</p><main>{''.join(cards)}</main></html>''',encoding="utf-8")


def main(revised_only=False):
    path = OUT/"frames.json"
    manifest=json.loads(path.read_text(encoding="utf-8")) if revised_only else {}
    # 18 breathing pairs, one blink and one four-frame feature per loop.
    order=[0,1]*9+[2]+[0,1]*9+[3,4,5,6]
    for name in CLASSES:
        if revised_only and name not in REVISED:
            continue
        for platform,(w,h,_,_) in SIZES.items():
            key=f"avatar-{name}-{platform}"
            sheet_path=OUT/f"{key}-sheet.png"
            base=Image.open(OUT.parent/"g1"/f"{key}.png").convert("RGBA")
            assert base.size==(w,h)
            phone=platform=="phone"
            belt,*eyes=POSE[name][phone]
            inhale=base.copy()
            inhale.paste(base.crop((0,1,w,belt)),(0,0))
            frames=[base,inhale,blink(base,eyes)]
            regions=[[],[(0,0,w,belt-1)],eyes]
            if revised_only:
                with Image.open(sheet_path) as previous:
                    frames=[previous.crop((i*w,0,(i+1)*w,h)) for i in range(3)]
                regions=[cell["regions"] for cell in manifest[sheet_path.name]["frames"][:3]]
            for step in range(4):
                frame, boxes=special(name,base,phone,step)
                frames.append(frame)
                regions.append(boxes)
            sheet=Image.new("RGBA",(w*len(frames),h))
            for index,frame in enumerate(frames):
                sheet.paste(frame,(index*w,0))
            sheet.save(sheet_path)
            save_gif(OUT/f"{key}.gif",frames,order,TIMES,3)
            manifest[f"{key}-sheet.png"]={"cell":[w,h],"frameCount":len(frames),"featureStart":3,
                "frames":[{"ms":ms,"regions":boxes} for ms,boxes in zip(TIMES,regions)],
                "previewOrder":order}
    path.write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    preview()


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revised-only",action="store_true",help="Update only the four revised features.")
    main(parser.parse_args().revised_only)
