// The only code that changes activeNoteCount (besides the A-8 naive benchmark).
// Returns transaction items so callers can combine them with a note write.

import { config } from "../shared/config";
import type { TransactItem } from "../shared/db";
import { userKey } from "../shared/keys";

export function reserveSlot(username: string): TransactItem {
  return {
    Update: {
      TableName: config.tableName,
      Key: userKey(username),
      UpdateExpression: "ADD activeNoteCount :one",
      ConditionExpression: "attribute_exists(PK) AND activeNoteCount < :max",
      ExpressionAttributeValues: { ":one": 1, ":max": config.maxActiveNotes },
    },
  };
}

export function releaseSlot(username: string): TransactItem {
  return {
    Update: {
      TableName: config.tableName,
      Key: userKey(username),
      UpdateExpression: "ADD activeNoteCount :minusOne",
      ConditionExpression: "attribute_exists(PK) AND activeNoteCount > :zero",
      ExpressionAttributeValues: { ":minusOne": -1, ":zero": 0 },
    },
  };
}
