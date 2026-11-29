// The local dev server and the tests swap in their own sender.

import {
  ApiGatewayManagementApiClient,
  GoneException,
  PostToConnectionCommand,
} from "@aws-sdk/client-apigatewaymanagementapi";
import { config } from "../shared/config";

export type SendResult = "sent" | "gone";
export type Sender = (connectionId: string, message: unknown) => Promise<SendResult>;

let client: ApiGatewayManagementApiClient | null = null;

const awsSender: Sender = async (connectionId, message) => {
  if (!config.wsEndpoint) throw new Error("WS_ENDPOINT is not set");
  client ??= new ApiGatewayManagementApiClient({ endpoint: config.wsEndpoint, region: config.region });
  try {
    await client.send(
      new PostToConnectionCommand({ ConnectionId: connectionId, Data: Buffer.from(JSON.stringify(message)) }),
    );
    return "sent";
  } catch (err) {
    if (err instanceof GoneException || (err as { name?: string })?.name === "GoneException") return "gone";
    throw err;
  }
};

let sender: Sender = awsSender;

export function setSender(s: Sender | null): void {
  sender = s ?? awsSender;
}

export function send(connectionId: string, message: unknown): Promise<SendResult> {
  return sender(connectionId, message);
}
