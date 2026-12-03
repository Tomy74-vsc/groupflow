import { handleRetry } from "../../../../lib/notifications/retry";

export async function POST(request: Request) {
  return handleRetry(request);
}
