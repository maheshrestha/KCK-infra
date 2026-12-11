import * as cdk from "aws-cdk-lib/core";
import { Construct } from "constructs";
import { CognitoStack } from "./stacks/cognito.stack";
import { NetworkStack } from "./stacks/network.stack";
import { EcsClusterStack } from "./stacks/ecs-cluster.stack";
import { DatabaseStack } from "./stacks/database.stack";
import { EcsServiceStack } from "./stacks/ecs-service.stack";
interface BackendInfraStackProps extends cdk.StackProps {
  envName: string;
}
export class KckInfraStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: BackendInfraStackProps) {
    super(scope, id, props);

    const envName = props?.envName || "dev";

    // 1. Create the Cognito User Pool
    const cognitoStack = new CognitoStack(this, "CognitoStack");

    const vpcStack = new NetworkStack(this, "NetworkStack");

    const clusterStack = new EcsClusterStack(this, "EcsClusterStack", {
      vpc: vpcStack.vpc,
      envName,
    });

    const dbStack = new DatabaseStack(this, "DatabaseStack", {
      vpc: vpcStack.vpc,
      ags: clusterStack.autoScalingGroup,
    });

    const dbUsername = dbStack.db
      .secret!.secretValueFromJson("username")
      .unsafeUnwrap();
    const dbPassword = dbStack.db
      .secret!.secretValueFromJson("password")
      .unsafeUnwrap();
    const dbInstanceEndpointAddress = dbStack.db.dbInstanceEndpointAddress;
    const dbInstanceEndpointPort = dbStack.db.dbInstanceEndpointPort;
    const ecsServiceStack = new EcsServiceStack(this, "EcsServiceStack", {
      db: dbStack.db,
      envName,
      cluster: clusterStack.cluster,
      AsgCapacityProvider: clusterStack.capacityProvider,
      environment: {
        NODE_ENV: "production",
        PORT: "3000",
        DATABASE_URL: `postgresql://${dbUsername}:${dbPassword}@${dbInstanceEndpointAddress}:${dbInstanceEndpointPort}/kitchen_coordination?sslmode=verify-full`,
        SQS_QUEUE_URL: "<SQS_QUEUE_URL>", // Replace with your SQS queue URL
        COGNITO_USER_POOL_ID: cognitoStack.userPool.userPoolId,
        COGNITO_CLIENT_ID: cognitoStack.userPoolClient.userPoolClientId,
      },
    });

    new cdk.CfnOutput(this, "EcsServiceName", {
      value: ecsServiceStack.ecsService.serviceName,
    });
    new cdk.CfnOutput(this, "EcrRepoUri", {
      value: ecsServiceStack.ecrRepository.repositoryUri,
    });

    new cdk.CfnOutput(this, "DbEndpoint", {
      value: dbStack.db.dbInstanceEndpointAddress,
    });

    new cdk.CfnOutput(this, "EcsClusterName", {
      value: clusterStack.cluster.clusterName,
    });
  }
}
