#!/usr/bin/env node
import * as cdk from "aws-cdk-lib/core";
import { KckInfraStack } from "../lib/kck-infra-stack";

const app = new cdk.App();
const envName = app.node.tryGetContext("env") || "dev";
const stackName = `${envName}-kck`;

new KckInfraStack(app, stackName, {
  description: `${envName} KCK Infrastructure`,
  stackName,
  envName,
});
