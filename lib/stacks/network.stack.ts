import { Stack, StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import { Vpc, SubnetType } from "aws-cdk-lib/aws-ec2";

export class Network extends Construct {
  public readonly vpc: Vpc;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id);
    this.vpc = new Vpc(this, `${id}-Vpc`, {
      maxAzs: 2,
      natGateways: 0, // the big cost saver
      subnetConfiguration: [
        { name: "public", subnetType: SubnetType.PUBLIC, cidrMask: 24 },
        // Isolated = no route to the internet at all. Perfect for RDS.
        {
          name: "db",
          subnetType: SubnetType.PRIVATE_ISOLATED,
          cidrMask: 24,
        },
      ],
    });
  }
}
