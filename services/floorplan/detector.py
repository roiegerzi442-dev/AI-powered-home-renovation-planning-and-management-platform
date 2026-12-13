"""Room-candidate detection from a floor-plan raster image.

Original implementation (idea only: threshold -> close wall gaps -> connected components);
no third-party code copied. Pure function, no I/O, deterministic.

Output polygons are normalized 0..1 CANDIDATES. They are never verified measurements.
"""
from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

MAX_SIDE = 1600          # upper bound on work resolution (px) — bounds CPU/memory
TARGET_SIDE = 1200       # small images are upscaled to about this
SOLID_PROBE_THICKNESS = 0.006  # decides whether walls are drawn solid
SOLID_WALL_THICKNESS = 0.0045  # thinnest wall kept once solid style is chosen
SOLID_MIN_LEN = 0.03     # shortest straight run (windows split walls into short pieces)
SPAN_MIN_LEN = 0.03      # window/closed-door lines may be short
SOLID_MIN_EXTENT = 0.04  # connected wall pieces smaller than this are text/symbols
SOLID_MIN_TOTAL = 1.0    # solid style needs wall length >= 1x plan side
ENVELOPE_GAP = 0.3       # openings in the outer wall up to this share of the plan side are sealed
DOUBLE_MIN_LEN = 0.07   # double-line walls may be shorter
WALL_PAIR_GAP = 0.016    # max distance between the two lines of a drawn wall (share of plan side)
WALL_MIN_LEN = 0.11       # straight strokes shorter than 10% of the plan side are not walls
DOOR_GAP = 0.08          # openings up to 8% of the plan side are bridged
RECT_FILL = 0.95          # contour filling >=90% of its bounding box is treated as a rectangle
MIN_ROOM_FRACTION = 0.004  # ignore regions smaller than 0.4% of the plan
MAX_ROOM_FRACTION = 0.9    # the outside background touches the border and is excluded separately


@dataclass
class DetectedRoom:
    polygon: list[tuple[float, float]]  # normalized 0..1
    area_fraction: float                 # share of the plan image area


@dataclass
class DetectionResult:
    width_px: int
    height_px: int
    rooms: list[DetectedRoom]


class DetectionError(ValueError):
    pass


def decode_image(data: bytes) -> np.ndarray:
    arr = np.frombuffer(data, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_GRAYSCALE)
    if img is None:
        raise DetectionError("לא ניתן לקרוא את קובץ התמונה")
    return img


def _line_kernel(length: int, horizontal: bool) -> np.ndarray:
    length = max(3, int(length))
    return cv2.getStructuringElement(cv2.MORPH_RECT, (length, 1) if horizontal else (1, length))


def _envelope_outline(walls: np.ndarray, side: int, thickness: int) -> np.ndarray:
    if not walls.any():
        return np.zeros_like(walls)
    big = int(side * ENVELOPE_GAP) | 1
    padded = cv2.copyMakeBorder(walls, big, big, big, big, cv2.BORDER_CONSTANT, value=0)
    closed = cv2.morphologyEx(padded, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (big, big)))
    # Fill the inside: whatever the border cannot reach is part of the building.
    h, w = closed.shape
    flood = closed.copy()
    ff_mask = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(flood, ff_mask, (0, 0), 255)
    filled = cv2.bitwise_or(closed, cv2.bitwise_not(flood))
    outline = cv2.subtract(filled, cv2.erode(filled, np.ones((thickness, thickness), np.uint8)))
    return outline[big:-big, big:-big]


def _long_lines(ink: np.ndarray, length: float) -> np.ndarray:
    return cv2.bitwise_or(
        cv2.morphologyEx(ink, cv2.MORPH_OPEN, _line_kernel(length, True)),
        cv2.morphologyEx(ink, cv2.MORPH_OPEN, _line_kernel(length, False)),
    )


def _bars(ink: np.ndarray, size: int, min_len: float, min_extent: float) -> np.ndarray:
    """Thick straight bars; short pieces (letters, symbols) are dropped by an extent filter.
    Windows split real walls into pieces, so min_len must stay small."""
    thick = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((size, size), np.uint8))
    bars = _long_lines(thick, min_len)
    n, lab, st, _ = cv2.connectedComponentsWithStats(bars, connectivity=8)
    out = np.zeros_like(bars)
    for i in range(1, n):
        if max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) >= min_extent:
            out[lab == i] = 255
    return out


def _solid_walls(ink: np.ndarray, side: int) -> np.ndarray | None:
    """Thick, long, straight bars. Returns None when the plan has no such wall network (hollow/thin walls)."""
    probe = max(3, int(side * SOLID_PROBE_THICKNESS))
    # Enough thick wall to enclose a plan (about one plan-side of wall length) => walls are drawn solid.
    if _bars(ink, probe, side * SOLID_MIN_LEN, side * SOLID_MIN_EXTENT).sum() / 255.0 / probe < SOLID_MIN_TOTAL * side:
        return None
    bars = _bars(ink, max(3, int(side * SOLID_WALL_THICKNESS)), side * SOLID_MIN_LEN, side * SOLID_MIN_EXTENT)
    return cv2.bitwise_or(bars, _spanning_lines(ink, bars, side))


def _spanning_lines(ink: np.ndarray, bars: np.ndarray, side: int) -> np.ndarray:
    """Windows and closed doors are drawn as thin straight lines that fill a gap BETWEEN two wall ends.
    A thin straight line touching a solid wall at BOTH ends is therefore part of the wall line. Furniture,
    stair treads, dimension lines and door-swing arcs touch walls at most at one end, so they stay out."""
    reach = max(5, int(side * 0.006))
    near = cv2.dilate(bars, np.ones((reach * 2 + 1, reach * 2 + 1), np.uint8))
    thin = cv2.subtract(_long_lines(ink, side * SPAN_MIN_LEN), bars)
    n, lab, st, _ = cv2.connectedComponentsWithStats(thin, connectivity=8)
    out = np.zeros_like(bars)
    for i in range(1, n):
        w, h = st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]
        if min(w, h) > max(8, side * 0.02):
            continue  # not a straight stroke
        ys, xs = np.nonzero(lab == i)
        if w >= h:
            ends = [(xs.min(), ys[xs == xs.min()].mean()), (xs.max(), ys[xs == xs.max()].mean())]
        else:
            ends = [(xs[ys == ys.min()].mean(), ys.min()), (xs[ys == ys.max()].mean(), ys.max())]
        if all(near[int(round(y)), int(round(x))] for x, y in ends):
            out[ys, xs] = 255
    return out


def _double_lines(ink: np.ndarray, side: int) -> np.ndarray:
    """Pairs of parallel straight strokes a wall-thickness apart."""
    min_len = side * DOUBLE_MIN_LEN
    pair = int(side * WALL_PAIR_GAP) | 1
    out = np.zeros_like(ink)
    for horiz in (True, False):
        strokes = cv2.morphologyEx(ink, cv2.MORPH_OPEN, _line_kernel(min_len, horiz))
        bridged = cv2.morphologyEx(strokes, cv2.MORPH_CLOSE, _line_kernel(pair, not horiz))  # bridge across the wall
        fill = cv2.morphologyEx(cv2.subtract(bridged, strokes), cv2.MORPH_OPEN, _line_kernel(min_len * 0.6, horiz))
        if fill.any():
            near = cv2.dilate(fill, cv2.getStructuringElement(cv2.MORPH_RECT, (pair, pair)))
            out |= cv2.bitwise_or(cv2.bitwise_and(strokes, near), fill)
    return out


def detect_rooms(gray: np.ndarray) -> DetectionResult:
    h0, w0 = gray.shape[:2]
    if min(h0, w0) < 100:
        raise DetectionError("התמונה קטנה מדי")
    # Work at a stable resolution: small images are upscaled so morphology has enough pixels to work with.
    scale = TARGET_SIDE / max(h0, w0)
    scale = min(scale, MAX_SIDE / max(h0, w0))
    if abs(scale - 1.0) > 1e-6:
        interp = cv2.INTER_CUBIC if scale > 1 else cv2.INTER_AREA
        gray = cv2.resize(gray, (int(w0 * scale), int(h0 * scale)), interpolation=interp)
    h, w = gray.shape[:2]
    side = max(h, w)

    # 1. Ink (dark strokes). Otsu copes with different scan brightness.
    blur = cv2.GaussianBlur(gray, (3, 3), 0)
    _, ink = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)

    # 2. Walls = (a) long straight strokes (text/furniture/ticks are short or curved) plus
    #    (b) shorter DOUBLE lines (two parallel strokes close together = a drawn wall), which keeps short
    #    partitions while ignoring single-line furniture edges.
    solid = _solid_walls(ink, side)
    if solid is not None:
        walls = solid  # plan draws walls as thick filled bars: the cleanest signal, furniture is thin
    else:
        walls = cv2.bitwise_or(_long_lines(ink, side * WALL_MIN_LEN), _double_lines(ink, side))

    # 3. Bridge door/window openings: close collinear gaps up to ~a door width, along each axis separately
    #    (so walls are extended straight, not blobbed).
    gap = side * DOOR_GAP
    walls = cv2.bitwise_or(
        cv2.morphologyEx(walls, cv2.MORPH_CLOSE, _line_kernel(gap, True)),
        cv2.morphologyEx(walls, cv2.MORPH_CLOSE, _line_kernel(gap, False)),
    )
    # Thicken slightly so hairline walls become watertight.
    k = max(3, int(side * 0.004) | 1)
    walls = cv2.dilate(walls, cv2.getStructuringElement(cv2.MORPH_RECT, (k, k)))
    # Seal the building envelope: wide window/patio-door runs leave the outer wall open, which would merge
    # open-plan rooms with the outdoors. Close the whole silhouette with a big kernel and add its outline as a wall.
    walls = cv2.bitwise_or(walls, _envelope_outline(walls, side, k))

    # 4. Free space components = room candidates.
    free = cv2.bitwise_not(walls)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(free, connectivity=4)

    total = float(w * h)
    rooms: list[DetectedRoom] = []
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        frac = area / total
        if frac < MIN_ROOM_FRACTION or frac > MAX_ROOM_FRACTION:
            continue
        if x <= 1 or y <= 1 or x + bw >= w - 1 or y + bh >= h - 1:
            continue  # touches the border: outside background
        mask = (labels == i).astype(np.uint8) * 255
        # Walls were thickened: grow the room back by the same amount so its edge sits mid-wall.
        mask = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_RECT, (k, k)))
        cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not cs:
            continue
        c = max(cs, key=cv2.contourArea)
        poly = _simplify(c)
        if len(poly) < 3:
            continue
        pts = [(round(min(1.0, max(0.0, float(px) / w)), 4), round(min(1.0, max(0.0, float(py) / h)), 4)) for px, py in poly]
        rooms.append(DetectedRoom(polygon=pts, area_fraction=round(float(frac), 4)))

    rooms.sort(key=lambda r: (round(min(p[1] for p in r.polygon), 1), min(p[0] for p in r.polygon)))
    return DetectionResult(width_px=w0, height_px=h0, rooms=rooms)


def _simplify(contour: np.ndarray) -> np.ndarray:
    """Rooms are almost always rectangles or rectilinear: return the bounding box when the contour fills it,
    otherwise a simplified polygon whose near-horizontal/vertical edges are snapped to true axes."""
    area = cv2.contourArea(contour)
    x, y, bw, bh = cv2.boundingRect(contour)
    if bw * bh > 0 and area / float(bw * bh) >= RECT_FILL:
        return np.array([[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh]])
    eps = 0.006 * cv2.arcLength(contour, True)
    poly = cv2.approxPolyDP(contour, eps, True).reshape(-1, 2).astype(float)
    snapped = _snap_axes(poly, tol=max(bw, bh) * 0.03)
    return snapped if snapped is not None and abs(_area(snapped) - _area(poly)) <= 0.1 * max(_area(poly), 1.0) else poly


def _area(p: np.ndarray) -> float:
    x, y = p[:, 0], p[:, 1]
    return abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))) / 2.0


def _snap_axes(poly: np.ndarray, tol: float) -> np.ndarray | None:
    p = poly.copy()
    n = len(p)
    for i in range(n):
        a, b = p[i], p[(i + 1) % n]
        if abs(a[1] - b[1]) <= tol and abs(a[0] - b[0]) > tol:      # near-horizontal edge
            m = (a[1] + b[1]) / 2.0
            p[i][1] = p[(i + 1) % n][1] = m
        elif abs(a[0] - b[0]) <= tol and abs(a[1] - b[1]) > tol:    # near-vertical edge
            m = (a[0] + b[0]) / 2.0
            p[i][0] = p[(i + 1) % n][0] = m
    keep = [i for i in range(n) if np.hypot(*(p[i] - p[(i + 1) % n])) > 1e-6]  # drop duplicate points
    p = p[keep]
    return p if len(p) >= 3 else None
