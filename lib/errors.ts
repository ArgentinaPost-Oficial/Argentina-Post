export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function fail(status: number, message: string): never {
  throw new HttpError(status, message);
}
export function check(
  condition: unknown,
  status: number,
  message: string,
): asserts condition {
  if (!condition) fail(status, message);
}
