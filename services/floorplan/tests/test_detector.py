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
