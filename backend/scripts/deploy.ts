// One-command deploy with only the AWS CLI (CloudFormation runs the SAM transform). See docs/DEPLOY.md.
//   npm run deploy [-- --backend | --frontend] [--website=cloudfront|amplify|none] [--learner-lab]

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const learnerLab = process.argv.includes("--learner-lab");
const REGION = process.env.AWS_REGION ?? (learnerLab ? "us-east-1" : "ap-southeast-2");
const STAGE = "prod";
const STACK = `locdrop-${STAGE}`;
const JWT_PARAM = `/locdrop/${STAGE}/jwt-secret`;
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const frontendDir = path.resolve(backendDir, "..", "frontend");
const buildDir = path.join(backendDir, ".aws-build");

const args = process.argv.slice(2);
const websiteArg = args.find((a) => a.startsWith("--website="))?.split("=")[1];
const WEB_HOSTING = args.includes("--no-website") ? "none" : (websiteArg ?? (learnerLab ? "amplify" : "cloudfront"));
if (!["cloudfront", "amplify", "none"].includes(WEB_HOSTING)) {
  console.error(`✖ --website must be cloudfront, amplify or none (got "${WEB_HOSTING}")`);
  process.exit(1);
}
const doBackend = !args.includes("--frontend");
const doFrontend = !args.includes("--backend");

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function zipDirectory(dir: string, zipPath: string) {
  rmSync(zipPath, { force: true });
  const entries = readdirSync(dir);
  const res =
    process.platform === "win32"
      ? spawnSync(path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-a", "-c", "-f", zipPath, "-C", dir, ...entries], { encoding: "utf8" })
      : spawnSync("zip", ["-r", "-q", zipPath, ...entries], { cwd: dir, encoding: "utf8" });
  if (res.status !== 0 || !existsSync(zipPath)) throw new Error(`Could not zip the web app: ${res.stderr || res.error?.message}`);
}

const step = (msg: string) => console.log(`\n▶ ${msg}`);

// Never use instance-metadata credentials: behind a VPN running on AWS they'd be the VPN server's.
const AWS_ENV = { ...process.env, AWS_EC2_METADATA_DISABLED: "true" };

function aws(cmdArgs: string[], opts: { quiet?: boolean } = {}): string {
  const res = spawnSync("aws", [...cmdArgs, "--region", REGION], {
    env: AWS_ENV,
    encoding: "utf8",
    stdio: opts.quiet ? ["ignore", "pipe", "pipe"] : ["ignore", "pipe", "inherit"],
    maxBuffer: 50 * 1024 * 1024,
  });
  if (res.error) throw new Error(`Could not run the AWS CLI: ${res.error.message}`);
  if (res.status !== 0) throw new Error((res.stderr ?? "").trim() || `aws ${cmdArgs[0]} ${cmdArgs[1]} failed`);
  return res.stdout;
}

function npm(cmdArgs: string[], env: Record<string, string> = {}) {
  const res = spawnSync("npm", cmdArgs, { stdio: "inherit", shell: true, env: { ...process.env, ...env } });
  if (res.status !== 0) throw new Error(`npm ${cmdArgs.join(" ")} failed`);
}

function stackOutputs(): Record<string, string> {
  const out = JSON.parse(aws(["cloudformation", "describe-stacks", "--stack-name", STACK, "--output", "json"], { quiet: true }));
  const map: Record<string, string> = {};
  for (const o of out.Stacks[0].Outputs ?? []) map[o.OutputKey] = o.OutputValue;
  return map;
}

try {
  step(`Checking AWS credentials (region ${REGION})`);
  let account: string;
  try {
    const id = JSON.parse(aws(["sts", "get-caller-identity", "--output", "json"], { quiet: true }));
    account = id.Account;
    console.log(`  account ${account} as ${String(id.Arn).replace(/^arn:aws:/, "")}`);
    if (/InstanceRole|:assumed-role\/.*\/i-[0-9a-f]+$/.test(String(id.Arn))) {
      console.error("  ✖ These are a server's built-in credentials, not your sign-in. Run: aws login --profile locdrop");
      process.exit(1);
    }
    if (process.env.EXPECTED_ACCOUNT && process.env.EXPECTED_ACCOUNT !== account) {
      console.error(`  ✖ Expected account ${process.env.EXPECTED_ACCOUNT} but got ${account}. Stopping.`);
      process.exit(1);
    }
    // get-caller-identity works even with cancelled keys, so also try a real read.
    try {
      aws(["lambda", "list-functions", "--max-items", "1", "--output", "json"], { quiet: true });
    } catch (err) {
      const msg = String(err);
      if (msg.includes("voc-cancel-cred")) {
        console.error("  ✖ Your Learner Lab session has ended, so these keys no longer work.\n    Start Lab → AWS Details → AWS CLI: Show, paste the new [default] block into ~/.aws/credentials, then rerun.");
      } else {
        console.error(`  ✖ These credentials can't use Lambda here:\n    ${msg.split("\n").pop()}`);
      }
      process.exit(1);
    }
  } catch {
    console.error("  ✖ No valid AWS credentials. Sign in first:  aws login   (see docs/DEPLOY.md)");
    process.exit(1);
  }

  if (doBackend) {
    step(`Ensuring the login-token secret exists in SSM (${JWT_PARAM})`);
    try {
      aws(["ssm", "get-parameter", "--name", JWT_PARAM, "--output", "json"], { quiet: true });
      console.log("  already exists (kept as is, so existing logins stay valid)");
    } catch (err) {
      if (!String(err).includes("ParameterNotFound")) throw err;
      aws(
        ["ssm", "put-parameter", "--name", JWT_PARAM, "--type", "String", "--value", randomBytes(48).toString("base64url"),
          "--description", "LocDrop login-token (JWT) signing secret"],
        { quiet: true },
      );
      console.log("  created a new random secret");
    }

    step("Bundling Lambda functions");
    npm(["run", "build:lambdas"]);

    const artifacts = `locdrop-deploy-${account}-${REGION}`;
    step(`Ensuring the deployment-package bucket exists (${artifacts})`);
    try {
      aws(["s3api", "head-bucket", "--bucket", artifacts], { quiet: true });
      console.log("  already exists");
    } catch {
      // us-east-1 is S3's default region and rejects an explicit LocationConstraint
      const where = REGION === "us-east-1" ? [] : ["--create-bucket-configuration", `LocationConstraint=${REGION}`];
      aws(["s3api", "create-bucket", "--bucket", artifacts, ...where], { quiet: true });
      aws(["s3api", "put-public-access-block", "--bucket", artifacts, "--public-access-block-configuration",
        "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"], { quiet: true });
      console.log("  created");
    }

    step("Uploading Lambda packages");
    mkdirSync(buildDir, { recursive: true });
    let templateFile = path.join(backendDir, "template.yaml");
    if (learnerLab) {
      // Learner Lab can't create IAM roles: use the lab's LabRole and drop per-function Policies.
      const original = readFileSync(templateFile, "utf8");
      const roleLine = '      Role: !Sub "arn:${AWS::Partition}:iam::${AWS::AccountId}:role/LabRole"';
      const lab = original
        .split(/\r?\n/)
        .filter((line) => !/^ {6}Policies:/.test(line))
        .flatMap((line) => (/^ {6}CodeUri: \.aws-build\//.test(line) ? [line.replace("CodeUri: .aws-build/", "CodeUri: ./"), roleLine] : [line]))
        .join("\n");
      const functions = (original.match(/^ {6}CodeUri: \.aws-build\//gm) ?? []).length;
      const roles = (lab.match(/role\/LabRole/g) ?? []).length;
      if (functions === 0 || roles !== functions || /^ {6}Policies:/m.test(lab)) {
        throw new Error(`Learner Lab template rewrite failed (${functions} functions, ${roles} LabRole lines)`);
      }
      templateFile = path.join(buildDir, "template.learner-lab.yaml");
      writeFileSync(templateFile, lab);
      console.log(`  Learner Lab: ${roles} functions use LabRole (no new IAM roles)`);
    }
    aws(["cloudformation", "package", "--template-file", templateFile,
      "--s3-bucket", artifacts, "--s3-prefix", STACK, "--output-template-file", path.join(buildDir, "packaged.yaml")], { quiet: true });

    // A failed first deploy leaves a ROLLBACK_COMPLETE stack that can't be updated: remove it.
    let status = "";
    try {
      status = aws(["cloudformation", "describe-stacks", "--stack-name", STACK, "--query", "Stacks[0].StackStatus", "--output", "text"], { quiet: true }).trim();
    } catch {
      /* stack doesn't exist yet */
    }
    if (status === "ROLLBACK_COMPLETE") {
      step(`Removing the empty stack left by a failed first deploy (${STACK})`);
      aws(["cloudformation", "delete-stack", "--stack-name", STACK], { quiet: true });
      aws(["cloudformation", "wait", "stack-delete-complete", "--stack-name", STACK], { quiet: true });
      console.log("  removed");
    }

    step(`Deploying stack ${STACK} (web app hosting: ${WEB_HOSTING}) (first time takes ~5–10 min)`);
    const deploy = spawnSync("aws", ["cloudformation", "deploy", "--template-file", path.join(buildDir, "packaged.yaml"),
      "--stack-name", STACK, "--capabilities", "CAPABILITY_IAM", "CAPABILITY_AUTO_EXPAND",
      "--parameter-overrides", `Stage=${STAGE}`, `WebHosting=${WEB_HOSTING}`,
      "--no-fail-on-empty-changeset", "--region", REGION], { stdio: "inherit", env: AWS_ENV });
    if (deploy.status !== 0) {
      console.error(`\n  ✖ Stack deploy failed. See why with:\n    aws cloudformation describe-stack-events --stack-name ${STACK} --region ${REGION} --max-items 15`);
      process.exit(1);
    }
  }

  const outputs = stackOutputs();
  writeFileSync(path.join(buildDir, "outputs.json"), JSON.stringify(outputs, null, 2) + "\n");

  // A stopped Learner Lab switches off the pop-ups trigger (see lab-wake.ts).
  if (outputs.WsUrl) {
    step("Checking the live pop-ups trigger");
    const wake = spawnSync("npx", ["tsx", "scripts/lab-wake.ts", ...(learnerLab ? ["--learner-lab"] : [])], {
      cwd: backendDir,
      stdio: "inherit",
      shell: true,
      env: AWS_ENV,
    });
    if (wake.status !== 0) console.warn("  ⚠ Couldn't check it; run npm run lab:wake later.");
  }

  const hosting = outputs.WebHosting ?? (outputs.WebBucketName ? "cloudfront" : "none");
  if (doFrontend && hosting === "none") {
    console.log("\n  (This stack has no web app hosting (--website=none). Skipping the web app upload.)");
  }

  let dist = "";
  if (doFrontend && hosting !== "none") {
    step(`Building the web app for ${outputs.ApiUrl}`);
    npm(["run", "build", "--prefix", frontendDir], { VITE_API_URL: outputs.ApiUrl, VITE_WS_URL: outputs.WsUrl ?? "" });
    dist = path.join(frontendDir, "dist");
    if (!existsSync(path.join(dist, "index.html"))) throw new Error("frontend build produced no dist/index.html");
  }

  if (doFrontend && hosting === "amplify") {
    const appId = outputs.AmplifyAppId;
    step(`Uploading the web app to AWS Amplify (app ${appId}, branch main)`);
    const zipPath = path.join(buildDir, "web.zip");
    zipDirectory(dist, zipPath);
    const deployment = JSON.parse(
      aws(["amplify", "create-deployment", "--app-id", appId, "--branch-name", "main", "--output", "json"], { quiet: true }),
    ) as { jobId: string; zipUploadUrl: string };
    const zip = readFileSync(zipPath);
    for (let attempt = 1; ; attempt++) {
      try {
        const put = await fetch(deployment.zipUploadUrl, { method: "PUT", body: zip });
        if (!put.ok) throw new Error(`upload failed with HTTP ${put.status}`);
        break;
      } catch (err) {
        if (attempt >= 4) throw err;
        console.log(`  upload attempt ${attempt} failed (${err instanceof Error ? err.message : err}); retrying…`);
        await sleep(3000 * attempt);
      }
    }
    console.log(`  uploaded ${(zip.length / 1024).toFixed(0)} KB`);
    aws(["amplify", "start-deployment", "--app-id", appId, "--branch-name", "main", "--job-id", deployment.jobId], { quiet: true });

    step("Waiting for Amplify to publish it");
    let status = "PENDING";
    for (let waited = 0; waited < 300_000; waited += 3000) {
      const job = JSON.parse(
        aws(["amplify", "get-job", "--app-id", appId, "--branch-name", "main", "--job-id", deployment.jobId, "--output", "json"], { quiet: true }),
      );
      status = job.job?.summary?.status ?? "UNKNOWN";
      if (["SUCCEED", "FAILED", "CANCELLED"].includes(status)) break;
      await sleep(3000);
    }
    if (status !== "SUCCEED") throw new Error(`Amplify deployment ended with status ${status} (see the Amplify console)`);
    console.log("  published");
  }

  if (doFrontend && hosting === "cloudfront") {
    step(`Uploading the web app to s3://${outputs.WebBucketName}`);
    // Hashed assets cache for a year; index.html is always re-checked so new deploys show up.
    aws(["s3", "sync", dist, `s3://${outputs.WebBucketName}`, "--delete", "--exclude", "index.html",
      "--cache-control", "public,max-age=31536000,immutable"], { quiet: true });
    aws(["s3", "cp", path.join(dist, "index.html"), `s3://${outputs.WebBucketName}/index.html`,
      "--cache-control", "no-cache", "--content-type", "text/html; charset=utf-8"], { quiet: true });

    step("Refreshing CloudFront");
    aws(["cloudfront", "create-invalidation", "--distribution-id", outputs.DistributionId, "--paths", "/*", "--output", "json"], { quiet: true });
  }

  console.log(
    `\n✔ Deployed.\n  Web app: ${outputs.WebUrl ?? "(none: deployed with --website=none)"}${outputs.WebUrl ? `  (hosted with ${hosting})` : ""}` +
      `\n  API:     ${outputs.ApiUrl}\n  Live:    ${outputs.WsUrl ?? "(no WebSocket API)"}\n  (saved to backend/.aws-build/outputs.json)`,
  );
  console.log(`  Check it: npm run smoke:aws`);
} catch (err) {
  console.error(`\n✖ ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
