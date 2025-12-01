#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export interface GitHubDeploymentRoleProps extends cdk.StackProps {
  /**
   * GitHub organization name
   */
  readonly githubOrg: string;

  /**
   * GitHub repository name
   */
  readonly githubRepo: string;

  /**
   * Optional: Branch or tag filter (e.g., 'main', 'refs/heads/main')
   * If not specified, all branches can assume the role
   */
  readonly githubBranch?: string;

  /**
   * Optional: Custom role name
   * @default 'GitHubActionsDeploymentRole'
   */
  readonly roleName?: string;

  /**
   * Optional: Maximum session duration in seconds
   * @default 3600 (1 hour)
   */
  readonly maxSessionDuration?: cdk.Duration;
}

export class GitHubDeploymentRoleStack extends cdk.Stack {
  public readonly role: iam.Role;
  public readonly roleArn: string;

  constructor(scope: Construct, id: string, props: GitHubDeploymentRoleProps) {
    super(scope, id, props);

    // Create or reference the GitHub OIDC provider
    // https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws
    const githubProvider = new iam.OpenIdConnectProvider(this, 'GitHubOIDCProvider', {
      url: 'https://token.actions.githubusercontent.com',
      clientIds: ['sts.amazonaws.com'],
    });

    // Build the subject claim for the trust policy
    let subjectClaim = `repo:${props.githubOrg}/${props.githubRepo}`;
    if (props.githubBranch) {
      subjectClaim += `:ref:${props.githubBranch}`;
    } else {
      subjectClaim += ':*';
    }

    // Create the IAM role that GitHub Actions will assume
    this.role = new iam.Role(this, 'GitHubActionsRole', {
      roleName: props.roleName || 'GitHubActionsDeploymentRole',
      assumedBy: new iam.WebIdentityPrincipal(
        githubProvider.openIdConnectProviderArn,
        {
          StringEquals: {
            'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          },
          StringLike: {
            'token.actions.githubusercontent.com:sub': subjectClaim,
          },
        }
      ),
      maxSessionDuration: props.maxSessionDuration || cdk.Duration.hours(1),
      description: `Deployment role for GitHub Actions from ${props.githubOrg}/${props.githubRepo}`,
    });

    // Add a managed policy for basic deployments (can be customized)
    // This gives read-only access by default - customize based on your needs
    this.role.addManagedPolicy(
      iam.ManagedPolicy.fromAwsManagedPolicyName('ReadOnlyAccess')
    );

    this.createIAMPolicyStatements(this.role)

    this.role.addToPolicy(new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: [
        's3:*',
        'cloudformation:*',
        'lambda:*',
        'apigateway:*',
        'cloudfront:*',
        'wafv2:*'
      ],
      resources: ['*'],
    }));

    this.roleArn = this.role.roleArn;

    // Output the role ARN
    new cdk.CfnOutput(this, 'RoleArn', {
      value: this.roleArn,
      description: 'ARN of the GitHub Actions deployment role',
      exportName: `${this.stackName}-RoleArn`,
    });

    // Output the role name
    new cdk.CfnOutput(this, 'RoleName', {
      value: this.role.roleName,
      description: 'Name of the GitHub Actions deployment role',
    });

    // Output usage instructions
    new cdk.CfnOutput(this, 'GitHubWorkflowUsage', {
      value: JSON.stringify({
        'aws-actions/configure-aws-credentials': {
          'role-to-assume': this.roleArn,
          'aws-region': this.region,
        },
      }),
      description: 'Add this to your GitHub workflow',
    });
  }

  private createIAMPolicyStatements(role: iam.Role): void {
      role.addToPolicy(new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'iam:GetRole',
          'iam:PassRole',
          'iam:CreateRole',
          'iam:AttachRolePolicy',
          'iam:DetachRolePolicy',
          'iam:PutRolePolicy',
          'iam:UpdateAssumeRolePolicy'
        ],
        resources: [
          `arn:aws:iam::${this.account}:role/cdk-*`,
          `arn:aws:iam::${this.account}:role/CDKToolkit-*`,
          `arn:aws:iam::${this.account}:role/CDKToolkit`,
        ],
      }))
  }
}

// Example usage in app
const app = new cdk.App();

new GitHubDeploymentRoleStack(app, 'GitHubDeploymentRoleStack', {
  // REQUIRED: Set your GitHub organization and repository
  githubOrg: process.env.GITHUB_ORG || 'your-github-org',
  githubRepo: process.env.GITHUB_REPO || 'your-repo-name',
  
  // OPTIONAL: Restrict to specific branch
  // githubBranch: 'refs/heads/main',
  
  // OPTIONAL: Custom role name
  // roleName: 'MyCustomDeploymentRole',
  
  // OPTIONAL: AWS environment
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
});

app.synth();

