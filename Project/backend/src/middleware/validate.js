// schema: a zod schema. source: which part of req to validate ('body' | 'query' | 'params').
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const message = result.error.issues.map((i) => i.message).join('; ');
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message } });
    }
    req[source] = result.data;
    next();
  };
}

module.exports = { validate };
