import { timingSafeEqual } from "node:crypto";

export function isValidArdWorkerAuthorization(
  authorization: string | null,
): boolean {
  const secret = process.env.ARD_WORKER_SECRET;

  if (!secret || secret.length < 32 || !authorization) {
    return false;
  }

  if (!authorization.startsWith("Bearer ")) {
    return false;
  }

  const supplied = authorization.slice(7);
  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);

  return (
    suppliedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(suppliedBuffer, expectedBuffer)
  );
}
