// Runs smoke.ts against the deployed API, with the login-token secret from SSM (never printed).

import { spawnSync } from "node:child_process";

const learnerLab = process.argv.includes("--learner-lab");
const REGION = process.env.AWS_REGION ?? (learnerLab ? "us-east-1" : "ap-southeast-2");
const STACK = "locdrop-prod";

function aws(args: string[]): string {
  const r = spawnSync("aws", [...args, "--region", REGION, "--output", "text"], {
    encoding: "utf8",
    env: { ...process.env, AWS_EC2_METADATA_DISABLED: "true" },
  });
  if (r.status !== 0) {
    console.error(`✖ ${r.stderr.trim() || "AWS CLI failed"}\n  (Signed in? Run: aws login)`);
    process.exit(1);
  }
  return r.stdout.trim();
}

const apiUrl = aws(["cloudformation", "describe-stacks", "--stack-name", STACK, "--query", "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue"]);
const secret = aws(["ssm", "get-parameter", "--name", "/locdrop/prod/jwt-secret", "--query", "Parameter.Value"]);

const res = spawnSync("npx", ["tsx", "scripts/smoke.ts"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, API_URL: apiUrl, JWT_SECRET: secret },
});
process.exit(res.status ?? 1);
