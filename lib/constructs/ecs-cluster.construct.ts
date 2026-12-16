import {
  AutoScalingGroup,
  BlockDeviceVolume,
  EbsDeviceVolumeType,
} from "aws-cdk-lib/aws-autoscaling";
import { InstanceType, Port, SubnetType, Vpc } from "aws-cdk-lib/aws-ec2";
import {
  AmiHardwareType,
  AsgCapacityProvider,
  Cluster,
  EcsOptimizedImage,
} from "aws-cdk-lib/aws-ecs";
import { Construct } from "constructs";

interface EcsClusterProps {
  vpc: Vpc;
  stackName: string;
}

export class EcsCluster extends Construct {
  public readonly cluster: Cluster;
  public readonly autoScalingGroup: AutoScalingGroup;
  public readonly capacityProvider: AsgCapacityProvider;

  constructor(scope: Construct, id: string, props: EcsClusterProps) {
    super(scope, id);
    const { vpc, stackName } = props;

    // Create an ECS cluster in the provided VPC
    this.cluster = new Cluster(this, `${stackName}-EcsCluster`, {
      vpc,
      clusterName: `${stackName}-ecs-cluster`,
    });

    this.autoScalingGroup = new AutoScalingGroup(
      this,
      `${stackName}-Auto-Scaling-Group`,
      {
        vpc,
        autoScalingGroupName: `${stackName}-Auto-Scaling-Group`,
        vpcSubnets: { subnetType: SubnetType.PUBLIC },
        ssmSessionPermissions: true, // shell access via SSM, so SSH stays closed
        instanceType: new InstanceType("t4g.small"),
        minCapacity: 1,
        maxCapacity: 1,
        machineImage: EcsOptimizedImage.amazonLinux2023(AmiHardwareType.ARM),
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
      `${stackName}-Asg-Capacity-Provider`,
      {
        autoScalingGroup: this.autoScalingGroup,
        enableManagedTerminationProtection: false,
        capacityProviderName: `${stackName}-Asg-Capacity-Provider`,
      },
    );

    this.cluster.addAsgCapacityProvider(this.capacityProvider);
  }
}
