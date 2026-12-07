"""Reconstruct a rounded visual hull and prepare projected reference textures."""
import json
from pathlib import Path

import cv2 as cv
import numpy as np
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT.parent / "react-app" / "assets"
BUILD = ROOT / "reconstruction-cache"
BUILD.mkdir(exist_ok=True)
reference = cv.imread(str(ASSETS / "kitten-turnaround.png"))
atlas = cv.imread(str(ASSETS / "knight-turn-atlas.png"), cv.IMREAD_UNCHANGED)
masks = json.loads((ROOT / "turn-masks.json").read_text())
SCALE = 228
GROUND = 924


def pad_texture(image, mask):
    mask = cv.erode(mask, cv.getStructuringElement(cv.MORPH_ELLIPSE, (9, 9)))
    invalid = (mask == 0).astype(np.uint8)
    _, labels = cv.distanceTransformWithLabels(invalid, cv.DIST_L2, 5, labelType=cv.DIST_LABEL_PIXEL)
    colors = np.zeros((int(labels.max()) + 1, 3), dtype=np.uint8)
    colors[labels[mask != 0]] = image[mask != 0]
    return colors[labels]


def extract(index, offset, origin, upper_cut, sword):
    mask = np.zeros(reference.shape[:2], np.uint8)
    points = np.rint(np.array(masks[index]) * [455, 936] + [offset, 14]).astype(np.int32)
    cv.fillPoly(mask, [points], 255)
    mask[:upper_cut] = 0
    x0, x1, y1 = sword
    mask[:y1, x0:x1] = 0
    # Fill internally occluded anatomy without connecting the detached blade.
    for y in range(upper_cut, 450):
        xs = np.flatnonzero(mask[y])
        if len(xs) and xs[0] < x0 and xs[-1] >= x1:
            mask[y, x0:x1] = 255
    image = reference.copy()
    obstructed = np.zeros(mask.shape, np.uint8)
    obstructed[upper_cut:y1, x0:x1] = mask[upper_cut:y1, x0:x1]
    if index == 0:
        cols = np.arange(x0, x1)
        image[upper_cut:y1, cols] = image[upper_cut:y1, 2 * origin - cols]
        obstructed[upper_cut:449] = 0
    if np.any(obstructed):
        image = cv.inpaint(image, obstructed, 5, cv.INPAINT_TELEA)
    left = origin - 256
    hull = cv.copyMakeBorder(mask[:, left:left + 512], 0, 0, 0, max(0, left + 512 - mask.shape[1]), cv.BORDER_CONSTANT)
    texture = cv.copyMakeBorder(image[:, left:left + 512], 0, 0, 0, max(0, left + 512 - image.shape[1]), cv.BORDER_REPLICATE)
    return hull, pad_texture(texture, hull)


front, front_texture = extract(0, 60, 271, 216, (210, 252, 454))
side, side_texture = extract(1, 580, 776, 219, (639, 675, 451))
back, back_texture = extract(2, 1085, 1289, 229, (1265, 1302, 242))

# A genuine opposite profile fills texture data hidden in the original views.
right_cell = atlas[512:1024, 623:873]
right_color = cv.resize(right_cell[:, :, :3], None, fx=1.80, fy=1.80, interpolation=cv.INTER_CUBIC)
right_mask = cv.resize(right_cell[:, :, 3], (right_color.shape[1], right_color.shape[0])) > 85
right_mask[:168] = False
right_view = np.zeros_like(front_texture)
right_valid = np.zeros_like(front)
right_view[17:17+right_color.shape[0], 34:34+right_color.shape[1]] = right_color
right_valid[17:17+right_color.shape[0], 34:34+right_color.shape[1]] = 255 * right_mask
right_texture = pad_texture(right_view, right_valid)

for name, image in [('front', front_texture), ('side', side_texture), ('back', back_texture), ('right', right_texture)]:
    cv.imwrite(str(BUILD / (name + '.png')), image)
cv.imwrite(str(BUILD / 'sword.png'), reference[:, 15:527])

# Preserve pointed ears and feet while using a signed silhouette intersection.
spacing = .027
x = np.arange(-1.15, 1.16, spacing, dtype=np.float32)
y = np.arange(-1.03, 1.04, spacing, dtype=np.float32)
z = np.arange(-.17, 3.37, spacing, dtype=np.float32)
xx, yy, zz = np.meshgrid(x, y, z, indexing='ij')
field = np.full(xx.shape, 5, np.float32)


def restrict(mask, angle, slack=0):
    r = np.deg2rad(angle)
    u = np.rint(256 + SCALE * (xx * np.cos(r) + yy * np.sin(r))).astype(np.int32)
    v = np.rint(GROUND - SCALE * zz).astype(np.int32)
    inside = cv.distanceTransform(mask, cv.DIST_L2, 5)
    outside = cv.distanceTransform(255 - mask, cv.DIST_L2, 5)
    signed = (inside - outside + slack) / SCALE
    value = signed[np.clip(v, 0, 1023), np.clip(u, 0, 511)]
    value[(u < 0) | (u > 511) | (v < 0) | (v > 1023)] = -1
    np.minimum(field, value, out=field)


restrict(front, 0, 4)
restrict(side, 57, 3)
restrict(side[:, ::-1].copy(), -57, 10)
# Back artwork differs slightly in width. A soft constraint keeps its cape broad.
restrict(back, 180, 22)
# In the front image the cloak is occluded by the legs. Close that part of the
# volume with the back reference, keeping the extra fabric behind the boots.
cape_mask = back.copy()
cape_mask[:625] = 0
cape_mask[872:] = 0
u = np.clip(np.rint(256 - SCALE * xx).astype(np.int32), 0, 511)
v = np.clip(np.rint(GROUND - SCALE * zz).astype(np.int32), 0, 1023)
cape_image_field = (cv.distanceTransform(cape_mask, cv.DIST_L2, 5) -
                    cv.distanceTransform(255 - cape_mask, cv.DIST_L2, 5))[v, u] / SCALE
cape_depth = .73 + .19 * (1.1 - zz) - .14 * xx**2
cape_field = np.minimum(cape_image_field, .14 - np.abs(yy - cape_depth))
np.maximum(field, cape_field, out=field)
field = gaussian_filter(field, 1.05)
points, faces, _, _ = marching_cubes(field, level=0, spacing=(spacing,) * 3, allow_degenerate=False)
points += [x[0], y[0], z[0]]
np.savez_compressed(BUILD / 'hull.npz', points=points, faces=faces)
print(f'{len(points)} hull vertices and {len(faces)} triangles')
