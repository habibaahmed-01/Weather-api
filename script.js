/**
 * ============================================================
 *  Skyglass — Weather Dashboard  |  script.js
 *  WeatherAPI.com integration · ES6+ · Async/Await · Modular
 * ============================================================
 */

'use strict';

/* ─────────────────────────────────────────────────────────
   § 1 · Configuration
───────────────────────────────────────────────────────── */

/** Replace with your WeatherAPI key from https://www.weatherapi.com/ */
const API_KEY  = 'bdb8207a8b9c41beb24175721232812';
const BASE_URL = 'https://api.weatherapi.com/v1';

/* Number of forecast days (max 3 on free tier) */
const FORECAST_DAYS = 3;

/* ─────────────────────────────────────────────────────────
   § 2 · DOM References
   All selectors in one place — easy to maintain
───────────────────────────────────────────────────────── */

const DOM = {
  bgLayer:       document.getElementById('bgLayer'),
  cityInput:     document.getElementById('cityInput'),
  searchBtn:     document.getElementById('searchBtn'),
  clearBtn:      document.getElementById('clearBtn'),
  notification:  document.getElementById('notification'),
  notifText:     document.getElementById('notifText'),
  loaderWrapper: document.getElementById('loaderWrapper'),
  dashboard:     document.getElementById('dashboard'),
  landingState:  document.getElementById('landingState'),

  // Current card
  cityName:      document.getElementById('cityName'),
  countryName:   document.getElementById('countryName'),
  currentDate:   document.getElementById('currentDate'),
  tempValue:     document.getElementById('tempValue'),
  conditionIcon: document.getElementById('conditionIcon'),
  conditionText: document.getElementById('conditionText'),
  humidity:      document.getElementById('humidity'),
  windSpeed:     document.getElementById('windSpeed'),
  feelsLike:     document.getElementById('feelsLike'),

  // Forecast
  forecastGrid:  document.getElementById('forecastGrid'),
};

/* ─────────────────────────────────────────────────────────
   § 3 · Weather Condition → Background Theme Mapping
   Maps WeatherAPI condition codes / text to CSS class names
───────────────────────────────────────────────────────── */

/**
 * Given the condition text returned by the API, return the
 * CSS class suffix used to style the dynamic background.
 *
 * @param {string} conditionText - e.g. "Partly cloudy"
 * @param {number} isDay         - 1 if daytime, 0 if night
 * @returns {string} CSS modifier class
 */
function resolveBackgroundTheme(conditionText, isDay) {
  if (!isDay) return 'night';

  const text = conditionText.toLowerCase();

  if (/(thunder|storm|lightning|blizzard)/.test(text)) return 'stormy';
  if (/(snow|sleet|ice|freezing|blizzard)/.test(text))  return 'snowy';
  if (/(fog|mist|haze)/.test(text))                     return 'foggy';
  if (/(rain|drizzle|shower|precip)/.test(text))        return 'rainy';
  if (/(cloud|overcast)/.test(text))                    return 'cloudy';
  if (/(sunny|clear)/.test(text))                       return 'sunny';

  return 'default';
}

/* ─────────────────────────────────────────────────────────
   § 4 · API Layer
───────────────────────────────────────────────────────── */

/**
 * Fetch current weather + n-day forecast from WeatherAPI.
 * Throws on HTTP errors so the caller can catch + display.
 *
 * @param {string} city - City name typed by user
 * @returns {Promise<Object>} Raw API JSON response
 */
async function fetchWeather(city) {
  const url =
    `${BASE_URL}/forecast.json` +
    `?key=${API_KEY}` +
    `&q=${encodeURIComponent(city)}` +
    `&days=${FORECAST_DAYS}` +
    `&aqi=no` +
    `&alerts=no`;

  const response = await fetch(url);

  if (!response.ok) {
    // 400 = bad city name / not found; 401 = bad API key
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.error?.message || `HTTP ${response.status}`);
  }

  return response.json();
}

/* ─────────────────────────────────────────────────────────
   § 5 · UI Rendering Helpers
───────────────────────────────────────────────────────── */

/**
 * Formats an epoch (seconds) or date-string into a readable date.
 * e.g. "Tuesday, 15 May 2026"
 *
 * @param {string|number} raw - localtime string or epoch
 * @returns {string}
 */
function formatDate(raw) {
  const d = new Date(raw);
  return d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Returns short day name ("Mon", "Tue"…) from a date string.
 * Shows "Today" if the date matches today.
 *
 * @param {string} dateStr - "YYYY-MM-DD"
 * @returns {string}
 */
function shortDayName(dateStr) {
  const today = new Date().toISOString().slice(0, 10);
  if (dateStr === today) return 'Today';

  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-GB', {
    weekday: 'short',
  });
}

/**
 * Forces WeatherAPI icon URLs to use HTTPS (they sometimes return //cdn).
 * @param {string} iconUrl
 * @returns {string}
 */
function ensureHttps(iconUrl) {
  return iconUrl.startsWith('//') ? `https:${iconUrl}` : iconUrl;
}

/**
 * Update the dynamic background by swapping a single CSS class.
 * @param {string} theme - e.g. "sunny" | "rainy" | "night"
 */
function applyBackgroundTheme(theme) {
  const validThemes = ['sunny','cloudy','rainy','snowy','foggy','stormy','night','default'];
  // Remove any existing theme class
  DOM.bgLayer.classList.remove(...validThemes);
  DOM.bgLayer.classList.add(validThemes.includes(theme) ? theme : 'default');
}

/**
 * Populate the Current Weather card with API data.
 * @param {Object} current  - data.current
 * @param {Object} location - data.location
 */
function renderCurrentWeather(current, location) {
  DOM.cityName.textContent     = location.name;
  DOM.countryName.textContent  = `${location.region ? location.region + ', ' : ''}${location.country}`;
  DOM.currentDate.textContent  = formatDate(location.localtime);
  DOM.tempValue.textContent    = Math.round(current.temp_c);
  DOM.conditionText.textContent = current.condition.text;
  DOM.conditionIcon.src        = ensureHttps(current.condition.icon);
  DOM.conditionIcon.alt        = current.condition.text;
  DOM.humidity.textContent     = `${current.humidity}%`;
  DOM.windSpeed.textContent    = `${current.wind_kph} km/h`;
  DOM.feelsLike.textContent    = `${Math.round(current.feelslike_c)}°C`;
}

/**
 * Build and inject forecast cards into the forecast grid.
 * @param {Array} forecastDays - data.forecast.forecastday
 */
function renderForecast(forecastDays) {
  // Clear previous results
  DOM.forecastGrid.innerHTML = '';

  forecastDays.forEach((day) => {
    const card = document.createElement('article');
    card.className = 'forecast-card glass-card';

    const dayLabel   = shortDayName(day.date);
    const iconSrc    = ensureHttps(day.day.condition.icon);
    const iconAlt    = day.day.condition.text;
    const high       = Math.round(day.day.maxtemp_c);
    const low        = Math.round(day.day.mintemp_c);
    const condition  = day.day.condition.text;

    card.innerHTML = `
      <span class="fc-day">${dayLabel}</span>
      <img class="fc-icon" src="${iconSrc}" alt="${iconAlt}" loading="lazy" />
      <span class="fc-condition">${condition}</span>
      <div class="fc-temps">
        <span class="fc-high">${high}°</span>
        <span class="fc-sep">/</span>
        <span class="fc-low">${low}°</span>
      </div>
    `;

    DOM.forecastGrid.appendChild(card);
  });
}

/* ─────────────────────────────────────────────────────────
   § 6 · State / UI Visibility Management
───────────────────────────────────────────────────────── */

/** Show or hide the loading spinner */
function setLoading(visible) {
  DOM.loaderWrapper.hidden = !visible;
}

/** Show or hide the main weather dashboard */
function setDashboardVisible(visible) {
  DOM.dashboard.hidden     = !visible;
  DOM.landingState.hidden  = visible;
}

/**
 * Display a styled error notification that auto-dismisses.
 * @param {string} message - Text to display
 */
function showNotification(message) {
  DOM.notifText.textContent = message;
  DOM.notification.hidden   = false;

  // Auto-hide after 4 seconds
  clearTimeout(showNotification._timer);
  showNotification._timer = setTimeout(() => {
    DOM.notification.hidden = true;
  }, 4000);
}

/** Hide any visible notification */
function hideNotification() {
  DOM.notification.hidden = true;
}

/* ─────────────────────────────────────────────────────────
   § 7 · Main Search Orchestrator
───────────────────────────────────────────────────────── */

/**
 * Full search pipeline:
 *   1. Validate input
 *   2. Show loader
 *   3. Fetch data
 *   4. Render UI
 *   5. Handle errors gracefully
 *
 * @param {string} city - City name to look up
 */
async function searchWeather(city) {
  const query = city.trim();

  if (!query) {
    showNotification('Please enter a city name.');
    DOM.cityInput.focus();
    return;
  }

  // Hide previous errors; show loader
  hideNotification();
  setLoading(true);
  setDashboardVisible(false);

  try {
    /* ── Fetch ── */
    const data = await fetchWeather(query);

    const { current, location, forecast } = data;

    /* ── Background theme ── */
    const theme = resolveBackgroundTheme(current.condition.text, current.is_day);
    applyBackgroundTheme(theme);

    /* ── Render ── */
    renderCurrentWeather(current, location);
    renderForecast(forecast.forecastday);

    /* ── Show dashboard ── */
    setDashboardVisible(true);

  } catch (error) {
    console.error('[Skyglass] Weather fetch failed:', error);

    // Check for common failure modes
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('no matching') || msg.includes('not found') || msg.includes('400')) {
      showNotification('City not found, please try again.');
    } else if (msg.includes('401') || msg.includes('key')) {
      showNotification('API key error — check your WeatherAPI key.');
    } else if (msg.includes('failed to fetch') || msg.includes('networkerror')) {
      showNotification('Network error — please check your connection.');
    } else {
      showNotification('Something went wrong. Please try again.');
    }

    // Keep dashboard hidden; show landing
    setDashboardVisible(false);

  } finally {
    setLoading(false);
  }
}

/* ─────────────────────────────────────────────────────────
   § 8 · Event Listeners
───────────────────────────────────────────────────────── */

// Trigger search on Enter key
DOM.cityInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    searchWeather(DOM.cityInput.value);
  }
});

// Trigger search on search-icon click / Enter on icon
DOM.searchBtn.addEventListener('click', () => {
  searchWeather(DOM.cityInput.value);
});
DOM.searchBtn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    searchWeather(DOM.cityInput.value);
  }
});

// Show/hide clear button as user types
DOM.cityInput.addEventListener('input', () => {
  DOM.clearBtn.hidden = DOM.cityInput.value.length === 0;
});

// Clear input
DOM.clearBtn.addEventListener('click', () => {
  DOM.cityInput.value = '';
  DOM.clearBtn.hidden  = true;
  DOM.cityInput.focus();
  hideNotification();
});

/* ─────────────────────────────────────────────────────────
   § 9 · Initialisation
   Load a default city so the dashboard isn't empty on start
───────────────────────────────────────────────────────── */

(function init() {
  // Pre-load with a world-famous city so the app isn't blank
  const defaultCity = 'London';
  DOM.cityInput.value = defaultCity;
  DOM.clearBtn.hidden = false;
  searchWeather(defaultCity);
})();
