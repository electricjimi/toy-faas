const { getWeather } = require('./weather-client');

module.exports = async function handler(ctx) {
  const city = ctx.query.city || ctx.query.q;

  if (!city) {
    return {
      statusCode: 400,
      body: { error: 'Missing "city" query parameter. Usage: ?city=London' }
    };
  }

  try {
    const weather = await getWeather(city);
    return {
      statusCode: 200,
      body: weather
    };
  } catch (err) {
    return {
      statusCode: 502,
      body: { error: `Failed to fetch weather: ${err.message}` }
    };
  }
};
