# GeoSnap Backend (Express + OpenAI)

## Setup
1) Install Node.js 18+.
2) Copy `.env.example` to `.env` and set `OPENAI_API_KEY`.
3) Install deps and run:
   ```bash
   npm install
   npm run dev
   ```
   Server runs at http://localhost:8787

## API
POST /api/geolocate
- multipart/form-data with `image` (file)  **OR**
- application/json with `{ "image_url": "https://..." }`

Response:
```json
{
  "lat": 40.6892,
  "lon": -74.0445,
  "confidence": 0.86,
  "place_name": "Statue of Liberty, NYC",
  "verification_line": "GeoSnap was able to confirm the location as...",
  "google_maps_url": "https://www.google.com/maps?q=40.6892,-74.0445"
}
```

## Deploy (Render)
- Create a new Web Service from this `backend` folder.
- Runtime: Node, Build command: `npm install`, Start command: `node index.js`
- Add env var `OPENAI_API_KEY` under Settings → Environment.
- Expose port 10000 (Render sets PORT automatically) or leave default.

## Notes
- This returns *AI-estimated* coordinates. Always verify independently before publication.
