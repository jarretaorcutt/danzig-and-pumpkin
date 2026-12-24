"""Cut the family pets out of their reference photos into transparent portraits.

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

# outlines for the four newer pets, in the pixels of the original photo; `scale` enlarges small photos first
KITTY = [(748, 662), (770, 647), (800, 660), (850, 702), (940, 692), (985, 660), (1045, 630), (1051, 720), (1062, 790),
         (1070, 850), (1052, 920), (1052, 960), (1080, 1010), (1090, 1060), (1088, 1110), (650, 1110), (642, 1010),
         (665, 940), (705, 900), (742, 880), (745, 800), (755, 740)]
ATREYU = [(141, 112), (152, 108), (180, 135), (200, 165), (215, 168), (243, 166), (262, 138), (290, 108), (302, 110),
          (298, 160), (288, 190), (282, 215), (290, 240), (297, 275), (302, 310), (310, 345), (310, 358), (262, 358),
          (240, 350), (205, 356), (160, 348), (135, 327), (124, 305), (133, 283), (160, 264), (174, 252), (167, 225),
          (163, 195), (150, 165)]
SHILOH = [(150, 115), (190, 104), (235, 108), (275, 130), (300, 165), (325, 205), (332, 235), (318, 270), (298, 292),
          (303, 320), (314, 370), (312, 420), (320, 460), (325, 480), (100, 480), (90, 440), (78, 390), (78, 340),
          (95, 300), (88, 283), (62, 260), (59, 235), (72, 195), (85, 150), (110, 130)]
KYLA = [(690, 700), (740, 688), (830, 687), (870, 705), (905, 740), (914, 790), (906, 837), (884, 832), (868, 822),
        (868, 840), (900, 872), (950, 940), (1010, 1000), (1060, 1060), (1100, 1105), (1115, 1150), (722, 1150),
        (712, 1080), (706, 1000), (700, 960), (700, 880), (675, 840), (665, 780), (650, 832), (635, 847), (625, 780), (640, 735)]


def cut(src, outline, band, fade_from, fade_len, scale=1):
    im = cv2.imread(src)
    if scale != 1:
        im = cv2.resize(im, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        outline = [(x * scale, y * scale) for x, y in outline]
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


def kitty():
    im, mask = cut("refs/kitty_photo.jpg", KITTY, 12, 1070, 12)
    im = im.point(lambda v: int(255 * ((v / 255.0) ** 0.66)))
    im = ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.15)).enhance(1.2)
    finish(im, mask, "kitty.png")


def atreyu():
    im, mask = cut("refs/atreyu_photo.jpg", ATREYU, 12, 1044, 12, scale=3)
    # the camera flash turned her eyes green: put the brown back
    hsv = cv2.cvtColor(np.asarray(im), cv2.COLOR_RGB2HSV)
    h, w = hsv.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    near = np.zeros((h, w), bool)
    for ex, ey in ((181, 217), (257, 219)):
        near |= (xx - ex * 3) ** 2 + (yy - ey * 3) ** 2 < 33 ** 2
    green = (near & (hsv[..., 0] > 38) & (hsv[..., 0] < 110) & (hsv[..., 1] > 45)).astype(np.float32)
    green = cv2.GaussianBlur(cv2.dilate(green, np.ones((5, 5), np.uint8)), (0, 0), 1.5)[..., None]
    px = np.asarray(im).astype(np.float32)
    lum = px.mean(axis=2, keepdims=True)
    px = px * (1 - green) + lum * np.array([0.46, 0.27, 0.16]) * green
    im = Image.fromarray(np.clip(px, 0, 255).astype(np.uint8)).point(lambda v: int(255 * ((v / 255.0) ** 0.85)))
    finish(im, mask, "atreyu.png")


def shiloh():
    im, mask = cut("refs/shiloh_photo.jpg", SHILOH, 14, 1380, 12, scale=3)
    # snow white: ease off the yellow of the room
    im = Image.merge("RGB", [b.point(lambda v, g=g: min(255, int(255 * ((v / 255.0) ** 0.9) * g))) for b, g in zip(im.split(), (1.0, 1.02, 1.12))])
    finish(im, mask, "shiloh.png")


def kyla():
    im, mask = cut("refs/kyla_photo.jpg", KYLA, 12, 1110, 12)
    im = im.point(lambda v: int(255 * ((v / 255.0) ** 0.74)))
    finish(ImageEnhance.Contrast(im).enhance(1.08), mask, "kyla.png")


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
    import sys
    makers = {f.__name__: f for f in (danzig, pumpkin, kitty, atreyu, shiloh, kyla)}
    for name in sys.argv[1:] or makers:
        makers[name]()
    print("ok")
