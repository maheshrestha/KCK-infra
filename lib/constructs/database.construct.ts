import { Duration, RemovalPolicy } from "aws-cdk-lib";
import { AutoScalingGroup } from "aws-cdk-lib/aws-autoscaling";
import {
  InstanceClass,
  InstanceSize,
  InstanceType,
  SubnetType,
  Vpc,
} from "aws-cdk-lib/aws-ec2";
import {
  Credentials,
  DatabaseInstance,
  DatabaseInstanceEngine,
  PostgresEngineVersion,
  StorageType,
} from "aws-cdk-lib/aws-rds";
import { Construct } from "constructs";

interface DatabaseProps {
  vpc: Vpc;
  ags: AutoScalingGroup;
  envName: string;
  stackName: string;
}

export class Database extends Construct {
  public readonly db: DatabaseInstance;
  public readonly databaseName: string;

  constructor(scope: Construct, id: string, props: DatabaseProps) {
    super(scope, id);
    const { vpc, ags, envName, stackName } = props;
    this.databaseName = `${envName}_kitchen_coordination`;

    // Create a managed Amazon RDS database instance.
    this.db = new DatabaseInstance(this, `${stackName}-Db-Instance`, {
      // Use PostgreSQL as the database engine.
      engine: DatabaseInstanceEngine.postgres({
        // Specify PostgreSQL major version 16.
        version: PostgresEngineVersion.VER_16,
      }),

      // Use a burstable Graviton-based EC2 instance class and size.
      // T4G.MICRO is a small instance intended for light workloads.
      instanceType: InstanceType.of(InstanceClass.T4G, InstanceSize.MICRO),

      // Place the database inside the VPC created for KCK.
      vpc,

      // Place the database in isolated subnets.
      // These subnets have no direct internet route.
      vpcSubnets: {
        subnetType: SubnetType.PRIVATE_ISOLATED,
      },

      // Create the initial PostgreSQL database with this name.
      databaseName: this.databaseName,

      // Generate a random master password and store the credentials
      // in AWS Secrets Manager under a managed secret.
      credentials: Credentials.fromGeneratedSecret(
        `${id}-admin`.replace(/[^a-zA-Z0-9_]/g, "_"),
      ), // Secrets Manager (~$0.40/mo)

      // Allocate 20 GiB of database storage initially.
      allocatedStorage: 20,

      // Allow RDS storage to grow automatically, up to 20 GiB.
      maxAllocatedStorage: 20,

      // Use General Purpose SSD storage, generation 3.
      storageType: StorageType.GP3,

      // Encrypt the database storage at rest.
      storageEncrypted: true,

      // Use one Availability Zone rather than a standby in another AZ.
      // This reduces cost but provides less availability during an AZ failure.
      multiAz: false,

      // disable retention and deletion protection for testing purposes. In production, consider enabling these features to prevent accidental data loss.
      backupRetention: Duration.days(0),
      deletionProtection: false,

      // Turn off log exports/retention locally to bypass the Lambda creation bug
      publiclyAccessible: false,
      removalPolicy: RemovalPolicy.DESTROY, // TODO: for testing only; in production, consider using RETAIN to preserve data
    });

    this.db.connections.allowDefaultPortFrom(
      ags,
      "Allow ECS EC2 instances to connect to PostgreSQL",
    );
  }
}
