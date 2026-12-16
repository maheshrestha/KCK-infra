import { Construct } from "constructs";
import { Vpc, SubnetType } from "aws-cdk-lib/aws-ec2";

interface NetworkProps {
  stackName: string;
}

export class Network extends Construct {
  public readonly vpc: Vpc;

  constructor(scope: Construct, id: string, props: NetworkProps) {
    super(scope, id);

    const { stackName } = props;

    this.vpc = new Vpc(this, `${stackName}-Vpc`, {
      maxAzs: 2,
      natGateways: 0, // cost saver
      subnetConfiguration: [
        { name: "public", subnetType: SubnetType.PUBLIC, cidrMask: 24 },
        // Isolated = no route to the internet at all.
        {
          name: "db",
          subnetType: SubnetType.PRIVATE_ISOLATED,
          cidrMask: 24,
        },
      ],
    });
  }
}
