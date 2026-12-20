const { ZodError } = require('zod');

/**
 * Express middleware factory to validate req[source] against a Zod schema.
 * @param {import('zod').ZodTypeAny} schema
 * @param {'body' | 'query' | 'params'} [source='body']
 * @returns {import('express').RequestHandler}
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    try {
      const parsed = schema.parse(req[source] ?? {});
      req[source] = parsed;
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const issues = err.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message
        }));
        return res.status(400).json({
          success: false,
          message: issues[0]?.message || 'Invalid request payload',
          errors: issues
        });
      }
      next(err);
    }
  };
}

module.exports = { validate };
