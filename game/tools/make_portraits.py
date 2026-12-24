"""Cut Danzig and Pumpkin out of their reference photos into transparent portraits.

Run from the project root:  python game/tools/make_portraits.py
Each photo has a hand-drawn outline; GrabCut then finds the real fur edge within a band around it.
"""
import cv2
import numpy as np
# Needs the original photos in refs/, which are not in the public repository.
from PIL import Image, ImageEnhance

OUT = "game/assets"

DANZIG = [(127, 80), (158, 43), (205, 75), (250, 145), (290, 205), (370, 222), (450, 228), (520, 183), (590, 128),
          (636, 106), (664, 140), (662, 230), (642, 310), (614, 390), (622, 500), (642, 580), (684, 660), (696, 740),
          (722, 800), (742, 870), (760, 960), (775, 1100), (775, 1180), (75, 1180), (68, 1080), (52, 1000), (57, 880),
          (62, 760), (88, 640), (108, 540), (98, 420), (118, 330), (138, 270), (128, 160)]
PUMPKIN = [(22, 238), (35, 190), (48, 130), (60, 75), (100, 45), (165, 35), (230, 50), (320, 56), (405, 72), (430, 55),
           (490, 62), (545, 90), (585, 140), (605, 220), (628, 316), (600, 300), (560, 262), (535, 215), (517, 220),
           (530, 320), (562, 360), (568, 400), (610, 455), (678, 490), (678, 920), (245, 920), (285, 830), (305, 790),
           (295, 760), (272, 690), (275, 645), (300, 630), (262, 588), (250, 545), (170, 532), (100, 512), (62, 487),
           (25, 485), (30, 440), (60, 350), (70, 290), (72, 200), (50, 205)]


def cut(src, outline, band, fade_from, fade_len):
    im = cv2.imread(src)
    h, w = im.shape[:2]
    poly = np.zeros((h, w), np.uint8)
    cv2.fillPoly(poly, [np.array(outline, np.int32)], 255)
    # distances measured with the photo edge ignored, so fur running off the frame stays solid
    pad = cv2.copyMakeBorder(poly, 60, 60, 60, 60, cv2.BORDER_REPLICATE)
    inside = cv2.distanceTransform(pad, cv2.DIST_L2, 5)[60:-60, 60:-60]
    outside = cv2.distanceTransform(255 - pad, cv2.DIST_L2, 5)[60:-60, 60:-60]
    mask = np.where(poly > 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    mask[inside > band] = cv2.GC_FGD
    mask[outside > band * 0.7] = cv2.GC_BGD
    cv2.grabCut(im, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    fg = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(fg)
    fg = (lab == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8) * 255
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    fg = cv2.GaussianBlur(cv2.erode(fg, np.ones((3, 3), np.uint8)), (0, 0), 1.6).astype(np.float32)
    # straight cut across the chest: the screens tuck it behind a name plate
    fg *= np.clip(1 - (np.arange(h, dtype=np.float32) - fade_from) / fade_len, 0, 1)[:, None]
    return Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)), Image.fromarray(fg.astype(np.uint8))


def danzig():
    im, mask = cut("refs/danzig_photo.jpg", DANZIG, 14, 900, 12)
    # lift the shadows so the black face still reads on a dark card
    # and take out the yellow of the bathroom light
    im = Image.merge("RGB", [b.point(lambda v, g=g: min(255, int(255 * ((v / 255.0) ** 0.74) * g)))
                             for b, g in zip(im.split(), (0.92, 0.98, 1.24))])
    im = ImageEnhance.Contrast(im).enhance(1.12)
    # black fur, not brown: drain the colour out of everything dark and leave the gold eyes alone
    px = np.asarray(im).astype(np.float32)
    lum = px @ np.array([0.3, 0.59, 0.11], np.float32)
    keep = np.clip((lum - 95) / 45, 0.12, 1.0)[..., None]
    im = Image.fromarray(np.clip(lum[..., None] * (1 - keep) * np.array([0.94, 0.95, 1.04]) + px * keep, 0, 255).astype(np.uint8))
    finish(im, mask, "danzig.png")


def pumpkin():
    im, mask = cut("refs/pumpkin_photo.jpg", PUMPKIN, 14, 800, 12)
    im = im.point(lambda v: int(255 * ((v / 255.0) ** 0.86)))
    im = ImageEnhance.Contrast(im).enhance(1.05)
    finish(im, mask, "pumpkin.png")


def finish(im, mask, name):
    img = ImageEnhance.Sharpness(im).enhance(1.3).convert("RGBA")
    img.putalpha(mask)
    img = img.crop(mask.point(lambda v: 255 if v > 12 else 0).getbbox())
    side = max(img.size)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(img, ((side - img.size[0]) // 2, side - img.size[1]))
    canvas = canvas.resize((480, 480), Image.LANCZOS)
    canvas.save(f"{OUT}/{name}", optimize=True)
    # preview on a mid colour so edges can be checked by eye
    prev = Image.new("RGBA", canvas.size, (38, 110, 130, 255))
    prev.alpha_composite(canvas)
    prev.convert("RGB").save(f"refs/preview_{name.replace('.png', '.jpg')}", quality=92)


if __name__ == "__main__":
    danzig()
    pumpkin()
    print("ok")
