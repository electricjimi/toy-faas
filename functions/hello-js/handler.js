module.exports = async function handler(ctx) {
  const name = ctx.query.name || 'World';
  return {
    statusCode: 200,
    body: { message: `Hello, ${name}!` }
  };
};
