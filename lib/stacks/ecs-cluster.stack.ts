import { Stack } from "aws-cdk-lib";
import {
  AutoScalingGroup,
  BlockDeviceVolume,
  EbsDeviceVolumeType,
} from "aws-cdk-lib/aws-autoscaling";
import { InstanceType, Port, SubnetType, Vpc } from "aws-cdk-lib/aws-ec2";
import { Repository } from "aws-cdk-lib/aws-ecr";
import {
  AmiHardwareType,
  AsgCapacityProvider,
  Cluster,
  Ec2TaskDefinition,
  EcsOptimizedImage,
  NetworkMode,
} from "aws-cdk-lib/aws-ecs";
import { Construct } from "constructs";

interface EcsClusterStackProps {
  vpc: Vpc;
  envName: string;
}

export class EcsClusterStack extends Construct {
  public readonly cluster: Cluster;
  public readonly autoScalingGroup: AutoScalingGroup;
  public readonly capacityProvider: AsgCapacityProvider;

  constructor(scope: Construct, id: string, props: EcsClusterStackProps) {
    super(scope, id);
    const { vpc, envName } = props;

    // Create an ECS cluster in the provided VPC
    this.cluster = new Cluster(this, "KckBackendEcsCluster", {
      vpc,
      clusterName: "kck-backend-ecs-cluster",
    });

    this.autoScalingGroup = new AutoScalingGroup(
      this,
      "KckBackendAutoScalingGroup",
      {
        vpc,
        vpcSubnets: { subnetType: SubnetType.PUBLIC },
        ssmSessionPermissions: true, // shell access via SSM, so SSH stays closed
        instanceType: new InstanceType("t3.micro"),
        minCapacity: 1,
        maxCapacity: 1,
        machineImage: EcsOptimizedImage.amazonLinux2023(
          AmiHardwareType.STANDARD,
        ),
        // Configure the root EBS(Elastic Block Store) volume
        blockDevices: [
          {
            deviceName: "/dev/xvda",
            volume: BlockDeviceVolume.ebs(
              30, // 30GiB
              {
                volumeType: EbsDeviceVolumeType.GP3,
                encrypted: true,
              },
            ),
          },
        ],
      },
    );

    // Allow inbound traffic on port 3000 from any IPv4 address for testing purposes.
    this.autoScalingGroup.connections.allowFromAnyIpv4(
      Port.tcp(3000),
      "Temporary API access for testing",
    );

    this.capacityProvider = new AsgCapacityProvider(
      this,
      "KckBackendAsgCapacityProvider",
      {
        autoScalingGroup: this.autoScalingGroup,
        enableManagedTerminationProtection: false,
      },
    );

    this.cluster.addAsgCapacityProvider(this.capacityProvider);
  }
}
