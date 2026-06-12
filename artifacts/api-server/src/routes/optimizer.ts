import { Router } from "express";
import multer from "multer";
import AdmZip from "adm-zip";
import { analyzeCloudData } from "../lib/analyzer.js";
import { generateMockDataZip } from "../lib/mockDataGenerator.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (
      file.mimetype === "application/zip" ||
      file.mimetype === "application/x-zip-compressed" ||
      file.originalname.endsWith(".zip")
    ) {
      cb(null, true);
    } else {
      cb(new Error("Only .zip files are accepted"));
    }
  },
});

const ALLOWED_EXTENSIONS = new Set([".json", ".csv"]);

router.post("/optimizer/analyze", upload.single("file"), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded. Please upload a .zip file." });
    return;
  }

  let zip: AdmZip;
  try {
    zip = new AdmZip(req.file.buffer);
  } catch {
    res.status(400).json({ error: "Invalid ZIP file. Could not parse the archive." });
    return;
  }

  const entries = zip.getEntries();
  const files: Record<string, string> = {};

  for (const entry of entries) {
    if (entry.isDirectory) continue;

    const name = entry.name;
    const ext = name.slice(name.lastIndexOf(".")).toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext)) {
      req.log.warn({ fileName: name }, "Skipping disallowed file type in ZIP");
      continue;
    }

    if (name.includes("..") || name.includes("/")) {
      req.log.warn({ fileName: name }, "Skipping suspicious file path in ZIP");
      continue;
    }

    const content = entry.getData().toString("utf8");
    files[name] = content;
  }

  if (Object.keys(files).length === 0) {
    res.status(400).json({
      error: "ZIP contained no valid data files. Expected ec2_metrics.json, ebs_volumes.json, or s3_inventory.csv.",
    });
    return;
  }

  const report = analyzeCloudData(files);
  res.json(report);
});

router.get("/optimizer/summary", (_req, res) => {
  res.json({
    totalSavingsAvailable: 0,
    resourcesAtRisk: 0,
    topWasteCategory: "EC2",
    estimatedAnnualSavings: 0,
    severityBreakdown: { critical: 0, high: 0, medium: 0, low: 0 },
  });
});

router.get("/generate-mock-data", (_req, res) => {
  const zipBuffer = generateMockDataZip();
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", 'attachment; filename="mock_cloud_data.zip"');
  res.setHeader("Content-Length", zipBuffer.length);
  res.end(zipBuffer);
});

export default router;
