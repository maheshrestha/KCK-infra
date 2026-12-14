import * as cdk from "aws-cdk-lib/core";
import { Construct } from "constructs";
import { Cognito } from "./stacks/cognito.stack";
import { Network } from "./stacks/network.stack";
import { EcsCluster } from "./stacks/ecs-cluster.stack";
import { Database } from "./stacks/database.stack";
import { EcsService } from "./stacks/ecs-service.stack";
interface BackendInfraStackProps extends cdk.StackProps {
  envName: string;
}
export class KckInfraStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: BackendInfraStackProps) {
    super(scope, id, props);

    const envName = props?.envName || "dev";

    // 1. Create the Cognito User Pool
    const cognitoStack = new Cognito(this, `${id}-Cognito`);

    const vpcStack = new Network(this, `${id}-Network`);

    const clusterStack = new EcsCluster(this, `${id}-Ecs-Cluster`, {
      vpc: vpcStack.vpc,
      envName,
    });

    const dbStack = new Database(this, `${id}-Database`, {
      vpc: vpcStack.vpc,
      ags: clusterStack.autoScalingGroup,
      envName,
    });

    const dbUsername = dbStack.db
      .secret!.secretValueFromJson("username")
      .unsafeUnwrap();
    const dbPassword = dbStack.db
      .secret!.secretValueFromJson("password")
      .unsafeUnwrap();
    const dbInstanceEndpointAddress = dbStack.db.dbInstanceEndpointAddress;
    const dbInstanceEndpointPort = dbStack.db.dbInstanceEndpointPort;
    const ecsService = new EcsService(this, `${id}-EcsServiceStack`, {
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

    new cdk.CfnOutput(this, `${id}-Ecs-Service-Name`, {
      value: ecsService.ecsService.serviceName,
    });
    new cdk.CfnOutput(this, `${id}-Ecr-Repo-Uri`, {
      value: ecsService.ecrRepository.repositoryUri,
    });

    new cdk.CfnOutput(this, `${id}-Db-Endpoint`, {
      value: dbStack.db.dbInstanceEndpointAddress,
    });

    new cdk.CfnOutput(this, `${id}-Ecs-Cluster-Name`, {
      value: clusterStack.cluster.clusterName,
    });
  }
}
