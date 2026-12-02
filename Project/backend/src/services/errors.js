class BusinessError extends Error {
  constructor(message) {
    super(message);
    this.code = 'BUSINESS_RULE_VIOLATION';
    this.status = 422;
  }
}

class NotFoundError extends Error {
  constructor(message = 'Not found') {
    super(message);
    this.code = 'NOT_FOUND';
    this.status = 404;
  }
}

class ConflictError extends Error {
  constructor(message = 'Conflicting request, please retry') {
    super(message);
    this.code = 'CONFLICT';
    this.status = 409;
  }
}

class UnauthorizedError extends Error {
  constructor(message = 'Invalid credentials') {
    super(message);
    this.code = 'UNAUTHENTICATED';
    this.status = 401;
  }
}

module.exports = { BusinessError, NotFoundError, ConflictError, UnauthorizedError };
