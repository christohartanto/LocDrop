import { randomInt } from "node:crypto";
import { z } from "zod";

export const GROUP_NAME_MAX = 40;
export const JOIN_CODE_LENGTH = 6;
// No look-alike characters (0/O, 1/I/L, 8/B).
export const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ2345679";

export const CreateGroupBody = z.object({
  name: z.string().trim().min(1, "must not be empty").max(GROUP_NAME_MAX, `at most ${GROUP_NAME_MAX} characters`),
});

export const JoinGroupBody = z.object({
  joinCode: z
    .string()
    .transform((s) => s.replace(/[\s-]/g, "").toUpperCase())
    .pipe(z.string().regex(new RegExp(`^[A-Z0-9]{${JOIN_CODE_LENGTH}}$`), `${JOIN_CODE_LENGTH} letters or numbers`)),
});

export function newJoinCode(): string {
  let code = "";
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  return code;
}
