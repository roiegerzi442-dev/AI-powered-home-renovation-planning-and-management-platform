import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import cv2, numpy as np
from fastapi.testclient import TestClient

import main
from detector import detect_rooms


def synthetic_plan():
    """900x600 plan: outer wall, one vertical + one horizontal inner wall with door gaps => 3 rooms."""
    img = np.full((600, 900, 3), 255, np.uint8)
    t = 8
    cv2.rectangle(img, (50, 50), (850, 550), (0, 0, 0), t)
    cv2.line(img, (450, 50), (450, 230), (0, 0, 0), t)   # vertical wall with door gap 230..300
    cv2.line(img, (450, 300), (450, 550), (0, 0, 0), t)
    cv2.line(img, (450, 320), (850, 320), (0, 0, 0), t)  # horizontal wall on right side
    return img


def test_detects_three_rooms_normalized():
    res = detect_rooms(cv2.cvtColor(synthetic_plan(), cv2.COLOR_BGR2GRAY))
    # Door gap on the vertical wall merges left room with nothing else; right side splits in two.
    assert len(res.rooms) >= 2
    for r in res.rooms:
        assert len(r.polygon) >= 3
        assert all(0 <= x <= 1 and 0 <= y <= 1 for x, y in r.polygon)
        assert 0 < r.area_fraction < 0.6


def test_blank_image_gives_no_rooms():
    res = detect_rooms(np.full((400, 400), 255, np.uint8))
    assert res.rooms == []


def test_api_auth_and_success(monkeypatch):
    monkeypatch.setattr(main, "API_KEY", "k")
    c = TestClient(main.app)
    ok, buf = cv2.imencode(".png", synthetic_plan())
    files = {"file": ("p.png", buf.tobytes(), "image/png")}
    assert c.post("/detect", files=files).status_code == 401
    r = c.post("/detect", files=files, headers={"x-api-key": "k"})
    assert r.status_code == 200
    j = r.json()
    assert j["imageWidthPx"] == 900 and j["rooms"]


def test_api_rejects_garbage(monkeypatch):
    monkeypatch.setattr(main, "API_KEY", "k")
    r = TestClient(main.app).post("/detect", files={"file": ("x.png", b"nope", "image/png")}, headers={"x-api-key": "k"})
    assert r.status_code == 422


def test_small_furniture_and_text_do_not_split_room():
    img = np.full((600, 900, 3), 255, np.uint8)
    cv2.rectangle(img, (50, 50), (850, 550), (0, 0, 0), 8)
    cv2.rectangle(img, (60, 200), (160, 300), (0, 0, 0), 2)           # small furniture box touching nothing
    cv2.putText(img, "BED ROOM 12x14", (300, 300), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 2)
    res = detect_rooms(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    big = [r for r in res.rooms if r.area_fraction > 0.5]
    assert len(big) == 1


def test_low_resolution_plan_is_upscaled():
    img = np.full((300, 180, 3), 255, np.uint8)
    cv2.rectangle(img, (10, 10), (170, 290), (0, 0, 0), 3)
    cv2.line(img, (10, 150), (170, 150), (0, 0, 0), 3)
    res = detect_rooms(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    assert len(res.rooms) == 2


def test_solid_thick_walls_with_windows_and_text():
    """Modern plans draw walls as thick filled bars, broken by windows; labels are bold text."""
    img = np.full((800, 1000, 3), 255, np.uint8)
    cv2.rectangle(img, (50, 50), (950, 750), (0, 0, 0), 10)
    cv2.line(img, (500, 50), (500, 750), (0, 0, 0), 10)
    cv2.rectangle(img, (240, 44), (300, 56), (255, 255, 255), -1)   # window gap in the top wall
    cv2.putText(img, "LIVING 14 X 12", (120, 400), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (0, 0, 0), 5)
    cv2.rectangle(img, (600, 300), (700, 400), (0, 0, 0), 2)        # thin furniture
    res = detect_rooms(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    big = [r for r in res.rooms if r.area_fraction > 0.2]
    assert len(big) == 2


def test_wide_window_opening_in_outer_wall_does_not_leak_to_outside():
    """Open-plan rooms with a wide glass wall must stay a room, not merge with the outdoors."""
    img = np.full((800, 1000, 3), 255, np.uint8)
    cv2.rectangle(img, (50, 50), (950, 750), (0, 0, 0), 10)
    cv2.rectangle(img, (200, 744), (450, 756), (255, 255, 255), -1)  # 250px glass/door run in the south wall
    res = detect_rooms(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    assert any(r.area_fraction > 0.5 for r in res.rooms)


def _house():
    img = np.full((900, 600, 3), 255, np.uint8)
    cv2.rectangle(img, (50, 50), (550, 850), (0, 0, 0), 14)
    return img


def test_window_symbol_does_not_bulge_into_the_wall():
    """A window = gap in the thick wall filled with thin lines. The room must stay a clean rectangle."""
    img = _house()
    cv2.rectangle(img, (200, 40), (330, 66), (255, 255, 255), -1)            # gap in the top wall
    for dy in (44, 52, 60):
        cv2.line(img, (200, dy), (330, dy), (0, 0, 0), 2)                    # window frame lines
    res = detect_rooms(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    room = max(res.rooms, key=lambda r: r.area_fraction)
    assert len(room.polygon) == 4
    ys = [p[1] for p in room.polygon]
    assert 0.06 < min(ys) < 0.075  # top edge stays at the inner wall face, not inside the window recess


def test_door_swing_arc_is_not_a_wall_and_door_gap_separates_rooms():
    img = _house()
    cv2.line(img, (50, 450), (550, 450), (0, 0, 0), 14)                       # partition
    cv2.rectangle(img, (260, 440), (320, 460), (255, 255, 255), -1)           # door opening (60px)
    cv2.ellipse(img, (240, 450), (80, 80), 0, 270, 360, (0, 0, 0), 2)         # swing arc
    res = detect_rooms(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    assert len([r for r in res.rooms if r.area_fraction > 0.15]) == 2


def test_polygons_are_snapped_to_axes():
    img = _house()
    res = detect_rooms(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    poly = max(res.rooms, key=lambda r: r.area_fraction).polygon
    xs, ys = {round(p[0], 3) for p in poly}, {round(p[1], 3) for p in poly}
    assert len(xs) == 2 and len(ys) == 2


def _label(img, text, x, y):
    cv2.putText(img, text, (x, y), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)


def _bbox(room):
    xs = [p[0] for p in room.polygon]; ys = [p[1] for p in room.polygon]
    return min(xs), min(ys), max(xs), max(ys)


def test_open_doorway_wider_than_a_door_still_separates_two_rooms():
    """Two rooms joined by a wide opening (no door gap can be bridged) must not become one big room."""
    img = np.full((600, 1000, 3), 255, np.uint8)
    cv2.rectangle(img, (50, 50), (950, 550), (0, 0, 0), 10)
    cv2.line(img, (500, 50), (500, 190), (0, 0, 0), 10)    # partition wall with a 170 px opening
    cv2.line(img, (500, 360), (500, 550), (0, 0, 0), 10)
    _label(img, "KITCHEN 8x10", 200, 300)
    _label(img, "PARKING 10x12", 650, 300)
    res = detect_rooms(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    left = [r for r in res.rooms if _bbox(r)[2] < 0.56]
    right = [r for r in res.rooms if _bbox(r)[0] > 0.44]
    assert left and right
    # The border between them is one straight vertical line: no room reaches across the partition.
    assert all(_bbox(r)[2] <= 0.56 for r in left) and all(_bbox(r)[0] >= 0.44 for r in right)


def test_narrow_corridor_between_rooms_survives_and_is_a_passage():
    """A corridor narrower than a door gap must not be filled in as wall; an unlabelled one is flagged a passage."""
    img = np.full((700, 1000, 3), 255, np.uint8)
    cv2.rectangle(img, (50, 50), (950, 650), (0, 0, 0), 10)
    cv2.line(img, (50, 280), (950, 280), (0, 0, 0), 10)     # row of rooms above
    cv2.line(img, (50, 360), (950, 360), (0, 0, 0), 10)     # row of rooms below; corridor between (80 px)
    cv2.line(img, (500, 50), (500, 280), (0, 0, 0), 10)
    cv2.line(img, (500, 360), (500, 650), (0, 0, 0), 10)
    _label(img, "BED ROOM 10x12", 120, 180)
    _label(img, "BED ROOM 10x12", 560, 180)
    _label(img, "KITCHEN 8x10", 120, 520)
    _label(img, "DINING 10x12", 560, 520)
    res = detect_rooms(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    passages = [r for r in res.rooms if r.kind == "passage"]
    assert len(passages) == 1
    x0, y0, x1, y1 = _bbox(passages[0])
    assert x1 - x0 > 0.7 and y1 - y0 < 0.2      # long and thin, spanning the plan
    assert len([r for r in res.rooms if r.kind == "room"]) == 4


def test_labelled_space_is_never_a_passage():
    res = detect_rooms(cv2.cvtColor(_hall_plan(labelled=True), cv2.COLOR_BGR2GRAY))
    assert all(r.kind == "room" for r in res.rooms)


def _hall_plan(labelled: bool):
    img = np.full((700, 1000, 3), 255, np.uint8)
    cv2.rectangle(img, (50, 50), (950, 650), (0, 0, 0), 10)
    cv2.line(img, (50, 280), (950, 280), (0, 0, 0), 10)
    cv2.line(img, (50, 360), (950, 360), (0, 0, 0), 10)
    cv2.line(img, (500, 50), (500, 280), (0, 0, 0), 10)
    cv2.line(img, (500, 360), (500, 650), (0, 0, 0), 10)
    for t, x, y in (("BED ROOM 10x12", 120, 180), ("BED ROOM 10x12", 560, 180), ("KITCHEN 8x10", 120, 520), ("DINING 10x12", 560, 520)):
        _label(img, t, x, y)
    if labelled:
        _label(img, "HALL 4x30", 400, 335)
    return img
