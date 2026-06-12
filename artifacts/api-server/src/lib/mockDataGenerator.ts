import AdmZip from "adm-zip";

const EC2_METRICS = [
  {
    instanceId: "i-0a1b2c3d4e5f67890",
    instanceType: "m5.xlarge",
    region: "us-east-1",
    avgCpuUtilization: 1.3,
    state: "running",
    monthlyCost: 138.24,
    tags: { Name: "legacy-batch-processor", Environment: "production" },
  },
  {
    instanceId: "i-0b2c3d4e5f6789012",
    instanceType: "c5.large",
    region: "us-east-1",
    avgCpuUtilization: 2.7,
    state: "running",
    monthlyCost: 61.2,
    tags: { Name: "staging-api-server", Environment: "staging" },
  },
  {
    instanceId: "i-0c3d4e5f678901234",
    instanceType: "t3.large",
    region: "eu-west-1",
    avgCpuUtilization: 0.8,
    state: "running",
    monthlyCost: 59.9,
    tags: { Name: "old-reporting-service", Environment: "production" },
  },
  {
    instanceId: "i-0d4e5f67890123456",
    instanceType: "r5.large",
    region: "us-west-2",
    avgCpuUtilization: 3.1,
    state: "running",
    monthlyCost: 90.72,
    tags: { Name: "dev-database-host", Environment: "development" },
  },
  {
    instanceId: "i-0e5f6789012345678",
    instanceType: "m5.2xlarge",
    region: "us-east-1",
    avgCpuUtilization: 4.2,
    state: "running",
    monthlyCost: 276.48,
    tags: { Name: "analytics-worker", Environment: "production" },
  },
];

const EBS_VOLUMES = [
  {
    volumeId: "vol-0123456789abcdef0",
    volumeType: "gp2",
    sizeGb: 500,
    status: "available",
    region: "us-east-1",
    monthlyCost: 50.0,
  },
  {
    volumeId: "vol-0234567890abcdef1",
    volumeType: "io1",
    sizeGb: 200,
    status: "available",
    region: "us-east-1",
    monthlyCost: 25.0,
  },
  {
    volumeId: "vol-0345678901abcdef2",
    volumeType: "gp3",
    sizeGb: 1000,
    status: "available",
    region: "eu-west-1",
    monthlyCost: 80.0,
  },
  {
    volumeId: "vol-0456789012abcdef3",
    volumeType: "gp2",
    sizeGb: 100,
    status: "available",
    region: "us-west-2",
    monthlyCost: 10.0,
  },
  {
    volumeId: "vol-0567890123abcdef4",
    volumeType: "io2",
    sizeGb: 750,
    status: "available",
    region: "ap-southeast-1",
    monthlyCost: 93.75,
  },
];

const S3_INVENTORY_CSV = `bucket_name,region,object_key,size_bytes,last_accessed,storage_class,monthly_cost
prod-data-archive-2021,us-east-1,backups/2021/full_db_export_jan.tar.gz,21474836480,2021-08-15,STANDARD,0.47
prod-data-archive-2021,us-east-1,backups/2021/full_db_export_feb.tar.gz,19327352832,2021-08-15,STANDARD,0.42
ml-training-datasets,us-west-2,raw/imagenet_v1_shard_001.tar,107374182400,2022-03-01,STANDARD,2.35
ml-training-datasets,us-west-2,raw/imagenet_v1_shard_002.tar,107374182400,2022-03-01,STANDARD,2.35
ml-training-datasets,us-west-2,raw/imagenet_v1_shard_003.tar,107374182400,2022-03-01,STANDARD,2.35
legacy-reports-bucket,eu-west-1,reports/2021/q1_financial_report.pdf,536870912,2021-12-31,STANDARD,0.012
legacy-reports-bucket,eu-west-1,reports/2021/q2_financial_report.pdf,536870912,2021-12-31,STANDARD,0.012
legacy-reports-bucket,eu-west-1,reports/2021/q3_financial_report.pdf,536870912,2021-12-31,STANDARD,0.012
legacy-reports-bucket,eu-west-1,reports/2021/q4_financial_report.pdf,536870912,2021-12-31,STANDARD,0.012
video-transcoding-raw,us-east-1,uploads/raw/marketing_shoot_4k_unedited.mov,53687091200,2023-01-10,STANDARD,1.17`;

export function generateMockDataZip(): Buffer {
  const zip = new AdmZip();
  zip.addFile("ec2_metrics.json", Buffer.from(JSON.stringify(EC2_METRICS, null, 2), "utf8"));
  zip.addFile("ebs_volumes.json", Buffer.from(JSON.stringify(EBS_VOLUMES, null, 2), "utf8"));
  zip.addFile("s3_inventory.csv", Buffer.from(S3_INVENTORY_CSV, "utf8"));
  return zip.toBuffer();
}
