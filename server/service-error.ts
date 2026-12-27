/**
 * A failure in a service we call. Its message is logged and sent to the browser,
 * so it must never include what a person typed or what the service answered.
 */
export class ServiceError extends Error {
  override name = 'ServiceError'
}
