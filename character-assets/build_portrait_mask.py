"""Generate a soft display mask for the original front portrait without repainting it."""
import json
from pathlib import Path

import cv2 as cv
import numpy as np

root = Path(__file__).resolve().parent
assets = root.parent / 'react-app' / 'assets'
source = cv.imread(str(assets / 'kitten-turnaround.png'))
if source is None:
    raise FileNotFoundError('kitten-turnaround.png')
source = source[14:950, 60:515]
height, width = source.shape[:2]
points = np.rint(np.array(json.loads((root / 'turn-masks.json').read_text())[0]) * [width, height]).astype(np.int32)
prior = np.zeros((height, width), np.uint8)
cv.fillPoly(prior, [points], 255)

def kernel(radius):
    return cv.getStructuringElement(cv.MORPH_ELLIPSE, (radius * 2 + 1,) * 2)

# Keep the old outline only as a seed. The boundary follows the actual photo.
inside = cv.distanceTransform(prior, cv.DIST_L2, 5)
outside = cv.distanceTransform(255 - prior, cv.DIST_L2, 5)
fur = np.arange(height)[:, None]
fur = (fur >= 195) & (fur <= 435)
band = np.where(fur, 24, 13)
foreground_depth = np.where(fur, 17, 10)
trimap = np.full_like(prior, cv.GC_BGD)
trimap[outside <= band] = cv.GC_PR_BGD
trimap[inside > 0] = cv.GC_PR_FGD
trimap[inside >= foreground_depth] = cv.GC_FGD
# Thin hilt and blade must remain represented in the foreground sample.
trimap[:198][inside[:198] > 1.9] = cv.GC_FGD
cv.grabCut(source, trimap, None, np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64), 5, cv.GC_INIT_WITH_MASK)
hard = np.uint8((trimap == cv.GC_FGD) | (trimap == cv.GC_PR_FGD))
components, labels, stats, _ = cv.connectedComponentsWithStats(hard)
largest = 1 + np.argmax(stats[1:, cv.CC_STAT_AREA])
hard = np.uint8(labels == largest)
if stats[largest, cv.CC_STAT_AREA] < 60000:
    raise ValueError('The foreground mask unexpectedly lost most of the kitten.')

def nearest_pixels(seed):
    _, labels = cv.distanceTransformWithLabels(1 - seed, cv.DIST_L2, 5, labelType=cv.DIST_LABEL_PIXEL)
    table = np.zeros((int(labels.max()) + 1, 3), np.float32)
    table[labels[seed > 0]] = source[seed > 0]
    return table[labels]

solid = cv.erode(hard, kernel(2))
blank = 1 - cv.dilate(hard, kernel(4))
background = nearest_pixels(blank)
foreground = nearest_pixels(solid)
diff = foreground - background
color = source.astype(np.float32) - background
estimate = np.sum(color * diff, axis=2) / np.maximum(12, np.sum(diff * diff, axis=2))
estimate = np.clip(estimate, 0, 1)
i = cv.distanceTransform(hard, cv.DIST_L2, 5)
o = cv.distanceTransform(1 - hard, cv.DIST_L2, 5)
edge = np.clip(.52 + (i - o) * .34, 0, 1)
estimate = np.maximum(edge * .63, estimate)
alpha = np.where(solid > 0, 1, np.where(blank > 0, 0, estimate))
alpha = cv.GaussianBlur(alpha.astype(np.float32), (3, 3), .47)
mask = np.zeros((height, width, 4), np.uint8)
mask[:, :, 3] = np.rint(alpha * 255).astype(np.uint8)
if not cv.imwrite(str(assets / 'characters' / 'kitten-front-mask.png'), mask):
    raise OSError('Could not save the display mask.')
