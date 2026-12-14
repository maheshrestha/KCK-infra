import * as cdk from "aws-cdk-lib/core";
import { Construct } from "constructs";
import * as cognito from "aws-cdk-lib/aws-cognito";

export class Cognito extends Construct {
  public readonly userPool: cognito.UserPool;
  public readonly userPoolClient: cognito.UserPoolClient;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id);
    // 1. Create the Cognito User Pool
    this.userPool = new cognito.UserPool(this, `${id}-user-pool`, {
      userPoolName: `${id}-user-pool`,
      selfSignUpEnabled: true, // Allows users to sign up themselves
      signInAliases: {
        email: true, // Users sign in with their email address
        username: false,
      },
      autoVerify: {
        email: false, // Automatically send a verification email
      },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: cdk.RemovalPolicy.DESTROY, // Change to RETAIN for production
    });

    this.userPoolClient = new cognito.UserPoolClient(
      this,
      `${id}-user-pool-client`,
      {
        userPool: this.userPool,
        userPoolClientName: `${id}-app-client`,
        authFlows: {
          userPassword: true, // Enables standard username/password auth
        },
      },
    );

    // Output the resource IDs to use in your frontend configuration
    new cdk.CfnOutput(this, `${id}-User-Pool-Id`, {
      value: this.userPool.userPoolId,
    });

    new cdk.CfnOutput(this, `${id}-User-Pool-Client-Id`, {
      value: this.userPoolClient.userPoolClientId,
    });
  }
}
