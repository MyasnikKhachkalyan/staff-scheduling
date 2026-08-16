export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
    readonly data?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export const badRequest = (code: string, message: string, fields?: Record<string, string>) =>
  new ApiError(400, code, message, fields)

export const unauthorized = (message = 'Sign in to continue') =>
  new ApiError(401, 'unauthorized', message)

export const forbidden = (message = 'You do not have access to that') =>
  new ApiError(403, 'forbidden', message)

export const notFound = (message = 'Not found') => new ApiError(404, 'not_found', message)

export const conflict = (code: string, message: string, data?: unknown) =>
  new ApiError(409, code, message, undefined, data)

export const unprocessable = (code: string, message: string, data?: unknown) =>
  new ApiError(422, code, message, undefined, data)
