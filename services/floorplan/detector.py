"""Room-candidate detection from a floor-plan raster image.

Original implementation (idea only: threshold -> close wall gaps -> connected components);
no third-party code copied. Pure function, no I/O, deterministic.

Output polygons are normalized 0..1 CANDIDATES. They are never verified measurements.
"""
from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

MAX_SIDE = 1600          # work resolution (px) — bounds CPU/memory
MIN_ROOM_FRACTION = 0.004  # ignore regions smaller than 0.4% of the plan
MAX_ROOM_FRACTION = 0.6    # a region this big is the outside / background, not a room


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


def detect_rooms(gray: np.ndarray) -> DetectionResult:
    h0, w0 = gray.shape[:2]
    if min(h0, w0) < 100:
        raise DetectionError("התמונה קטנה מדי")
    scale = min(1.0, MAX_SIDE / max(h0, w0))
    if scale < 1.0:
        gray = cv2.resize(gray, (int(w0 * scale), int(h0 * scale)), interpolation=cv2.INTER_AREA)
    h, w = gray.shape[:2]

    # 1. Walls = dark ink. Otsu handles scans with different brightness.
    blur = cv2.GaussianBlur(gray, (3, 3), 0)
    _, walls = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)

    # 2. Close small gaps (door openings drawn as thin gaps, broken lines) and thicken walls a bit.
    k = max(3, int(round(max(h, w) * 0.006)) | 1)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (k, k))
    walls = cv2.morphologyEx(walls, cv2.MORPH_CLOSE, kernel, iterations=2)
    walls = cv2.dilate(walls, kernel, iterations=1)

    # 3. Free space = not wall. Connected components of free space are room candidates.
    free = cv2.bitwise_not(walls)
    # Drop thin text/furniture noise inside rooms.
    free = cv2.morphologyEx(free, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (k, k)))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(free, connectivity=4)

    total = float(w * h)
    rooms: list[DetectedRoom] = []
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        frac = area / total
        if frac < MIN_ROOM_FRACTION or frac > MAX_ROOM_FRACTION:
            continue
        # A component touching the image border is almost always the outside background.
        if x <= 1 or y <= 1 or x + bw >= w - 1 or y + bh >= h - 1:
            continue
        mask = (labels == i).astype(np.uint8) * 255
        cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if not cs:
            continue
        c = max(cs, key=cv2.contourArea)
        eps = 0.012 * cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        if len(approx) < 3:
            continue
        poly = [(round(float(px) / w, 4), round(float(py) / h, 4)) for px, py in approx]
        rooms.append(DetectedRoom(polygon=poly, area_fraction=round(float(frac), 4)))

    # Stable order: top-to-bottom, left-to-right.
    rooms.sort(key=lambda r: (round(min(p[1] for p in r.polygon), 1), min(p[0] for p in r.polygon)))
    return DetectionResult(width_px=w0, height_px=h0, rooms=rooms)
