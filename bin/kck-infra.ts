#!/usr/bin/env node
import * as cdk from "aws-cdk-lib/core";
import { KckInfraStack } from "../lib/kck-infra-stack";

const app = new cdk.App();
new KckInfraStack(app, "KckInfraStack", {
  description: "KCK Infrafrastructure",
  stackName: "kck-dev",
});
