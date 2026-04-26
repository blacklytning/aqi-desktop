const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

// ========== CONFIG ==========
const OPENWEATHER_API_KEY = "YOUR_API_KEY_HERE";

const GEOCODE_URL = "http://api.openweathermap.org/geo/1.0/direct";
const AIR_POLLUTION_URL = "http://api.openweathermap.org/data/2.5/air_pollution";

// ========== BREAKPOINTS ==========

const PM25_BREAKPOINTS = [
  [0.0, 9.0, 0, 50],
  [9.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200],
  [125.5, 225.4, 201, 300],
  [225.5, 500.4, 301, 500],
];

const PM10_BREAKPOINTS = [
  [0, 54, 0, 50],
  [55, 154, 51, 100],
  [155, 254, 101, 150],
  [255, 354, 151, 200],
  [355, 424, 201, 300],
  [425, 604, 301, 500],
];

const O3_8HR_BREAKPOINTS = [
  [0.000, 0.054, 0, 50],
  [0.055, 0.070, 51, 100],
  [0.071, 0.085, 101, 150],
  [0.086, 0.105, 151, 200],
  [0.106, 0.200, 201, 300],
  [0.201, 0.604, 301, 500],
];

const CO_8HR_BREAKPOINTS = [
  [0.0, 4.4, 0, 50],
  [4.5, 9.4, 51, 100],
  [9.5, 12.4, 101, 150],
  [12.5, 15.4, 151, 200],
  [15.5, 30.4, 201, 300],
  [30.5, 50.4, 301, 500],
];

const SO2_1HR_BREAKPOINTS = [
  [0, 35, 0, 50],
  [36, 75, 51, 100],
  [76, 185, 101, 150],
  [186, 304, 151, 200],
  [305, 604, 201, 300],
  [605, 1004, 301, 500],
];

const NO2_1HR_BREAKPOINTS = [
  [0, 53, 0, 50],
  [54, 100, 51, 100],
  [101, 360, 101, 150],
  [361, 649, 151, 200],
  [650, 1249, 201, 300],
  [1250, 2049, 301, 500],
];

// ========== FUNCTIONS ==========

function calcSubIndex(conc, breakpoints) {
  if (conc == null || conc < 0) return null;

  for (const [bp_lo, bp_hi, i_lo, i_hi] of breakpoints) {
    if (conc >= bp_lo && conc <= bp_hi) {
      if (bp_hi === bp_lo) return i_hi;
      return ((i_hi - i_lo) / (bp_hi - bp_lo)) * (conc - bp_lo) + i_lo;
    }
  }

  const [bp_lo, bp_hi, i_lo, i_hi] = breakpoints[breakpoints.length - 1];
  return Math.min(500, ((i_hi - i_lo) / (bp_hi - bp_lo)) * (conc - bp_lo) + i_lo);
}

function calcUS_AQI(components) {
  const sub = [];

  if (components.pm2_5 != null) sub.push(calcSubIndex(components.pm2_5, PM25_BREAKPOINTS));
  if (components.pm10 != null) sub.push(calcSubIndex(components.pm10, PM10_BREAKPOINTS));

  if (components.o3 != null) sub.push(calcSubIndex(components.o3 / 1960, O3_8HR_BREAKPOINTS));
  if (components.co != null) sub.push(calcSubIndex(components.co / 1146, CO_8HR_BREAKPOINTS));
  if (components.so2 != null) sub.push(calcSubIndex(components.so2 / 2.62, SO2_1HR_BREAKPOINTS));
  if (components.no2 != null) sub.push(calcSubIndex(components.no2 / 1.88, NO2_1HR_BREAKPOINTS));

  const valid = sub.filter(v => v != null);
  if (!valid.length) throw new Error("No valid pollutant data");

  return Math.max(...valid);
}

// ========== ROUTE ==========

app.post('/predict', async (req, res) => {
  const city = req.body.city?.trim();

  if (!city) return res.status(400).json({ error: "City required" });

  try {
    const geo = await axios.get(GEOCODE_URL, {
      params: { q: city, limit: 1, appid: OPENWEATHER_API_KEY }
    });

    if (!geo.data.length) {
      return res.status(404).json({ error: "City not found" });
    }

    const { lat, lon } = geo.data[0];

    const pollution = await axios.get(AIR_POLLUTION_URL, {
      params: { lat, lon, appid: OPENWEATHER_API_KEY }
    });

    const components = pollution.data.list[0].components;

    const aqi = calcUS_AQI(components);

    res.json({ city, aqi: Number(aqi.toFixed(2)) });

  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Server error" });
  }
});

// ========== EXPORT ==========
module.exports = function startServer() {
  const server = app.listen(8000, () => {
    console.log("Backend running on http://localhost:8000");
  });
  return server;
};
