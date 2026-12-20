import * as cdk from 'aws-cdk-lib';
import { InfraStack } from '../lib/infra-stack';

new InfraStack(new cdk.App(), 'InfraStack');