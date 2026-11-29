// Handler → Lambda mapping. Must match template.yaml and src/local/routes.ts (build-lambdas checks).

export interface HttpLambdaSpec {
  kind?: "http";
  name: string;
  entry: string;
  method: "GET" | "POST" | "DELETE";
  path: string;
}

export interface OtherLambdaSpec {
  kind: "ws" | "stream";
  name: string;
  entry: string;
  route?: string;
}

export type LambdaSpec = HttpLambdaSpec | OtherLambdaSpec;
export const isHttp = (l: LambdaSpec): l is HttpLambdaSpec => l.kind === undefined || l.kind === "http";

export const lambdas: LambdaSpec[] = [
  { name: "RegisterFn", entry: "src/auth/register.ts", method: "POST", path: "/auth/register" },
  { name: "LoginFn", entry: "src/auth/login.ts", method: "POST", path: "/auth/login" },
  { name: "MeFn", entry: "src/auth/me.ts", method: "GET", path: "/me" },
  { name: "GroupsCreateFn", entry: "src/groups/create.ts", method: "POST", path: "/groups" },
  { name: "GroupsJoinFn", entry: "src/groups/join.ts", method: "POST", path: "/groups/join" },
  { name: "GroupsListFn", entry: "src/groups/list.ts", method: "GET", path: "/groups" },
  { name: "NotesCreateFn", entry: "src/notes-write/create.ts", method: "POST", path: "/notes" },
  { name: "NotesMineFn", entry: "src/notes-write/mine.ts", method: "GET", path: "/notes/mine" },
  { name: "NotesNearbyFn", entry: "src/notes-read/nearby.ts", method: "GET", path: "/notes/nearby" },
  { name: "NotesOpenFn", entry: "src/notes-read/open.ts", method: "POST", path: "/notes/{id}/open" },
  { name: "NotesRecallFn", entry: "src/notes-lifecycle/recall.ts", method: "DELETE", path: "/notes/{id}" },
  { kind: "ws", name: "WsConnectFn", entry: "src/realtime/connect.ts", route: "$connect" },
  { kind: "ws", name: "WsDisconnectFn", entry: "src/realtime/disconnect.ts", route: "$disconnect" },
  { kind: "ws", name: "WsLocationFn", entry: "src/realtime/location.ts", route: "location" },
  { kind: "stream", name: "NotifyFn", entry: "src/realtime/notify.ts" },
];
