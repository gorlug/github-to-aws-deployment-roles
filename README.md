# GitHub to AWS Deployment Roles

An AWS CDK project that creates a deployment role for AWS that can be used by GitHub Actions. This allows GitHub Actions workflows to authenticate with AWS using OpenID Connect (OIDC) without storing long-lived AWS credentials.

## Features

- 🔐 **Secure Authentication**: Uses GitHub OIDC provider for secure, temporary credentials
- 🎯 **Repository-Scoped**: Restricts access to specific GitHub organizations and repositories
- 🌿 **Branch Filtering**: Optional branch restrictions for additional security
- ⚙️ **Configurable Permissions**: Easy to customize IAM policies for your deployment needs
- 📤 **CloudFormation Outputs**: Automatically outputs role ARN and usage instructions

## Prerequisites

- Node.js (v14 or later)
- AWS CLI configured with administrator access
- AWS CDK CLI (installed as dev dependency)
- An AWS account
- A GitHub repository

## Installation

1. Clone this repository:
```bash
git clone <repository-url>
cd github-to-aws-deployment-roles
```

2. Install dependencies:
```bash
npm install
```

3. Bootstrap your AWS environment (if you haven't already):
```bash
npm run bootstrap
```

## Configuration

Before deploying, you need to configure your GitHub organization and repository. You can do this in two ways:

### Option 1: Environment Variables

Set environment variables before running deploy:

```bash
export GITHUB_ORG="your-github-org"
export GITHUB_REPO="your-repo-name"
npm run deploy
```

### Option 2: Edit the Code

Modify the values in `src/index.ts` (lines 139-140):

```typescript
new GitHubDeploymentRoleStack(app, 'GitHubDeploymentRoleStack', {
  githubOrg: 'your-github-org',  // Change this
  githubRepo: 'your-repo-name',   // Change this
  
  // Optional: Restrict to specific branch
  // githubBranch: 'refs/heads/main',
  
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
});
```

## Deployment

### 1. Synthesize the CloudFormation template

```bash
npm run synth
```

This will compile TypeScript and generate the CloudFormation template to verify everything is correct.

### 2. Deploy to AWS

```bash
npm run deploy
```

This will:
- Build the TypeScript code
- Create the GitHub OIDC provider in IAM
- Create an IAM role that GitHub Actions can assume
- Output the role ARN and usage instructions

### 3. Note the outputs

After deployment, you'll see outputs like:
```
Outputs:
GitHubDeploymentRoleStack.RoleArn = arn:aws:iam::123456789012:role/GitHubActionsDeploymentRole
GitHubDeploymentRoleStack.RoleName = GitHubActionsDeploymentRole
```

Save the Role ARN - you'll need it for your GitHub Actions workflow.

## Customizing Permissions

By default, the role has `ReadOnlyAccess`. To add deployment permissions:

1. Edit `src/index.ts` around line 85-103
2. Uncomment and modify the example policy statements:

```typescript
// Example: Allow S3 deployments
this.role.addToPolicy(new iam.PolicyStatement({
  effect: iam.Effect.ALLOW,
  actions: [
    's3:PutObject',
    's3:GetObject',
    's3:DeleteObject',
  ],
  resources: ['arn:aws:s3:::my-deployment-bucket/*'],
}));

// Example: Allow Lambda and CloudFormation deployments
this.role.addToPolicy(new iam.PolicyStatement({
  effect: iam.Effect.ALLOW,
  actions: [
    'cloudformation:*',
    'lambda:*',
    'apigateway:*',
  ],
  resources: ['*'],
}));
```

3. Redeploy:
```bash
npm run deploy
```

## Using in GitHub Actions

Add this to your GitHub Actions workflow (`.github/workflows/deploy.yml`):

```yaml
name: Deploy to AWS

on:
  push:
    branches: [ main ]

permissions:
  id-token: write   # Required for OIDC
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789012:role/GitHubActionsDeploymentRole
          aws-region: us-east-1

      - name: Verify AWS identity
        run: aws sts get-caller-identity

      - name: Deploy your application
        run: |
          # Your deployment commands here
          echo "Deploying..."
```

**Important**: Replace the `role-to-assume` ARN with the actual ARN from your CloudFormation outputs.

## Security Best Practices

1. **Branch Restrictions**: Enable branch filtering to restrict which branches can assume the role:
   ```typescript
   githubBranch: 'refs/heads/main',
   ```

2. **Least Privilege**: Only grant the minimum permissions needed for deployment

3. **Multiple Roles**: Consider creating separate roles for different environments (dev, staging, prod)

4. **Monitor Usage**: Enable CloudTrail logging to monitor role usage

## Clean Up

To remove all resources:

```bash
npm run destroy
```

## Project Structure

```
├── src/
│   └── index.ts              # CDK stack definition
├── package.json              # Dependencies and scripts
├── tsconfig.json            # TypeScript configuration
├── cdk.json                 # CDK configuration (auto-generated)
└── README.md               # This file
```

## Scripts

- `npm run build` - Compile TypeScript to JavaScript
- `npm run synth` - Build and synthesize CloudFormation template
- `npm run deploy` - Build and deploy to AWS
- `npm run destroy` - Delete the CloudFormation stack
- `npm run bootstrap` - Bootstrap CDK in your AWS account

## Troubleshooting

### Error: "No assume role policy defined"
Make sure you've set the `GITHUB_ORG` and `GITHUB_REPO` environment variables or updated the values in `src/index.ts`.

### Error: "User is not authorized to perform: iam:CreateOpenIDConnectProvider"
You need administrator permissions or at least IAM permissions to create OIDC providers and roles.

### GitHub Actions error: "Not authorized to perform sts:AssumeRoleWithWebIdentity"
1. Verify the role ARN in your workflow is correct
2. Check that `permissions: id-token: write` is set in your workflow
3. Verify your GitHub org/repo match what's configured in the stack
4. If using branch filtering, ensure the branch name matches exactly

## Additional Resources

- [GitHub Actions OIDC Documentation](https://docs.github.com/en/actions/deployment/security-hardening-your-deployments/configuring-openid-connect-in-amazon-web-services)
- [AWS CDK Documentation](https://docs.aws.amazon.com/cdk/v2/guide/home.html)
- [AWS IAM OIDC Identity Providers](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_create_oidc.html)

## License

MIT
