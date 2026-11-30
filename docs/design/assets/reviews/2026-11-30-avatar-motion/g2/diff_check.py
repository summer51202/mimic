"""Validate the G2 PNG/GIF export and write diff-report.md. Requires Pillow."""
import json
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent


def require(condition, message):
    if not condition:
        raise ValueError(message)


def bbox(points):
    if not points:
        return "—"
    xs, ys = zip(*points)
    return f"({min(xs)}, {min(ys)}, {max(xs)+1}, {max(ys)+1})"


def equal_rgba(a, b):
    return a.size == b.size and ImageChops.difference(a,b).getbbox(alpha_only=False) is None


def check_gif(path, frames, order, times):
    # Pillow may coalesce identical consecutive frames. Compare time spans.
    with Image.open(path) as gif:
        require(gif.info["loop"] == 0, f"{path.name}: loop")
        expected = [f.resize((f.width*3,f.height*3),Image.Resampling.NEAREST) for f in frames]
        next_index = 0
        used = 0
        for i in range(gif.n_frames):
            gif.seek(i)
            remaining = gif.info["duration"]
            actual = gif.convert("RGBA")
            while remaining:
                require(next_index<len(order),f"{path.name}: extra playback time")
                j=order[next_index]
                require(equal_rgba(actual,expected[j]),f"{path.name}: displayed frame {i}, expected cell {j}")
                elapsed=min(remaining,times[j]-used)
                remaining-=elapsed
                used+=elapsed
                if used==times[j]:
                    next_index+=1
                    used=0
        require(next_index==len(order) and used==0,f"{path.name}: truncated playback")


def check_sheet(path, meta):
    key=path.name.removesuffix("-sheet.png")
    platform=key.rsplit("-",1)[1]
    expected=(128,160) if platform=="desktop" else (104,128)
    w,h=meta["cell"]
    count=meta["frameCount"]
    cells=meta["frames"]
    require((w,h)==expected and count in (6,7) and count==len(cells) and meta["featureStart"]==3,"manifest")
    times=[f["ms"] for f in cells]
    require(times[:3]==[320,320,140] and all(120<=t<=160 for t in times[3:]),"timing")
    original=Image.open(ROOT.parent/"g1"/f"{key}.png").convert("RGBA")
    with Image.open(path) as source:
        require(source.mode=="RGBA" and source.size==(w*count,h),"sheet dimensions/mode")
        frames=[source.crop((i*w,0,(i+1)*w,h)) for i in range(count)]
    require(equal_rgba(frames[0],original),"cell 0 differs from approved G1")
    base=frames[0].get_flattened_data()
    colors=set()
    rows=[]
    activities=[]
    baseline=original.getbbox()[3]
    for i,(frame,cell) in enumerate(zip(frames,cells)):
        pixels=frame.get_flattened_data()
        colors.update(pixels)
        require(all(p[3] in (0,255) for p in pixels),f"cell {i}: partial alpha")
        x1,y1,x2,y2=frame.getbbox()
        require(0<x1<x2<w and 0<y1<y2<h,f"cell {i}: touches edge")
        require(y2==baseline,f"cell {i}: changed floor contact")
        regions=cell["regions"]
        require(all(0<=a<c<=w and 0<=b<d<=h for a,b,c,d in regions),f"cell {i}: invalid rectangle")
        points=[(j%w,j//w) for j,(actual,ref) in enumerate(zip(pixels,base)) if actual!=ref]
        outside=[(x,y) for x,y in points if not any(a<=x<c and b<=y<d for a,b,c,d in regions)]
        require(not outside,f"cell {i}: {len(outside)} changed pixels outside regions, {bbox(outside)}")
        if i in (1,2):
            require(bool(points),f"cell {i}: missing action")
        if i>=3:
            activities.append(bool(points))
        rows.append(f"| {i} | {cell['ms']} | {len(points)} | {bbox(points)} | 0 |")
    require(len(colors)<=32,f"{len(colors)} colors across the sheet")
    require(sum(activities)>=2,"feature has fewer than two visible poses")
    order=meta["previewOrder"]
    total=sum(times[i] for i in order)
    require(11500<=total<=12500 and order.count(2)==1 and
            [i for i in order if i>=3]==list(range(3,count)),"GIF rhythm")
    check_gif(ROOT/f"{key}.gif",frames,order,times)
    return [f"### {key}","",f"{len(colors)} 色（含透明），GIF {total/1000:.2f} 秒。","",
            "| 格 | 毫秒 | 改動像素 | 外框 | 區域外像素 |","|---:|---:|---:|---|---:|",*rows,""]


def main():
    manifest=json.loads((ROOT/"frames.json").read_text(encoding="utf-8"))
    require(len(manifest)==16,"expected 16 sheets")
    report=["# G2 逐像素差分","",
            "座標採左、上、右、下，右與下端不含。以 G1 為準，比對 RGBA 的所有通道。",""]
    errors=[]
    for name,meta in manifest.items():
        try:
            report.extend(check_sheet(ROOT/name,meta))
        except (ValueError,OSError) as e:
            errors.append(f"{name} · {e}")
    report[2:2]=[f"{16-len(errors)}／16 通過。","",*errors,""]
    (ROOT/"diff-report.md").write_text("\n".join(report),encoding="utf-8")
    if errors:
        raise SystemExit("\n".join(errors))
    print("PASS: 16 sheets, 112 cells, 16 decoded GIF loops.")


if __name__=="__main__":
    main()
