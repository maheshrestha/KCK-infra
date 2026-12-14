import { Duration, RemovalPolicy } from "aws-cdk-lib";
import { IRepository, Repository } from "aws-cdk-lib/aws-ecr";
import {
  AsgCapacityProvider,
  Cluster,
  ContainerImage,
  Ec2Service,
  Ec2TaskDefinition,
  LogDrivers,
  NetworkMode,
  Protocol,
  Secret,
} from "aws-cdk-lib/aws-ecs";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { DatabaseInstance } from "aws-cdk-lib/aws-rds";
import { StringParameter } from "aws-cdk-lib/aws-ssm";
import { Construct } from "constructs";

interface EcsServiceStackProps {
  db: DatabaseInstance;
  envName: string;
  cluster: Cluster;
  AsgCapacityProvider: AsgCapacityProvider;
  environment:
    | {
        [key: string]: string;
      }
    | undefined;
}

export class EcsService extends Construct {
  public readonly ecsService: Ec2Service;
  public readonly ecrRepository: IRepository;

  constructor(scope: Construct, id: string, props: EcsServiceStackProps) {
    super(scope, id);
    const { db, envName, cluster, AsgCapacityProvider, environment } = props;

    this.ecrRepository = Repository.fromRepositoryName(
      this,
      `${id}-Backend-Ecr-Repository`,
      `${id}-backend-ecr-repo`,
    );

    const logGroup = new LogGroup(this, `${id}-Api-Logs`, {
      retention: RetentionDays.ONE_DAY,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const jwtSecretParam = StringParameter.fromStringParameterName(
      this,
      `${id}-Jwt-Secret-Param`,
      `/kck/${envName}/jwt-secret`,
    );

    // An ECS task definition that describes how containers will run on your EC2 instance.
    const taskDef = new Ec2TaskDefinition(this, `${id}-Task-Def`, {
      networkMode: NetworkMode.BRIDGE,
    });

    // Persist Caddy's certificates across restarts (avoids Let's Encrypt rate limits)
    // taskDef.addVolume({
    //   name: "caddy-data",
    //   host: { sourcePath: "/opt/caddy-data" },
    // });

    taskDef.addContainer(`${id}-kck-api`, {
      image: ContainerImage.fromEcrRepository(this.ecrRepository),
      memoryLimitMiB: 768, // t4g.small has 2 GiB total; leave room for the OS + ECS agent
      essential: true,
      environment,
      secrets: {
        JWT_SECRET: Secret.fromSsmParameter(jwtSecretParam),
      },
      logging: LogDrivers.awsLogs({ streamPrefix: "api", logGroup }),
      portMappings: [
        {
          containerPort: 3000,
          hostPort: 3000,
          protocol: Protocol.TCP,
        },
      ], // internal only, reached by Caddy via link
    });

    // ------------------------------------------------------------------
    // 6. Service: run one task on EC2.
    // Host ports 80/443 are fixed, so the old task must stop before
    // the replacement can bind those same ports. This can cause downtime.
    // ------------------------------------------------------------------

    // Create an ECS service to manage the lifetime of the application task.
    this.ecsService = new Ec2Service(this, `${id}-Backend-Ecs-Service`, {
      serviceName: `${id}-backend-ecs-service`,
      // Specify the ECS cluster where the service should run.
      cluster,

      // Specify the task definition containing the Caddy and API containers.
      taskDefinition: taskDef,

      // Keep one task running under normal conditions.
      // ECS attempts to replace the task if it fails.
      desiredCount: 1,

      // Allow a deployment to temporarily have 0% of the desired tasks
      // healthy. For desiredCount: 1, this permits the old task to stop
      // before the new task starts, avoiding fixed-port conflicts.
      minHealthyPercent: 0,

      // Allow at most 100% above the desired task count during deployment.
      // With desiredCount: 1, this limits the deployment to one task at a time.
      maxHealthyPercent: 100,

      // Tell ECS to use the configured EC2 Auto Scaling Group capacity provider.
      capacityProviderStrategies: [
        {
          // Identify the capacity provider linked to your Auto Scaling Group.
          capacityProvider: AsgCapacityProvider.capacityProviderName,

          // Give this provider a weight of 1 so it receives the task placement
          // when it is the only provider in the strategy.
          weight: 1,
        },
      ],

      // Give the app time to connect to RDS before health checks start
      healthCheckGracePeriod: Duration.seconds(120),

      // Enable deployment failure detection and automatic rollback.
      circuitBreaker: {
        // If a deployment fails, roll back to the previous deployment
        // when ECS can identify a suitable previous version.
        rollback: true,
      },
    });
  }
}
