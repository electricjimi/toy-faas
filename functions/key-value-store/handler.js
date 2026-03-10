const store = require('./store');

module.exports = async function handler(ctx) {
  const method = ctx.method;

  if (method === 'GET') {
    const key = ctx.query.key;
    if (!key) {
      return {
        statusCode: 200,
        body: { keys: store.keys(), count: store.size() }
      };
    }
    const value = store.get(key);
    if (value === undefined) {
      return { statusCode: 404, body: { error: `Key '${key}' not found` } };
    }
    return { statusCode: 200, body: { key, value } };
  }

  if (method === 'POST') {
    const { key, value } = ctx.body || {};
    if (!key) {
      return { statusCode: 400, body: { error: 'Missing "key" in request body' } };
    }
    store.set(key, value);
    return { statusCode: 201, body: { message: `Stored '${key}'`, key, value } };
  }

  if (method === 'DELETE') {
    const key = ctx.query.key;
    if (!key) {
      return { statusCode: 400, body: { error: 'Missing "key" query parameter' } };
    }
    const existed = store.del(key);
    return {
      statusCode: existed ? 200 : 404,
      body: existed ? { message: `Deleted '${key}'` } : { error: `Key '${key}' not found` }
    };
  }

  return { statusCode: 405, body: { error: `Method ${method} not allowed` } };
};
