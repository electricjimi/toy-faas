module.exports = async function handler(ctx) {
  const prefix = process.env.GREETING_PREFIX || 'Hello';
  const defaultName = process.env.DEFAULT_NAME || 'stranger';
  const footer = process.env.SECRET_FOOTER;

  const name = ctx.query.name || defaultName;

  const response = {
    message: `${prefix}, ${name}!`,
    config: {
      GREETING_PREFIX: prefix,
      DEFAULT_NAME: defaultName,
      SECRET_FOOTER: footer ? '(set)' : '(not set)',
    },
  };

  if (footer) {
    response.footer = footer;
  }

  return { statusCode: 200, body: response };
};
