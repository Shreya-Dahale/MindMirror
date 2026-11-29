class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Thrown by placeholder services that a teammate still has to write.
class NotImplementedError extends ApiError {
  constructor(feature) {
    super(501, 'NOT_IMPLEMENTED', `${feature} is not implemented yet.`);
  }
}

module.exports = { ApiError, NotImplementedError };
