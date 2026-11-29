# Deploying LocDrop to AWS

One command deploys everything with only the AWS CLI. For the course we deploy to **AWS Academy Learner Lab**; the same template works on a personal account.

## What gets created

| Piece | AWS service |
|---|---|
| Database | DynamoDB table `locdrop-prod` (on-demand), with a stream and TTL |
| HTTP API | API Gateway HTTP API + 11 Lambda functions (Node.js 22, arm64), rate-limited to 50 req/s |
| Live pop-ups | API Gateway WebSocket API + 3 Lambda functions, and `notify` triggered by the DynamoDB Stream |
| Web app | Amplify Hosting (`--website=amplify`, default in Learner Lab) or private S3 + CloudFront (`--website=cloudfront`, default otherwise) |
| Login secret | SSM Parameter Store `/locdrop/prod/jwt-secret`: random, created once by the deploy, never in git |

Everything is defined in [`backend/template.yaml`](../backend/template.yaml). At our usage it costs about $0/month.

## Learner Lab

`--learner-lab` uses region `us-east-1`, the lab's existing **`LabRole`** (Learner Lab can't create IAM roles) and Amplify (Learner Lab blocks CloudFront).

1. AWS Academy → Learner Lab → **Start Lab** → **AWS Details → AWS CLI: Show**.
2. Paste that `[default]` block into `~/.aws/credentials` (replacing the old one). Keys expire with each ~4-hour session.
3. Deploy and check:
   ```powershell
   npm run deploy -- --learner-lab
   npm run smoke:aws -- --learner-lab
   npm run smoke:live -- --aws
   ```
4. **Every new lab session**, even without redeploying: `npm run lab:wake -- --learner-lab`. While the lab is stopped, its account policy blocks the stream trigger behind live pop-ups and Lambda switches it off; starting the lab doesn't switch it back on. Pop-ups resume after 1–5 minutes of catch-up.

While the lab is stopped, the web page loads but every API call fails (500). Everything is deleted when the course ends.

## Personal account

1. Create an account and set a **Zero spend budget** (Budgets console).
2. Sign in: `aws configure set region <region> --profile locdrop`, then `aws login --profile locdrop`.
3. Deploy:
   ```powershell
   $env:AWS_PROFILE="locdrop"
   $env:AWS_EC2_METADATA_DISABLED="true"   # never use a VPN server's instance credentials
   $env:EXPECTED_ACCOUNT="<12-digit account id>"   # the deploy stops if signed in elsewhere
   npm run deploy
   npm run smoke:aws
   ```
   New accounts can't use CloudFront until AWS Support verifies them; use `--website=amplify` until then.

## Commands

```powershell
npm run deploy -- --backend        # only the API and Lambdas
npm run deploy -- --frontend       # only the web app
# add --learner-lab when deploying to Learner Lab
```

| Task | Command |
|---|---|
| Show the links | `type backend\.aws-build\outputs.json` |
| Errors from a function | `aws logs tail /aws/lambda/<function name> --since 15m --region <region>` |
| Why a deploy failed | `aws cloudformation describe-stack-events --stack-name locdrop-prod --region <region> --max-items 15` |
| Delete everything | `aws cloudformation delete-stack --stack-name locdrop-prod --region <region>`, then empty and delete the `locdrop-deploy-...` bucket |

Not deployed: the local Express server and the naive route used by the A-8 benchmark. The 📍 Dev location panel only exists in `npm run dev`.
