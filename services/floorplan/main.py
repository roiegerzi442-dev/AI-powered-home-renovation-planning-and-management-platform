"""FastAPI wrapper. Deploy separately (Render/Railway/Fly). Called server-to-server by the Next.js API route."""
import hmac
import os

from fastapi import FastAPI, File, Header, HTTPException, UploadFile

from detector import DetectionError, decode_image, detect_rooms

MAX_BYTES = 10 * 1024 * 1024
API_KEY = os.environ.get("FLOORPLAN_API_KEY", "")

app = FastAPI(title="RenovAI floor-plan detector", docs_url=None, redoc_url=None)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/detect")
async def detect(file: UploadFile = File(...), x_api_key: str = Header(default="")):
    if not API_KEY:
        raise HTTPException(503, "service not configured")
    if not hmac.compare_digest(x_api_key, API_KEY):
        raise HTTPException(401, "unauthorized")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "file too large")
    try:
        res = detect_rooms(decode_image(data))
    except DetectionError as e:
        raise HTTPException(422, str(e))
    return {
        "imageWidthPx": res.width_px,
        "imageHeightPx": res.height_px,
        "rooms": [{"polygon": [{"x": x, "y": y} for x, y in r.polygon], "areaFraction": r.area_fraction, "kind": r.kind} for r in res.rooms],
    }
