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
FLOATING_MARK_MAX_EXTENT = 0.12  # an isolated wall group shorter than this share of the plan side is a label, not a wall
SOLID_MIN_TOTAL = 1.0    # solid style needs wall length >= 1x plan side
ENVELOPE_GAP = 0.3       # openings in the outer wall up to this share of the plan side are sealed
DOUBLE_MIN_LEN = 0.07   # double-line walls may be shorter
WALL_PAIR_GAP = 0.016    # max distance between the two lines of a drawn wall (share of plan side)
WALL_MIN_LEN = 0.11       # straight strokes shorter than 10% of the plan side are not walls
BRIDGE_MAX_THICKNESS = 0.03  # a gap bridge thicker than this is not a door but a filled passage
DOOR_GAP = 0.08          # openings up to 8% of the plan side are bridged
RECT_FILL = 0.95          # contour filling >=90% of its bounding box is treated as a rectangle
SPLIT_DYNAMICS = 0.008   # a space is its own basin when its widest point exceeds the narrowest neck by this share of the plan side
PASSAGE_ELONGATION = 1.5 # area / (2*widest radius)^2 — rectangles give length/width, hallways are long and thin
PASSAGE_MIN_GLYPHS = 3   # text-like ink specks; a space with at least this many is a labelled room, not a passage
PASSAGE_MAX_AREA = 0.2   # a passage is never a big share of the plan
MIN_SPACE_WIDTH = 0.035  # narrower than this (share of the plan side) is a furniture sliver, not a space
PASSAGE_MAX_OPEN_BORDER = 0.35  # share of a passage's outline that may run along other spaces instead of walls
MIN_ROOM_FRACTION = 0.004  # ignore regions smaller than 0.4% of the plan
MAX_ROOM_FRACTION = 0.9    # the outside background touches the border and is excluded separately


@dataclass
class DetectedRoom:
    polygon: list[tuple[float, float]]  # normalized 0..1
    area_fraction: float                 # share of the plan image area
    kind: str = "room"                   # "room" | "passage" (hallway / circulation space)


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
    spans, _ = _spanning_lines(ink, bars, side)
    return cv2.bitwise_or(bars, spans)


def _drop_floating_marks(walls: np.ndarray, side: int) -> np.ndarray:
    """Bold room labels and thick symbols can look like wall bars but float in the middle of a room. A real short wall
    piece (between two windows, a jamb or corner post) lies within a door-gap of a longer wall; keep only pieces that
    are long themselves or lie right beside one (within that distance)."""
    n, lab, st, _ = cv2.connectedComponentsWithStats(walls, connectivity=8)
    keep = {i for i in range(1, n) if max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) >= side * FLOATING_MARK_MAX_EXTENT}
    if not keep:
        return walls
    r = int(side * DOOR_GAP)
    box = np.ones((2 * r + 1, 2 * r + 1), np.uint8)
    for _ in range(1):  # one hop only: chaining would let a row of letters hang off a wall
        near = cv2.dilate(np.isin(lab, list(keep)).astype(np.uint8) * 255, box)
        grown = {i for i in range(1, n) if i not in keep and near[lab == i].any()}
        if not grown:
            break
        keep |= grown
    out = np.zeros_like(walls)
    out[np.isin(lab, list(keep))] = 255
    return out


def _spanning_lines(ink: np.ndarray, bars: np.ndarray, side: int) -> tuple[np.ndarray, np.ndarray]:
    """Windows and closed doors are drawn as thin straight lines (often 2-3 parallel ones) that fill a gap BETWEEN two
    wall ends. A thin straight line touching solid wall material at BOTH ends is therefore part of the wall line.
    Furniture, stair treads, dimension lines and door-swing arcs touch walls at most at one end, so they stay out.
    Wall material includes short thick blocks (a door jamb or corner post) that the long-bar filter dropped; such a
    block only becomes wall when a spanning line is attached to it."""
    reach = max(5, int(side * 0.006))
    size = max(3, int(side * SOLID_WALL_THICKNESS))
    blocks = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((size, size), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(blocks, connectivity=8)
    pieces = np.zeros_like(bars)
    for i in range(1, n):
        if max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) >= side * 0.015:
            pieces[lab == i] = 255
    material = cv2.bitwise_or(bars, pieces)
    near = cv2.dilate(material, np.ones((reach * 2 + 1, reach * 2 + 1), np.uint8))
    thin = cv2.subtract(_long_lines(ink, side * SPAN_MIN_LEN), material)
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
    lines = out.copy()
    # Attach the short blocks those lines end on.
    touched = cv2.bitwise_and(pieces, cv2.dilate(out, np.ones((reach * 2 + 1, reach * 2 + 1), np.uint8)))
    n, lab, _, _ = cv2.connectedComponentsWithStats(pieces, connectivity=8)
    for i in np.unique(lab[touched > 0]):
        if i:
            out[lab == i] = 255
    return out, lines


def _bridge_gaps(walls: np.ndarray, side: int) -> np.ndarray:
    """Bridge door/window openings by closing collinear gaps up to a door width along each axis.
    A bridge is a thin line (as thick as the wall). When the same closing fills a THICK area it has not bridged an
    opening but erased the space between two parallel walls closer than a door width, i.e. a narrow passage or
    corridor. Such 2D fills are discarded so passages survive."""
    gap = side * DOOR_GAP
    thick = np.ones((max(5, int(side * BRIDGE_MAX_THICKNESS)),) * 2, np.uint8)
    out = walls.copy()
    for horiz in (True, False):
        filler = cv2.subtract(cv2.morphologyEx(walls, cv2.MORPH_CLOSE, _line_kernel(gap, horiz)), walls)
        blobs = cv2.dilate(cv2.morphologyEx(filler, cv2.MORPH_OPEN, thick), thick)
        out = cv2.bitwise_or(out, cv2.subtract(filler, blobs))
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
        walls = _drop_floating_marks(solid, side)  # plan draws walls as thick filled bars: the cleanest signal, furniture is thin
    else:
        walls = cv2.bitwise_or(_long_lines(ink, side * WALL_MIN_LEN), _double_lines(ink, side))

    # 3. Bridge door/window openings: close collinear gaps up to ~a door width, along each axis separately
    #    (so walls are extended straight, not blobbed).
    gap = side * DOOR_GAP
    walls = _bridge_gaps(walls, side)
    # Thicken slightly so hairline walls become watertight.
    k = max(3, int(side * 0.004) | 1)
    walls = cv2.dilate(walls, cv2.getStructuringElement(cv2.MORPH_RECT, (k, k)))
    # Seal the building envelope: wide window/patio-door runs leave the outer wall open, which would merge
    # open-plan rooms with the outdoors. Close the whole silhouette with a big kernel and add its outline as a wall.
    walls = cv2.bitwise_or(walls, _envelope_outline(walls, side, k))

    # 4. Free space = candidate spaces. Walls alone cannot separate every space (open doorways, thin partitions,
    #    windows): split the free space at its narrow necks (distance-transform basins), so a kitchen, a drawing room and
    #    a parking area joined by an opening stay separate spaces instead of one giant "room".
    free = cv2.bitwise_not(walls)
    n, comp, stats, _ = cv2.connectedComponentsWithStats(free, connectivity=4)
    inside = np.zeros_like(free)
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        if x <= 1 or y <= 1 or x + bw >= w - 1 or y + bh >= h - 1:
            continue  # touches the border: outside background
        if area / float(w * h) > MAX_ROOM_FRACTION:
            continue
        inside[comp == i] = 255
    labels = _straighten_cuts(_split_spaces(inside, side), walls, side)
    glyph_ink = cv2.subtract(ink, cv2.dilate(walls, np.ones((3, 3), np.uint8)))
    total = float(w * h)
    rooms: list[DetectedRoom] = []
    spaces: list[tuple[np.ndarray, float, float, int]] = []
    for lab_id in range(1, int(labels.max()) + 1):
        mask = (labels == lab_id).astype(np.uint8) * 255
        frac = float(np.count_nonzero(mask)) / total
        if frac < MIN_ROOM_FRACTION:
            continue
        if cv2.distanceTransform(mask, cv2.DIST_L2, 5).max() * 2.0 < side * MIN_SPACE_WIDTH:
            continue
        spaces.append((mask, frac, _glyph_count(glyph_ink, mask, side), lab_id))
    labelled = sum(1 for _, _, g, _ in spaces if g >= PASSAGE_MIN_GLYPHS)
    for mask, frac, glyphs, lab_id in spaces:
        # Walls were thickened: grow the space back by the same amount so its edge sits mid-wall.
        grown = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_RECT, (k, k)))
        cs, _ = cv2.findContours(grown, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not cs:
            continue
        c = max(cs, key=cv2.contourArea)
        poly = _simplify(c)
        if len(poly) < 3:
            continue
        pts = [(round(min(1.0, max(0.0, float(px) / w)), 4), round(min(1.0, max(0.0, float(py) / h)), 4)) for px, py in poly]
        kind = "passage" if labelled >= 2 and glyphs < PASSAGE_MIN_GLYPHS and _is_passage_shape(mask, frac) and _open_border(labels, lab_id) <= PASSAGE_MAX_OPEN_BORDER else "room"
        rooms.append(DetectedRoom(polygon=pts, area_fraction=round(frac, 4), kind=kind))

    rooms.sort(key=lambda r: (round(min(p[1] for p in r.polygon), 1), min(p[0] for p in r.polygon)))
    return DetectionResult(width_px=w0, height_px=h0, rooms=rooms)


def _hmaxima_markers(dist: np.ndarray, mask: np.ndarray, h: float) -> np.ndarray:
    """Seeds of the basins: peaks of the distance map that stand at least h above every saddle linking them to a
    higher peak (morphological reconstruction). Shallow bumps from jagged edges are ignored."""
    rec = np.minimum(np.maximum(dist - h, 0), dist).astype(np.float32)
    k = np.ones((3, 3), np.uint8)
    for _ in range(600):
        nxt = np.minimum(cv2.dilate(rec, k), dist)
        if np.array_equal(nxt, rec):
            break
        rec = nxt
    peaks = ((dist - rec) >= h * 0.5) & (mask > 0)
    n, lab = cv2.connectedComponents(peaks.astype(np.uint8), connectivity=8)
    return lab.astype(np.float32)


def _split_spaces(inside: np.ndarray, side: int) -> np.ndarray:
    """Label each separate space of `inside` (0 = none). Flood from the seeds downhill on the distance map, so the
    borders between spaces fall on the narrowest necks (doorways, wall gaps)."""
    if not inside.any():
        return np.zeros(inside.shape, np.float32)
    dist = cv2.GaussianBlur(cv2.distanceTransform(inside, cv2.DIST_L2, 5), (0, 0), 2)
    dist[inside == 0] = 0
    labels = _hmaxima_markers(dist, inside, max(2.0, side * SPLIT_DYNAMICS))
    k = np.ones((3, 3), np.uint8)
    for level in range(int(dist.max()), 0, -1):
        allowed = (dist >= level) & (labels == 0)
        for _ in range(400):
            grown = cv2.dilate(labels, k)
            fresh = allowed & (grown > 0)
            if not fresh.any():
                break
            labels[fresh] = grown[fresh]
            allowed &= ~fresh
    # Pixels never reached (not connected to any seed) stay 0.
    return labels


def _straighten_cuts(labels: np.ndarray, walls: np.ndarray, side: int) -> np.ndarray:
    """The border between two spaces joined by an opening comes out of the flood as a diagonal. Drawn walls are
    straight: re-cut each border as one horizontal or vertical line, placed where the walls on either side of the
    opening line up (the row/column with the most wall ink around the opening)."""
    out = labels.copy()
    pairs: dict[tuple[int, int], list[tuple[int, int]]] = {}
    for dy, dx in ((0, 1), (1, 0)):
        a = out[: out.shape[0] - dy, : out.shape[1] - dx]
        b = out[dy:, dx:]
        sel = np.nonzero((a != b) & (a > 0) & (b > 0))
        for y, x in zip(*sel):
            la, lb = int(a[y, x]), int(b[y, x])
            pairs.setdefault((min(la, lb), max(la, lb)), []).append((int(x), int(y)))
    margin = max(6, int(side * 0.012))
    wall = (walls > 0).astype(np.int32)
    for (ia, ib), pts in pairs.items():
        if len(pts) < 8:
            continue
        xs = np.array([p[0] for p in pts]); ys = np.array([p[1] for p in pts])
        x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
        if (x1 - x0) < 4 or (y1 - y0) < 4:
            continue  # already a straight border
        lo_x, hi_x = max(0, x0 - margin), min(out.shape[1], x1 + margin + 1)
        lo_y, hi_y = max(0, y0 - margin), min(out.shape[0], y1 + margin + 1)
        win = out[lo_y:hi_y, lo_x:hi_x]
        in_pair = (win == ia) | (win == ib)
        # Pick the straight line that disturbs the flood result least (fewest pixels change side), among lines
        # near that minimum prefer the one beside the most wall ink (the opening's jambs line up there).
        ma, mb = win == ia, win == ib
        cands = []  # (cost, -wall ink, horizontal, position)
        for horizontal, ok in ((True, (x1 - x0) >= 0.6 * (y1 - y0)), (False, (y1 - y0) >= 0.6 * (x1 - x0))):
            if not ok:
                continue
            ax = 1 if horizontal else 0
            ca, cb = ma.sum(axis=ax).astype(np.int64), mb.sum(axis=ax).astype(np.int64)  # per row / column
            lo = lo_y if horizontal else lo_x
            span = (y0, y1) if horizontal else (x0, x1)
            pos = np.arange(len(ca)) + lo
            a_first = (ca * pos).sum() / max(ca.sum(), 1) < (cb * pos).sum() / max(cb.sum(), 1)
            cum_a, cum_b = np.cumsum(ca), np.cumsum(cb)
            for c in range(span[0], span[1] + 1):
                i = c - lo
                wrong = (ca.sum() - cum_a[i] + cum_b[i]) if a_first else (cum_a[i] + cb.sum() - cum_b[i])
                ink = int(wall[max(0, c - 1):c + 2, lo_x:hi_x].sum()) if horizontal else int(wall[lo_y:hi_y, max(0, c - 1):c + 2].sum())
                cands.append((int(wrong), -ink, horizontal, c))
        if not cands:
            continue
        floor = min(c[0] for c in cands)
        best = min((c for c in cands if c[0] <= floor * 1.15 + 20), key=lambda c: (c[1], c[0]))
        horizontal, cut = best[2], best[3]
        yy, xx = np.mgrid[lo_y:hi_y, lo_x:hi_x]
        coord = yy if horizontal else xx
        a_mean = coord[win == ia].mean() if (win == ia).any() else 0.0
        b_mean = coord[win == ib].mean() if (win == ib).any() else 0.0
        low_id, high_id = (ia, ib) if a_mean < b_mean else (ib, ia)
        win[in_pair & (coord <= cut)] = low_id
        win[in_pair & (coord > cut)] = high_id
    return out


def _glyph_count(ink: np.ndarray, mask: np.ndarray, side: int) -> int:
    """Number of small text-like ink specks inside a space. Room labels ("Bed Room 10' x 9'") produce many;
    a hallway / passage normally carries none."""
    inner = cv2.erode(mask, np.ones((5, 5), np.uint8))
    specks = cv2.bitwise_and(ink, inner)
    n, _, st, _ = cv2.connectedComponentsWithStats(specks, connectivity=8)
    lo, hi = max(3, side * 0.004), side * 0.05
    return sum(1 for i in range(1, n) if lo <= max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) <= hi)


def _open_border(labels: np.ndarray, lab_id: int) -> float:
    """Share of a space's outline that touches other spaces (an open edge) rather than a wall."""
    mask = (labels == lab_id).astype(np.uint8)
    outline = mask - cv2.erode(mask, np.ones((3, 3), np.uint8))
    others = cv2.dilate(((labels > 0) & (labels != lab_id)).astype(np.uint8), np.ones((5, 5), np.uint8))
    total = int(outline.sum())
    return float((outline & others).sum()) / total if total else 1.0


def _is_passage_shape(mask: np.ndarray, frac: float) -> bool:
    """Hallways are long and thin (or L/T shaped); rooms are compact."""
    if frac > PASSAGE_MAX_AREA:
        return False
    dist = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
    widest = float(dist.max()) * 2.0
    if widest <= 0:
        return False
    elongation = np.count_nonzero(mask) / (widest * widest)
    return elongation >= PASSAGE_ELONGATION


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
