#!/usr/bin/env node
import * as cdk from "aws-cdk-lib/core";
import { KckInfraStack } from "../lib/kck-infra-stack";

const app = new cdk.App();
const envName = app.node.tryGetContext("env") || "dev";
new KckInfraStack(app, "KckInfraStack", {
  description: "KCK Infrafrastructure",
  stackName: `kck-stack-${envName}`,
  envName,
});
