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
