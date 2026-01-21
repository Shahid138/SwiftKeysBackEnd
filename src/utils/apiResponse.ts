export function success<T>(data: T, message = "Success") {
  return {
    success: true,
    message,
    data,
  };
}

export function failure(message: string, statusCode = 500) {
  return {
    success: false,
    message,
    statusCode,
  };
}