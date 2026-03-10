const axios = require('axios');

// City coordinates lookup using Open-Meteo geocoding API
async function geocode(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
  const res = await axios.get(url, { timeout: 10000 });
  const result = res.data.results?.[0];
  if (!result) throw new Error(`City '${city}' not found`);
  return { lat: result.latitude, lon: result.longitude, name: result.name, country: result.country };
}

async function getWeather(city) {
  const geo = await geocode(city);
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,weather_code`;
  const response = await axios.get(url, { timeout: 10000 });
  const current = response.data.current;

  return {
    city: geo.name,
    country: geo.country,
    temperature: {
      celsius: current.temperature_2m,
      feelsLike: current.apparent_temperature,
    },
    humidity: `${current.relative_humidity_2m}%`,
    wind: {
      speed: `${current.wind_speed_10m} km/h`,
      direction: `${current.wind_direction_10m}°`,
    },
    weatherCode: current.weather_code,
  };
}

module.exports = { getWeather };
