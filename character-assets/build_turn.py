"""Normalize the nine supplied poses and synthesize a seamless sprite turn."""
import json
from pathlib import Path
import cv2 as cv
import numpy as np

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "react-app" / "assets"
OUTPUT = ASSETS / "rotation"
WIDTH, HEIGHT = 240, 494
STEPS = 10
REFERENCE = cv.imread(str(ASSETS / "kitten-turnaround.png"), cv.IMREAD_COLOR)
ATLAS = cv.imread(str(ASSETS / "knight-turn-atlas.png"), cv.IMREAD_UNCHANGED)
MASKS = json.loads((HERE / "turn-masks.json").read_text())
SOURCES = [(0, 60), (169, 0), (1, 580), (655, 0), (1146, 0),
           (2, 1085), (142, 512), (623, 512), (1124, 512)]
GRID_X, GRID_Y = np.meshgrid(np.arange(WIDTH, dtype=np.float32),
                             np.arange(HEIGHT, dtype=np.float32))


def original(index, offset):
    image = REFERENCE[14:950, offset:offset + 455]
    coords = np.round(np.asarray(MASKS[index]) * [455, 936]).astype(np.int32)
    mask = np.zeros(image.shape[:2], np.uint8)
    cv.fillPoly(mask, [coords], 255, cv.LINE_AA)
    return np.dstack((image, mask))


def scaled(image):
    alpha = image[:, :, 3]
    ys, xs = np.nonzero(alpha > 90)
    top, bottom = np.percentile(ys, [.02, 99.97])
    # Include the narrow sword tip and line up all boot soles.
    top = min(top, ys.min() + 1)
    bottom = max(bottom, ys.max() - 1)
    torso = (ys > top + (bottom - top) * .53) & (ys < top + (bottom - top) * .76)
    center = np.median(xs[torso])
    scale = min((HEIGHT - 15) / (bottom - top), (WIDTH - 8) / (xs.max() - xs.min()))
    if scale <= 0:
        raise ValueError("Invalid subject bounds")
    left_room = center - xs.min()
    right_room = xs.max() - center
    anchor = np.clip(WIDTH / 2, 3 + left_room * scale, WIDTH - 3 - right_room * scale)
    matrix = np.array([[scale, 0, anchor - center * scale], [0, scale, HEIGHT - 8 - bottom * scale]], np.float32)
    floating = image.astype(np.float32) / 255
    floating[:, :, :3] *= floating[:, :, 3:4]
    return cv.warpAffine(floating, matrix, (WIDTH, HEIGHT), flags=cv.INTER_LINEAR)


def unpremultiply(image):
    alpha = image[:, :, 3:4]
    return np.clip(image[:, :, :3] / np.maximum(alpha, .001), 0, 1)


def color_statistics(image):
    rgb = unpremultiply(image)
    lab = cv.cvtColor(rgb, cv.COLOR_BGR2LAB)
    opaque = image[:, :, 3] > .9
    pixels = lab[opaque]
    return lab, np.percentile(pixels[:, 0], [15, 50, 85]), np.median(pixels[:, 1:], axis=0)


def grade(image, target):
    lab, lights, chroma = color_statistics(image)
    target_lights, target_chroma = target
    contrast = np.clip((target_lights[2] - target_lights[0]) / max(1, lights[2] - lights[0]), .82, 1.18)
    lab[:, :, 0] = np.clip((lab[:, :, 0] - lights[1]) * (.28 + .72 * contrast) +
                          lights[1] + .83 * (target_lights[1] - lights[1]), 0, 100)
    lab[:, :, 1:] += .78 * np.clip(target_chroma - chroma, -8, 8)
    fixed = cv.cvtColor(lab, cv.COLOR_LAB2BGR) * image[:, :, 3:4]
    return np.dstack((fixed, image[:, :, 3]))


def grayscale(image):
    # A constant neutral backdrop gives the solver a usable silhouette.
    composite = image[:, :, :3] + (1 - image[:, :, 3:4]) * .18
    return cv.cvtColor(np.uint8(np.clip(composite * 255, 0, 255)), cv.COLOR_BGR2GRAY)


def flow_between(a, b):
    solver = cv.DISOpticalFlow_create(cv.DISOPTICAL_FLOW_PRESET_MEDIUM)
    solver.setFinestScale(0)
    solver.setVariationalRefinementIterations(9)
    flow = solver.calc(a, b, None)
    flow = np.clip(flow, -46, 46)
    return cv.GaussianBlur(flow, (9, 9), 2.2)


def morph(a, b, ab, ba, t):
    left = cv.remap(a, GRID_X - t * ab[:, :, 0], GRID_Y - t * ab[:, :, 1], cv.INTER_LINEAR)
    right = cv.remap(b, GRID_X - (1 - t) * ba[:, :, 0], GRID_Y - (1 - t) * ba[:, :, 1], cv.INTER_LINEAR)
    # Stretch the nearer view through disocclusions. Preserve covered pixels
    # instead of dimming the whole character as two layers trade opacity.
    left_alpha, right_alpha = left[:, :, 3:4], right[:, :, 3:4]
    near = left_alpha * (1 - t) + right_alpha * t
    blended = (left[:, :, :3] * (1 - t) + right[:, :, :3] * t) / np.maximum(near, .001)
    overlap = t * (1 - t) * np.abs(left_alpha - right_alpha)
    alpha = np.clip(near + .52 * overlap, 0, 1)
    return np.concatenate((blended * alpha, alpha), axis=2)


def encode(image):
    return np.uint8(np.clip(np.dstack((unpremultiply(image), image[:, :, 3])) * 255 + .5, 0, 255))


def lock_height(image):
    rows = np.flatnonzero(np.max(image[:, :, 3], axis=1) > .43)
    top, bottom = int(rows[0]), int(rows[-1])
    scale = (HEIGHT - 15) / (bottom - top)
    matrix = np.array([[1, 0, 0], [0, scale, 7 - top * scale]], np.float32)
    return cv.warpAffine(image, matrix, (WIDTH, HEIGHT), flags=cv.INTER_LINEAR)


poses = []
for x, y in SOURCES:
    cell = original(x, y) if x < 3 else ATLAS[y:y + 512, x:x + 250]
    poses.append(scaled(cell))
_, lights, chroma = color_statistics(poses[0])
poses = [poses[0], *(grade(pose, (lights, chroma)) for pose in poses[1:])]
OUTPUT.mkdir(exist_ok=True)
for i, a in enumerate(poses):
    b = poses[(i + 1) % len(poses)]
    gray_a, gray_b = grayscale(a), grayscale(b)
    forward, backward = flow_between(gray_a, gray_b), flow_between(gray_b, gray_a)
    sheet = np.zeros((HEIGHT * 2, WIDTH * 5, 4), np.uint8)
    for frame in range(STEPS):
        x, y = frame % 5 * WIDTH, frame // 5 * HEIGHT
        image = a if frame == 0 else morph(a, b, forward, backward, frame / STEPS)
        sheet[y:y + HEIGHT, x:x + WIDTH] = encode(lock_height(image))
    file = OUTPUT / f"turn-{i}.webp"
    if not cv.imwrite(str(file), sheet, [cv.IMWRITE_WEBP_QUALITY, 86]):
        raise RuntimeError(f"Could not write {file}")
    print(file.name, file.stat().st_size)
