import { z } from "zod";

// bcrypt only uses the first 72 bytes of a password.
export const AuthBody = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}$/, "3–20 characters: lowercase letters, numbers or _"),
  password: z.string().min(8, "at least 8 characters").max(72, "at most 72 characters"),
});

export const LoginBody = z.object({
  username: z.string().trim().toLowerCase().min(1).max(100),
  password: z.string().min(1).max(200),
});
