// API Gateway may skip $disconnect, so connection items also expire via DynamoDB TTL.

import { deleteConnection } from "./connections";
import type { WsHandler } from "./ws-events";

export const handler: WsHandler = async (event) => {
  await deleteConnection(event.requestContext.connectionId);
  return { statusCode: 200 };
};
