// Benchmark only (A-8), never deployed: an intentionally unsafe read-then-write slot check.
// Concurrent requests read the same old count, all pass, and overwrite each other's update.

import { GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { withAuth } from "../shared/auth";
import { config } from "../shared/config";
import { ddb, sleep } from "../shared/db";
import { HttpError, json, parseBody } from "../shared/http";
import { userKey } from "../shared/keys";
import { toMyNote, type UserItem } from "../shared/model";
import { buildNote, CreateNoteBody } from "./validation";

export const handler = withAuth(async (event, auth) => {
  const input = parseBody(event, CreateNoteBody);

  const res = await ddb.send(
    new GetCommand({ TableName: config.tableName, Key: userKey(auth.username), ConsistentRead: true }),
  );
  const user = res.Item as UserItem | undefined;
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Account not found");
  const count = user.activeNoteCount;

  if (count >= config.maxActiveNotes) {
    throw new HttpError(409, "NOTE_LIMIT_REACHED", `You already have ${config.maxActiveNotes} active notes`);
  }
  if (config.naiveDelayMs > 0) await sleep(config.naiveDelayMs);

  const note = buildNote(auth.username, input);
  await ddb.send(new PutCommand({ TableName: config.tableName, Item: note }));

  await ddb.send(
    new UpdateCommand({
      TableName: config.tableName,
      Key: userKey(auth.username),
      UpdateExpression: "SET activeNoteCount = :next",
      ExpressionAttributeValues: { ":next": count + 1 },
    }),
  );

  return json(201, toMyNote(note));
});
