import { randomUUID } from "crypto";

export interface WastageItem {
  id: string;
  resourceType: "EC2" | "EBS" | "S3";
  resourceId: string;
  region: string;
  monthlyWasteCost: number;
  reason: string;
  severity: "low" | "medium" | "high" | "critical";
  fixScript: string;
  fixType: "aws-cli" | "terraform";
  recommendation: string;
}

export interface CostBreakdown {
  ec2: number;
  ebs: number;
  s3: number;
}

export interface AnalysisReport {
  totalMonthlyWaste: number;
  totalOptimizedCost: number;
  totalCurrentCost: number;
  resourcesAnalyzed: number;
  wasteItems: WastageItem[];
  breakdown: CostBreakdown;
  analyzedAt: string;
}

interface EC2Instance {
  instanceId: string;
  instanceType: string;
  region: string;
  avgCpuUtilization: number;
  state: string;
  monthlyCost: number;
  tags?: Record<string, string>;
}

interface EBSVolume {
  volumeId: string;
  volumeType: string;
  sizeGb: number;
  status: string;
  region: string;
  monthlyCost: number;
}

interface S3Object {
  bucketName: string;
  region: string;
  objectKey: string;
  sizeBytes: number;
  lastAccessed: string;
  storageClass: string;
  monthlyCost: number;
}

const INSTANCE_HOURLY_COST: Record<string, number> = {
  "t2.micro": 0.0116,
  "t2.small": 0.023,
  "t2.medium": 0.0464,
  "t3.micro": 0.0104,
  "t3.small": 0.0208,
  "t3.medium": 0.0416,
  "t3.large": 0.0832,
  "m5.large": 0.096,
  "m5.xlarge": 0.192,
  "m5.2xlarge": 0.384,
  "c5.large": 0.085,
  "c5.xlarge": 0.17,
  "r5.large": 0.126,
};

function calcEC2MonthlyCost(instanceType: string): number {
  const hourly = INSTANCE_HOURLY_COST[instanceType] ?? 0.05;
  return hourly * 24 * 30;
}

function calcEBSMonthlyCost(sizeGb: number, volumeType: string): number {
  const ratePerGb = volumeType === "io1" || volumeType === "io2" ? 0.125 : 0.1;
  return sizeGb * ratePerGb;
}

function calcS3MonthlyCost(sizeBytes: number): number {
  const gb = sizeBytes / (1024 ** 3);
  return gb * 0.023;
}

function severityFromCost(cost: number): "low" | "medium" | "high" | "critical" {
  if (cost >= 200) return "critical";
  if (cost >= 80) return "high";
  if (cost >= 20) return "medium";
  return "low";
}

function analyzeEC2(instances: EC2Instance[]): WastageItem[] {
  const items: WastageItem[] = [];

  for (const inst of instances) {
    const monthlyCost = inst.monthlyCost ?? calcEC2MonthlyCost(inst.instanceType);

    if (inst.avgCpuUtilization < 5) {
      const savings = monthlyCost * 0.85;
      items.push({
        id: randomUUID(),
        resourceType: "EC2",
        resourceId: inst.instanceId,
        region: inst.region,
        monthlyWasteCost: parseFloat(savings.toFixed(2)),
        severity: severityFromCost(savings),
        reason: `Instance ${inst.instanceId} (${inst.instanceType}) has an average CPU utilization of ${inst.avgCpuUtilization.toFixed(1)}%, far below the 5% idle threshold. This instance is running 24/7 at near-zero load, wasting ${((1 - inst.avgCpuUtilization / 100) * 100).toFixed(0)}% of its compute capacity.`,
        recommendation: `Terminate the instance and replace with a scheduled Lambda function or a smaller reserved instance. Consider right-sizing to t3.nano if a persistent compute presence is required.`,
        fixScript: `# Terminate the idle EC2 instance
aws ec2 terminate-instances \\
  --instance-ids ${inst.instanceId} \\
  --region ${inst.region}

# Optional: Create a snapshot before termination
aws ec2 create-snapshot \\
  --volume-id <root-volume-id> \\
  --description "Backup before terminating idle ${inst.instanceId}" \\
  --region ${inst.region}`,
        fixType: "aws-cli",
      });
    } else if (inst.avgCpuUtilization < 15) {
      const savings = monthlyCost * 0.6;
      items.push({
        id: randomUUID(),
        resourceType: "EC2",
        resourceId: inst.instanceId,
        region: inst.region,
        monthlyWasteCost: parseFloat(savings.toFixed(2)),
        severity: severityFromCost(savings),
        reason: `Instance ${inst.instanceId} (${inst.instanceType}) averages ${inst.avgCpuUtilization.toFixed(1)}% CPU — significantly under-utilized. Right-sizing to a smaller instance type could reduce cost by ~60%.`,
        recommendation: `Stop the instance, change its type to the next smaller tier, and restart. Monitor for 7 days before committing.`,
        fixScript: `# Stop instance, resize, then restart
aws ec2 stop-instances --instance-ids ${inst.instanceId} --region ${inst.region}

# Wait for instance to stop
aws ec2 wait instance-stopped --instance-ids ${inst.instanceId} --region ${inst.region}

# Modify instance type to right-sized option
aws ec2 modify-instance-attribute \\
  --instance-id ${inst.instanceId} \\
  --instance-type "{\"Value\":\"t3.micro\"}" \\
  --region ${inst.region}

# Start the resized instance
aws ec2 start-instances --instance-ids ${inst.instanceId} --region ${inst.region}`,
        fixType: "aws-cli",
      });
    }
  }
  return items;
}

function analyzeEBS(volumes: EBSVolume[]): WastageItem[] {
  const items: WastageItem[] = [];

  for (const vol of volumes) {
    if (vol.status === "available") {
      const monthlyCost = vol.monthlyCost ?? calcEBSMonthlyCost(vol.sizeGb, vol.volumeType);
      items.push({
        id: randomUUID(),
        resourceType: "EBS",
        resourceId: vol.volumeId,
        region: vol.region,
        monthlyWasteCost: parseFloat(monthlyCost.toFixed(2)),
        severity: severityFromCost(monthlyCost),
        reason: `EBS volume ${vol.volumeId} (${vol.sizeGb} GB, ${vol.volumeType}) has "available" status — it is not attached to any EC2 instance and has been sitting idle. You are being charged $${monthlyCost.toFixed(2)}/month for storage that is doing no work.`,
        recommendation: `Take a final snapshot for archival purposes, then delete the unattached volume. If data recovery is needed, restore from the snapshot.`,
        fixScript: `# Create a snapshot before deleting (recommended)
aws ec2 create-snapshot \\
  --volume-id ${vol.volumeId} \\
  --description "Final snapshot before deleting unattached volume" \\
  --region ${vol.region}

# Wait for snapshot to complete, then delete the volume
aws ec2 delete-volume \\
  --volume-id ${vol.volumeId} \\
  --region ${vol.region}

# Terraform equivalent: remove from state and destroy
# terraform state rm aws_ebs_volume.${vol.volumeId.replace(/-/g, "_")}`,
        fixType: "aws-cli",
      });
    }
  }
  return items;
}

function analyzeS3(objects: S3Object[]): WastageItem[] {
  const items: WastageItem[] = [];

  for (const obj of objects) {
    const lastAccessedDate = new Date(obj.lastAccessed);
    const daysSinceAccess = Math.floor(
      (Date.now() - lastAccessedDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysSinceAccess > 180) {
      const monthlyCost = obj.monthlyCost ?? calcS3MonthlyCost(obj.sizeBytes);
      const sizeGb = (obj.sizeBytes / (1024 ** 3)).toFixed(2);
      items.push({
        id: randomUUID(),
        resourceType: "S3",
        resourceId: `${obj.bucketName}/${obj.objectKey}`,
        region: obj.region,
        monthlyWasteCost: parseFloat(monthlyCost.toFixed(2)),
        severity: severityFromCost(monthlyCost),
        reason: `S3 object "${obj.objectKey}" in bucket "${obj.bucketName}" (${sizeGb} GB) has not been accessed for ${daysSinceAccess} days. Standard storage at $0.023/GB is inappropriate for cold/archival data that has been untouched for over 6 months.`,
        recommendation: `Transition object to S3 Glacier Instant Retrieval ($0.004/GB) or Glacier Deep Archive ($0.00099/GB) using an S3 Lifecycle Policy. Savings of 80-95% are achievable.`,
        fixScript: `# Apply S3 Lifecycle Policy to transition cold objects to Glacier
aws s3api put-bucket-lifecycle-configuration \\
  --bucket ${obj.bucketName} \\
  --lifecycle-configuration '{
    "Rules": [{
      "ID": "TransitionColdObjectsToGlacier",
      "Status": "Enabled",
      "Filter": {"Prefix": ""},
      "Transitions": [{
        "Days": 90,
        "StorageClass": "GLACIER_IR"
      }, {
        "Days": 180,
        "StorageClass": "DEEP_ARCHIVE"
      }]
    }]
  }' \\
  --region ${obj.region}

# Or manually move specific object to Glacier
aws s3 cp \\
  s3://${obj.bucketName}/${obj.objectKey} \\
  s3://${obj.bucketName}/${obj.objectKey} \\
  --storage-class GLACIER \\
  --region ${obj.region}`,
        fixType: "aws-cli",
      });
    }
  }
  return items;
}

export function analyzeCloudData(files: Record<string, string>): AnalysisReport {
  const wasteItems: WastageItem[] = [];
  let resourcesAnalyzed = 0;

  if (files["ec2_metrics.json"]) {
    try {
      const instances: EC2Instance[] = JSON.parse(files["ec2_metrics.json"]);
      resourcesAnalyzed += instances.length;
      wasteItems.push(...analyzeEC2(instances));
    } catch {
      // skip malformed file
    }
  }

  if (files["ebs_volumes.json"]) {
    try {
      const volumes: EBSVolume[] = JSON.parse(files["ebs_volumes.json"]);
      resourcesAnalyzed += volumes.length;
      wasteItems.push(...analyzeEBS(volumes));
    } catch {
      // skip malformed file
    }
  }

  if (files["s3_inventory.csv"]) {
    try {
      const objects = parseS3CSV(files["s3_inventory.csv"]);
      resourcesAnalyzed += objects.length;
      wasteItems.push(...analyzeS3(objects));
    } catch {
      // skip malformed file
    }
  }

  const breakdown: CostBreakdown = {
    ec2: parseFloat(
      wasteItems.filter((i) => i.resourceType === "EC2")
        .reduce((s, i) => s + i.monthlyWasteCost, 0).toFixed(2)
    ),
    ebs: parseFloat(
      wasteItems.filter((i) => i.resourceType === "EBS")
        .reduce((s, i) => s + i.monthlyWasteCost, 0).toFixed(2)
    ),
    s3: parseFloat(
      wasteItems.filter((i) => i.resourceType === "S3")
        .reduce((s, i) => s + i.monthlyWasteCost, 0).toFixed(2)
    ),
  };

  const totalMonthlyWaste = parseFloat(
    (breakdown.ec2 + breakdown.ebs + breakdown.s3).toFixed(2)
  );
  const totalCurrentCost = parseFloat((totalMonthlyWaste * 1.15).toFixed(2));
  const totalOptimizedCost = parseFloat(
    (totalCurrentCost - totalMonthlyWaste).toFixed(2)
  );

  return {
    totalMonthlyWaste,
    totalOptimizedCost,
    totalCurrentCost,
    resourcesAnalyzed,
    wasteItems,
    breakdown,
    analyzedAt: new Date().toISOString(),
  };
}

function parseS3CSV(csv: string): S3Object[] {
  const lines = csv.trim().split("\n");
  if (lines.length < 2) return [];

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/[\s-]/g, "_"));
  const objects: S3Object[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    const row: Record<string, string> = {};
    header.forEach((h, idx) => { row[h] = cols[idx] ?? ""; });

    const sizeBytes = parseInt(row["size_bytes"] ?? row["size"] ?? "0", 10) || 0;
    objects.push({
      bucketName: row["bucket_name"] ?? row["bucket"] ?? "unknown-bucket",
      region: row["region"] ?? "us-east-1",
      objectKey: row["object_key"] ?? row["key"] ?? "unknown-key",
      sizeBytes,
      lastAccessed: row["last_accessed"] ?? row["last_accessed_date"] ?? "2020-01-01",
      storageClass: row["storage_class"] ?? "STANDARD",
      monthlyCost: parseFloat(row["monthly_cost"] ?? "0") || calcS3MonthlyCost(sizeBytes),
    });
  }

  return objects;
}

export function getOptimizationSummary() {
  return {
    totalSavingsAvailable: 0,
    resourcesAtRisk: 0,
    topWasteCategory: "EC2" as const,
    estimatedAnnualSavings: 0,
    severityBreakdown: { critical: 0, high: 0, medium: 0, low: 0 },
  };
}
