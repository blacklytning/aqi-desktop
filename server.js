const express = require('express');
const axios = require('axios');
require('dotenv').config();

const app = express();
app.use(express.json());

// ========== CONFIG ==========
const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;

const GEOCODE_URL = "http://api.openweathermap.org/geo/1.0/direct";
const AIR_POLLUTION_URL = "http://api.openweathermap.org/data/2.5/air_pollution";

// ========== BREAKPOINTS ==========

// PM2.5
const PM25_BREAKPOINTS = [
  [0.0, 9.0, 0, 50],
  [9.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200],
  [125.5, 225.4, 201, 300],
  [225.5, 500.4, 301, 500],
];

// PM10
const PM10_BREAKPOINTS = [
  [0, 54, 0, 50],
  [55, 154, 51, 100],
  [155, 254, 101, 150],
  [255, 354, 151, 200],
  [355, 424, 201, 300],
  [425, 604, 301, 500],
];

// O3 (ppm)
const O3_8HR_BREAKPOINTS = [
  [0.000, 0.054, 0, 50],
  [0.055, 0.070, 51, 100],
  [0.071, 0.085, 101, 150],
  [0.086, 0.105, 151, 200],
  [0.106, 0.200, 201, 300],
  [0.201, 0.604, 301, 500],
];

// CO (ppm)
const CO_8HR_BREAKPOINTS = [
  [0.0, 4.4, 0, 50],
  [4.5, 9.4, 51, 100],
  [9.5, 12.4, 101, 150],
  [12.5, 15.4, 151, 200],
  [15.5, 30.4, 201, 300],
  [30.5, 50.4, 301, 500],
];

// SO2 (ppb)
const SO2_1HR_BREAKPOINTS = [
  [0, 35, 0, 50],
  [36, 75, 51, 100],
  [76, 185, 101, 150],
  [186, 304, 151, 200],
  [305, 604, 201, 300],
  [605, 1004, 301, 500],
];

// NO2 (ppb)
const NO2_1HR_BREAKPOINTS = [
  [0, 53, 0, 50],
  [54, 100, 51, 100],
  [101, 360, 101, 150],
  [361, 649, 151, 200],
  [650, 1249, 201, 300],
  [1250, 2049, 301, 500],
];

// ========== CALCULATION FUNCTIONS ==========

function calcSubIndex(conc, breakpoints) {
  if (conc == null || conc < 0) return null;

  for (const [bp_lo, bp_hi, i_lo, i_hi] of breakpoints) {
    if (conc >= bp_lo && conc <= bp_hi) {
      if (bp_hi === bp_lo) return i_hi;
      return ((i_hi - i_lo) / (bp_hi - bp_lo)) * (conc - bp_lo) + i_lo;
    }
  }

  // Above highest breakpoint
  const [bp_lo, bp_hi, i_lo, i_hi] = breakpoints[breakpoints.length - 1];
  return Math.min(500, ((i_hi - i_lo) / (bp_hi - bp_lo)) * (conc - bp_lo) + i_lo);
}

function calcUS_AQI(components) {
  const pm25 = components.pm2_5;
  const pm10 = components.pm10;
  const o3 = components.o3;
  const co = components.co;
  const so2 = components.so2;
  const no2 = components.no2;

  const subIndices = [];

  if (pm25 != null) subIndices.push(calcSubIndex(pm25, PM25_BREAKPOINTS));
  if (pm10 != null) subIndices.push(calcSubIndex(pm10, PM10_BREAKPOINTS));

  if (o3 != null) {
    const o3_ppm = o3 / 1960;
    subIndices.push(calcSubIndex(o3_ppm, O3_8HR_BREAKPOINTS));
  }

  if (co != null) {
    const co_ppm = co / 1146;
    subIndices.push(calcSubIndex(co_ppm, CO_8HR_BREAKPOINTS));
  }

  if (so2 != null) {
    const so2_ppb = so2 / 2.62;
    subIndices.push(calcSubIndex(so2_ppb, SO2_1HR_BREAKPOINTS));
  }

  if (no2 != null) {
    const no2_ppb = no2 / 1.88;
    subIndices.push(calcSubIndex(no2_ppb, NO2_1HR_BREAKPOINTS));
  }

  const valid = subIndices.filter(v => v != null);

  if (!valid.length) {
    throw new Error("No valid pollutant data");
  }

  return Math.max(...valid);
}

// ========== ROUTE ==========

app.post('/predict', async (req, res) => {
  const city = req.body.city?.trim();

  if (!city) {
    return res.status(400).json({ error: "City name is required" });
  }

  try {
    // 1. Geocode
    const geoRes = await axios.get(GEOCODE_URL, {
      params: {
        q: city,
        limit: 1,
        appid: OPENWEATHER_API_KEY
      }
    });

    if (!geoRes.data.length) {
      return res.status(404).json({ error: "City not found" });
    }

    const { lat, lon } = geoRes.data[0];

    // 2. Pollution
    const pollutionRes = await axios.get(AIR_POLLUTION_URL, {
      params: { lat, lon, appid: OPENWEATHER_API_KEY }
    });

    const components = pollutionRes.data.list[0].components;

    // 3. AQI
    const aqi = calcUS_AQI(components);

    res.json({
      city,
      aqi: Number(aqi.toFixed(2))
    });

  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Server error" });
  }
});

// ========== START ==========
app.listen(8000, () => {
  console.log("Express server running on http://localhost:8000");
});
