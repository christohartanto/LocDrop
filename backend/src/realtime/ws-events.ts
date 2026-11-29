// aws-lambda's $connect type lacks queryStringParameters, so the shape is described here.

export interface WsEvent {
  requestContext: { connectionId: string; routeKey: string };
  queryStringParameters?: Record<string, string | undefined> | null;
  body?: string | null;
  isBase64Encoded?: boolean;
}

export interface WsResult {
  statusCode: number;
  body?: string;
}

export type WsHandler = (event: WsEvent) => Promise<WsResult>;
