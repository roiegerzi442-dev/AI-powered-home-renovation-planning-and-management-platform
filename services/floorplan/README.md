# Floor-plan room detection service

Python (FastAPI + OpenCV). Takes a PNG/JPG floor plan, returns room **candidates** as normalized 0–1 polygons.
Original implementation: keep long straight strokes + double-line walls, bridge door gaps, connected components of free space. No third-party code copied.

## Run locally
```
pip install -r requirements-dev.txt
FLOORPLAN_API_KEY=secret uvicorn main:app --port 8000
pytest
```

## Deploy (Render / Railway / Fly)
Docker deploy from this folder (`services/floorplan`, uses the `Dockerfile`). Set env `FLOORPLAN_API_KEY` (long random string).
Then in Vercel set `FLOORPLAN_SERVICE_URL` (the service URL) and the same `FLOORPLAN_API_KEY`, and redeploy.

Notes: results are candidates, never verified. Scale is not detected — the user calibrates the plan width. Free tiers sleep, so the first call may be slow.

## Drawing symbols the detector knows (and why)
| Symbol | How it looks | What the detector does |
|---|---|---|
| Wall, solid | thick black bar | kept as wall (thickness + straightness) |
| Wall, hollow | two thin parallel lines | kept as wall (double-line rule) |
| Window | gap in a wall filled with 2-3 thin parallel lines | thin straight line touching a wall at BOTH ends counts as wall, so the room does not bulge into the window |
| Closed door | thin straight line in a wall gap | same rule as window |
| Open door | gap in the wall + curved swing arc | gap up to ~8% of plan size is bridged; arcs are curved, so never treated as wall |
| Furniture, text, dimension lines, stair treads | short, curved, or touching walls at one end | ignored |
| Wide glass/patio doors in the outer wall | long opening | building envelope is sealed so open-plan rooms do not merge with the outdoors |
| Door opening / doorway wider than a bridged gap, open-plan joins (kitchen ↔ parking) | no wall to close the space | free space is split at its narrow necks (distance-map basins); the border is re-cut as one straight line where the walls on both sides of the opening line up |
| Hallway / corridor / passage | long thin space with no room name written in it | corridors narrower than a door are no longer closed up as wall; a long-thin or L-shaped space with no text inside (while other spaces have text) is returned with `kind: "passage"` |
| Short thick block at a window end (jamb, corner post) | small black rectangle | becomes wall only when a window/door line is attached to it |

Rules live in `detector.py`; each has a regression test in `tests/test_detector.py`. Rooms are rectilinear: near-horizontal/vertical edges are snapped to true axes.
