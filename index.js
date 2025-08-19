import express from "express";
import multer from "multer";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const app = express();
const port = process.env.PORT || 8787;

// Basic CORS (open for simplicity; restrict in production if needed)
app.use(cors({ origin: "*"}));
app.use(express.json({ limit: "10mb" }));

// Multer to parse file uploads in memory
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 } // 8MB
});

// Health check
app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

// Util: ensure API key
function ensureApiKey() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("Missing OPENAI_API_KEY in environment.");
  }
}

// POST /api/geolocate
// Accepts multipart/form-data with an "image" file OR JSON with { image_url }
app.post("/api/geolocate", upload.single("image"), async (req, res) => {
  try {
    ensureApiKey();
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    let imageUrl = null;
    if (req.file) {
      const mime = req.file.mimetype || "image/jpeg";
      const b64 = req.file.buffer.toString("base64");
      imageUrl = `data:${mime};base64,${b64}`;
    } else if (req.body && req.body.image_url) {
      imageUrl = req.body.image_url;
    }

    if (!imageUrl) {
      return res.status(400).json({ error: "Provide an image file (field: image) or JSON { image_url }." });
    }

    // System and user prompts
    const systemPrompt = `You are a professional OSINT geolocation analyst. 
    Your task: given ONE image, infer the most likely geographic coordinates (latitude and longitude, decimal degrees).
    Use visible clues: language, signage, road markings, terrain, vegetation, architecture, license plates, power lines, sun shadows, mountains, coastlines, etc.
    If the exact spot is not obvious, approximate as best as you can, setting a lower confidence.
    IMPORTANT:
    • Output MUST be strict JSON with keys: lat (number), lon (number), confidence (0..1), place_name (short string), verification_line (<=30 words).
    • Do NOT include units, degrees symbol, extra commentary, or extra keys.
    • "verification_line" should read like a newsroom verification sentence, e.g.:
      "GeoSnap was able to confirm the location as <XYZ>; building layout and road pattern match satellite imagery/Street View."
    • Do NOT claim you actually accessed the live web; phrase generally ("match satellite/Street View") using features visible in the image.
    • If totally uncertain, pick your best estimate with confidence <= 0.25 and a generic place_name.`

    const userPrompt = "Return only valid JSON. No preface, no markdown.";

    // Use Chat Completions with image input
    const completion = await client.chat.completions.create({
      model: "gpt-5",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            { type: "text", text: userPrompt },
            { type: "image_url", image_url: { url: imageUrl } }
          ]
        }
      ]
    });

    const raw = completion.choices?.[0]?.message?.content || "{}";
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return res.status(502).json({ error: "Model returned non-JSON output", raw });
    }

    const lat = Number(parsed.lat);
    const lon = Number(parsed.lon);
    const confidence = Number(parsed.confidence);
    const place_name = typeof parsed.place_name === "string" ? parsed.place_name : "";
    const verification_line = typeof parsed.verification_line === "string" ? parsed.verification_line : "";

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return res.status(422).json({ error: "Model did not return numeric lat/lon", raw: parsed });
    }

    const google_maps_url = `https://www.google.com/maps?q=${lat},${lon}`;

    res.json({
      lat, lon,
      confidence: Math.max(0, Math.min(1, confidence || 0)),
      place_name,
      verification_line,
      google_maps_url
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error", detail: String(err) });
  }
});

app.listen(port, () => {
  console.log(`GeoSnap backend listening on http://localhost:${port}`);
});
