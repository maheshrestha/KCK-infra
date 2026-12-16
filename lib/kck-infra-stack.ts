import * as cdk from "aws-cdk-lib/core";
import { Construct } from "constructs";
import { Cognito } from "./constructs/cognito.construct";
import { Network } from "./constructs/network.construct";
import { EcsCluster } from "./constructs/ecs-cluster.construct";
import { Database } from "./constructs/database.construct";
import { EcsService } from "./constructs/ecs-service.construct";
interface BackendInfraStackProps {
  envName: string;
  stackName: string;
  description: string;
}
export class KckInfraStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: BackendInfraStackProps) {
    super(scope, id, props);

    const envName = props.envName;
    const stackName = props.stackName;

    const cognitoStack = new Cognito(this, `${stackName}-Cognito`, {
      stackName,
    });

    const vpcStack = new Network(this, `${stackName}-Network`, {
      stackName,
    });

    const clusterStack = new EcsCluster(this, `${stackName}-Ecs-Cluster`, {
      vpc: vpcStack.vpc,
      stackName,
    });

    const dbStack = new Database(this, `${stackName}-Database`, {
      vpc: vpcStack.vpc,
      ags: clusterStack.autoScalingGroup,
      envName,
      stackName,
    });
    const dbUsername = dbStack.db
      .secret!.secretValueFromJson("username")
      .unsafeUnwrap();
    const dbPassword = dbStack.db
      .secret!.secretValueFromJson("password")
      .unsafeUnwrap();
    const dbInstanceEndpointAddress = dbStack.db.dbInstanceEndpointAddress;
    const dbInstanceEndpointPort = dbStack.db.dbInstanceEndpointPort;

    const ecsService = new EcsService(this, id, {
      envName,
      cluster: clusterStack.cluster,
      AsgCapacityProvider: clusterStack.capacityProvider,
      environment: {
        NODE_ENV: "production",
        PORT: "3000",
        DATABASE_URL: `postgresql://${dbUsername}:${dbPassword}@${dbInstanceEndpointAddress}:${dbInstanceEndpointPort}/${dbStack.databaseName}?sslmode=verify-full`,
        SQS_QUEUE_URL: "<SQS_QUEUE_URL>", // Replace with your SQS queue URL
        COGNITO_USER_POOL_ID: cognitoStack.userPool.userPoolId,
        COGNITO_CLIENT_ID: cognitoStack.userPoolClient.userPoolClientId,
      },
    });

    new cdk.CfnOutput(this, `${stackName}-Ecs-Service-Name`, {
      value: ecsService.ecsService.serviceName,
    });
    new cdk.CfnOutput(this, `${stackName}-Ecr-Repo-Uri`, {
      value: ecsService.ecrRepository.repositoryUri,
    });

    new cdk.CfnOutput(this, `${stackName}-Db-Endpoint`, {
      value: dbStack.db.dbInstanceEndpointAddress,
    });

    new cdk.CfnOutput(this, `${stackName}-Ecs-Cluster-Name`, {
      value: clusterStack.cluster.clusterName,
    });
  }
}
