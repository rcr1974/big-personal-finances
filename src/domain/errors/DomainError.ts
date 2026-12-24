export abstract class DomainError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends DomainError {
  constructor(
    message: string,
    details?: Record<string, unknown>,
    code = "VALIDATION_ERROR",
  ) {
    super(code, message, details);
  }
}

export class NotFoundError extends DomainError {
  constructor(
    message: string,
    details?: Record<string, unknown>,
    code = "NOT_FOUND",
  ) {
    super(code, message, details);
  }
}

export class ZeroBalanceRequiredError extends DomainError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("ZERO_BALANCE_REQUIRED", message, details);
  }
}

export class HistoryExistsError extends DomainError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("HISTORY_EXISTS", message, details);
  }
}

export class ConflictError extends DomainError {
  constructor(
    message: string,
    details?: Record<string, unknown>,
    code = "CONFLICT",
  ) {
    super(code, message, details);
  }
}

export type ExternalMarketDataErrorCode =
  | "MARKET_DATA_NOT_FOUND"
  | "MARKET_DATA_RATE_LIMITED"
  | "MARKET_DATA_TIMEOUT"
  | "MARKET_DATA_UNAVAILABLE";

export type ExternalMarketDataHttpStatus = 404 | 429 | 502 | 504;

export class ExternalMarketDataError extends DomainError {
  readonly httpStatus: ExternalMarketDataHttpStatus;

  constructor(
    code: ExternalMarketDataErrorCode,
    message: string,
    httpStatus: ExternalMarketDataHttpStatus,
    details?: Record<string, unknown>,
  ) {
    super(code, message, details);
    this.httpStatus = httpStatus;
  }
}
