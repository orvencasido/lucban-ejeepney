# Lucban E-Jeepney 3D — OpenStreetMap Free Roam

A 1:1 scale 3D browser driving sandbox set in **Lucban, Quezon, Philippines**. Roam the real streets of Lucban behind the wheel of a **Modern E-Jeepney**, with roads and 3D buildings streamed dynamically from **OpenStreetMap (Overpass API)** and cached locally in IndexedDB.

## Features
- **1:1 Real-World Lucban, Quezon:** Anchored at Plaza Rizal & San Luis Obispo Parish Church (`14.1135° N, 121.5566° E`) with live `360m × 360m` OpenStreetMap chunk streaming across the municipality plus a built-in starter map.
- **Modern E-Jeepney (1:1 Scale):** Glowing LED route signboard, 3 switchable liveries, spinning/steering wheels, headlights, brake/reverse lights, suspension body tilt, and Web Audio EV hum + dual-tone jeepney horn.
- **PC & Mobile Vertical Portrait Ready:**
  - **PC:** `WASD` / Arrow keys to drive, `Space` to drift, `H` horn, `C` camera (*Chase / Hood / Top-Down*), `L` time of day (*Day / Sunset / Night*), `V` paint livery, `M` fast-travel landmarks.
  - **Mobile Portrait:** Dedicated bottom vertical touch controller with a slide-or-tap steering pad, `GAS` / `REV` pedals, `DRIFT`, and `HORN`.
- **Fast-Travel Landmarks:** Plaza Rizal & San Luis Church, Lucban Municipal Hall, Southern Luzon State University (SLSU), Kamay ni Hesus Shrine, and Lucban Public Market.

## Run Locally

Requires **Node.js 20+**.

```bash
npm install
npm run dev -- --host
```

- **PC:** Open `http://localhost:5173` in your browser.
- **Phone (same Wi-Fi):** Open the **Network** URL printed in your terminal (e.g., `http://192.168.x.x:5173`) in your phone's browser and play vertically!
