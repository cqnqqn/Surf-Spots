const SPOTS = {
  "South Orange County": [
    { name: "Trestles", lat: 33.3825, lon: -117.5889 },
    { name: "Salt Creek", lat: 33.4692, lon: -117.7231 },
    { name: "T-Street", lat: 33.4178, lon: -117.6189 },
    { name: "Doheny", lat: 33.4603, lon: -117.6884 },
    { name: "San Onofre", lat: 33.3725, lon: -117.5658 },
  ],
  "North County San Diego": [
    { name: "Oceanside", lat: 33.1959, lon: -117.3952 },
    { name: "Carlsbad / Tamarack", lat: 33.1489, lon: -117.3509 },
    { name: "Swami's", lat: 33.0345, lon: -117.2918 },
    { name: "Cardiff Reef", lat: 33.0189, lon: -117.2817 },
  ],
};

const BOARDS = {
  longboard: { name: "Almond Logistic 9'6\"", css: "longboard" },
  midlength: { name: "Pleasant Pheasant 6'10\"", css: "midlength" },
  fish: { name: "Special Recipe Fish 5'6\"", css: "fish" },
};

const M_TO_FT = 3.28084;

/**
 * Pick the best board based on wave height (ft) and period (s).
 *
 * General logic:
 *  - Small / weak waves  → longboard for paddle power & glide
 *  - Medium waves         → mid-length for versatility
 *  - Bigger / punchy waves → fish for speed & drive
 *
 * Wave period adds nuance: long-period swells pack more energy,
 * so we effectively bump the "power" up when period is long.
 */
function pickBoard(waveHeightFt, periodS) {
  // Effective wave size accounts for swell period energy
  let effective = waveHeightFt;
  if (periodS >= 14) effective *= 1.25;
  else if (periodS >= 11) effective *= 1.1;
  else if (periodS <= 7) effective *= 0.85;

  if (effective < 3) return BOARDS.longboard;
  if (effective < 5.5) return BOARDS.midlength;
  return BOARDS.fish;
}

function directionLabel(degrees) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(degrees / 45) % 8];
}

function formatDate(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return {
    dayName: days[d.getDay()],
    date: `${months[d.getMonth()]} ${d.getDate()}`,
  };
}

async function fetchForecast(spot) {
  const url = `https://marine-api.open-meteo.com/v1/marine`
    + `?latitude=${spot.lat}&longitude=${spot.lon}`
    + `&daily=wave_height_max,wave_period_max,wave_direction_dominant`
    + `&timezone=America%2FLos_Angeles&forecast_days=7`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`API error ${res.status} for ${spot.name}`);
  return res.json();
}

function renderDayCell(dateStr, heightM, periodS, dirDeg) {
  const { dayName, date } = formatDate(dateStr);
  const heightFt = heightM * M_TO_FT;
  const board = pickBoard(heightFt, periodS);

  return `
    <div class="day-cell">
      <div class="day-name">${dayName}</div>
      <div class="date">${date}</div>
      <div class="wave-height">${heightFt.toFixed(1)}<span class="unit"> ft</span></div>
      <div class="wave-period">${periodS.toFixed(1)}s period</div>
      <div class="wave-dir">${directionLabel(dirDeg)} (${Math.round(dirDeg)}°)</div>
      <span class="board-rec ${board.css}">${board.name}</span>
    </div>
  `;
}

function renderSpot(spot, data) {
  const d = data.daily;
  const cells = d.time.map((t, i) =>
    renderDayCell(t, d.wave_height_max[i], d.wave_period_max[i], d.wave_direction_dominant[i])
  ).join("");

  return `
    <div class="spot-card open">
      <div class="spot-header" onclick="this.parentElement.classList.toggle('open')">
        ${spot.name}
        <span class="toggle">▼</span>
      </div>
      <div class="forecast-grid">${cells}</div>
    </div>
  `;
}

async function init() {
  const loading = document.getElementById("loading");
  const regionsEl = document.getElementById("regions");

  try {
    // Fetch all spots in parallel
    const allSpots = Object.values(SPOTS).flat();
    const results = await Promise.allSettled(allSpots.map(fetchForecast));

    // Build a map of spot name → data
    const dataMap = new Map();
    allSpots.forEach((spot, i) => {
      if (results[i].status === "fulfilled") {
        dataMap.set(spot.name, results[i].value);
      }
    });

    let html = "";
    for (const [region, spots] of Object.entries(SPOTS)) {
      const spotCards = spots.map(spot => {
        const data = dataMap.get(spot.name);
        if (!data) return `<div class="spot-card"><div class="spot-header">${spot.name} — forecast unavailable</div></div>`;
        return renderSpot(spot, data);
      }).join("");

      html += `
        <section class="region">
          <h2 class="region-title">${region}</h2>
          ${spotCards}
        </section>
      `;
    }

    loading.classList.add("hidden");
    regionsEl.innerHTML = html;

  } catch (err) {
    loading.classList.add("hidden");
    regionsEl.innerHTML = `<div class="error-msg">Failed to load forecasts. ${err.message}</div>`;
  }
}

init();
