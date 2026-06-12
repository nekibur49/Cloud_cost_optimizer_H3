import { useState, useRef, useEffect } from "react";
import { useGetOptimizationSummary } from "@workspace/api-client-react";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Upload, Download, Server, HardDrive, Database, Copy, Check, ChevronDown, ChevronRight, AlertCircle, Clock, CheckCircle2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer } from "recharts";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";

type AnalysisReport = any; // We'll infer from the API response
type WastageItem = any;

export default function Dashboard() {
  const { data: summary, isLoading: isSummaryLoading } = useGetOptimizationSummary();
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [time, setTime] = useState(new Date().toLocaleTimeString());
  const { toast } = useToast();

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleDownloadMockData = () => {
    window.location.href = "/api/generate-mock-data";
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await uploadFile(e.target.files[0]);
    }
  };

  const uploadFile = async (file: File) => {
    setIsUploading(true);
    setUploadProgress(0);
    const formData = new FormData();
    formData.append("file", file);

    try {
      // Simulate progress
      const interval = setInterval(() => {
        setUploadProgress((prev) => Math.min(prev + 10, 90));
      }, 200);

      const res = await fetch("/api/optimizer/analyze", {
        method: "POST",
        body: formData,
      });

      clearInterval(interval);
      setUploadProgress(100);

      if (!res.ok) {
        throw new Error("Analysis failed");
      }

      const data = await res.json();
      setReport(data);
      toast({
        title: "Analysis Complete",
        description: `Analyzed ${data.resourcesAnalyzed} resources successfully.`,
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Upload Failed",
        description: "Failed to analyze the cloud data. Please check the file format.",
      });
    } finally {
      setTimeout(() => setIsUploading(false), 500);
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "critical": return "bg-red-500/10 text-red-500 border-red-500/20";
      case "high": return "bg-orange-500/10 text-orange-500 border-orange-500/20";
      case "medium": return "bg-yellow-500/10 text-yellow-500 border-yellow-500/20";
      case "low": return "bg-blue-500/10 text-blue-500 border-blue-500/20";
      default: return "bg-gray-500/10 text-gray-500 border-gray-500/20";
    }
  };

  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

  const chartData = report ? [
    {
      name: 'EC2',
      'Wasted Cost': report.breakdown.ec2,
      'Optimized Cost': report.totalCurrentCost * 0.4, // Mock calculation for optimized
    },
    {
      name: 'EBS',
      'Wasted Cost': report.breakdown.ebs,
      'Optimized Cost': report.totalCurrentCost * 0.2,
    },
    {
      name: 'S3',
      'Wasted Cost': report.breakdown.s3,
      'Optimized Cost': report.totalCurrentCost * 0.1,
    },
  ] : [];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-mono text-sm selection:bg-primary/30">
      {/* Top Navigation */}
      <header className="border-b border-border/40 bg-card/50 backdrop-blur supports-[backdrop-filter]:bg-card/20 sticky top-0 z-50">
        <div className="flex h-14 items-center px-4 md:px-6">
          <div className="flex items-center gap-2 font-bold tracking-tight text-primary">
            <Server className="h-5 w-5" />
            <span>CLOUD_OPTIMIZER</span>
          </div>
          <div className="ml-auto flex items-center gap-4 text-muted-foreground">
            <div className="flex items-center gap-1.5 px-3 py-1 bg-muted/30 rounded-md border border-border/50">
              <Clock className="h-3.5 w-3.5" />
              <span className="font-mono text-xs">{time}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto w-full">
        
        {/* Upload Zone */}
        {!report && (
          <section className="flex flex-col items-center justify-center min-h-[60vh] animate-in fade-in zoom-in duration-500">
            <div className="w-full max-w-2xl space-y-6">
              <div className="text-center space-y-2">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Upload Architecture Data</h1>
                <p className="text-muted-foreground text-sm">Upload your AWS cost allocation ZIP for immediate predictive analysis.</p>
              </div>

              <div 
                className={`relative group flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-xl transition-all duration-200 ease-out bg-card/30 ${
                  dragActive ? "border-primary bg-primary/5" : "border-border/60 hover:border-primary/50 hover:bg-card/50"
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  onChange={handleFileChange}
                  accept=".zip"
                  disabled={isUploading}
                />
                
                {isUploading ? (
                  <div className="flex flex-col items-center space-y-4 w-full px-12">
                    <div className="animate-spin text-primary">
                      <Server className="h-8 w-8" />
                    </div>
                    <div className="space-y-1 w-full text-center">
                      <p className="text-sm font-medium animate-pulse text-foreground">Analyzing cloud resources...</p>
                      <Progress value={uploadProgress} className="h-1 bg-muted w-full" />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center space-y-4">
                    <div className="p-4 bg-muted/30 rounded-full border border-border/50 group-hover:bg-primary/10 group-hover:border-primary/30 transition-colors">
                      <Upload className="h-8 w-8 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                    <div className="space-y-1 text-center">
                      <p className="text-sm font-medium">Drag & drop ZIP file here</p>
                      <p className="text-xs text-muted-foreground">or click to browse</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-4 w-full">
                <div className="h-px bg-border flex-1" />
                <span className="text-xs text-muted-foreground uppercase tracking-widest">or</span>
                <div className="h-px bg-border flex-1" />
              </div>

              <div className="flex justify-center">
                <Button 
                  onClick={handleDownloadMockData} 
                  variant="outline" 
                  className="border-primary/20 hover:bg-primary/10 hover:text-primary"
                >
                  <Download className="mr-2 h-4 w-4" />
                  Generate Sample Mock Data
                </Button>
              </div>
            </div>
          </section>
        )}

        {/* Dashboard View */}
        {report && (
          <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
            {/* Stats Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="bg-card/50 border-border/50">
                <CardHeader className="pb-2">
                  <CardDescription className="uppercase text-xs tracking-wider font-semibold">Total Monthly Waste</CardDescription>
                  <CardTitle className="text-3xl text-destructive font-mono">{formatCurrency(report.totalMonthlyWaste)}</CardTitle>
                </CardHeader>
              </Card>
              <Card className="bg-card/50 border-border/50">
                <CardHeader className="pb-2">
                  <CardDescription className="uppercase text-xs tracking-wider font-semibold">Resources at Risk</CardDescription>
                  <CardTitle className="text-3xl text-foreground font-mono">{report.resourcesAnalyzed}</CardTitle>
                </CardHeader>
              </Card>
              <Card className="bg-card/50 border-border/50">
                <CardHeader className="pb-2">
                  <CardDescription className="uppercase text-xs tracking-wider font-semibold">Annual Savings Target</CardDescription>
                  <CardTitle className="text-3xl text-green-500 font-mono">{formatCurrency(summary?.estimatedAnnualSavings || report.totalMonthlyWaste * 12)}</CardTitle>
                </CardHeader>
              </Card>
              <Card className="bg-card/50 border-border/50">
                <CardHeader className="pb-2">
                  <CardDescription className="uppercase text-xs tracking-wider font-semibold">Top Waste Category</CardDescription>
                  <CardTitle className="text-3xl text-primary font-mono">{summary?.topWasteCategory || "EC2"}</CardTitle>
                </CardHeader>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Chart */}
              <Card className="lg:col-span-2 bg-card/50 border-border/50 flex flex-col">
                <CardHeader>
                  <CardTitle className="text-sm uppercase tracking-widest text-muted-foreground">Cost Distribution Analysis</CardTitle>
                </CardHeader>
                <CardContent className="flex-1 min-h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#333" vertical={false} />
                      <XAxis dataKey="name" stroke="#666" tick={{ fill: '#888', fontSize: 12 }} />
                      <YAxis stroke="#666" tick={{ fill: '#888', fontSize: 12 }} tickFormatter={(val) => `$${val}`} />
                      <RechartsTooltip 
                        cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                        contentStyle={{ backgroundColor: '#111', border: '1px solid #333', borderRadius: '4px', color: '#fff' }}
                        itemStyle={{ color: '#fff' }}
                      />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="Wasted Cost" fill="hsl(var(--destructive))" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="Optimized Cost" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              {/* Severity Breakdown */}
              <Card className="bg-card/50 border-border/50">
                <CardHeader>
                  <CardTitle className="text-sm uppercase tracking-widest text-muted-foreground">Severity Matrix</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {(summary?.severityBreakdown ? Object.entries(summary.severityBreakdown) : [
                    ['critical', report.wasteItems.filter((i:any) => i.severity === 'critical').length],
                    ['high', report.wasteItems.filter((i:any) => i.severity === 'high').length],
                    ['medium', report.wasteItems.filter((i:any) => i.severity === 'medium').length],
                    ['low', report.wasteItems.filter((i:any) => i.severity === 'low').length],
                  ]).map(([sev, count]: [string, any]) => (
                    <div key={sev} className="flex items-center justify-between p-3 bg-muted/20 border border-border/30 rounded-lg">
                      <div className="flex items-center gap-2">
                        <AlertCircle className={`h-4 w-4 ${
                          sev === 'critical' ? 'text-red-500' :
                          sev === 'high' ? 'text-orange-500' :
                          sev === 'medium' ? 'text-yellow-500' : 'text-blue-500'
                        }`} />
                        <span className="uppercase text-xs font-semibold">{sev}</span>
                      </div>
                      <span className="text-lg font-mono">{count}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Remediation Panel */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold uppercase tracking-widest text-primary border-b-2 border-primary/20 pb-1">Remediation Targets</h2>
                <Badge variant="outline" className="font-mono">{report.wasteItems.length} ITEMS DETECTED</Badge>
              </div>

              <div className="space-y-3">
                {report.wasteItems.map((item: WastageItem) => (
                  <RemediationCard key={item.id} item={item} getSeverityColor={getSeverityColor} />
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function RemediationCard({ item, getSeverityColor }: { item: WastageItem, getSeverityColor: (s: string) => string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(item.fixScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getResourceIcon = (type: string) => {
    switch(type) {
      case "EC2": return <Server className="h-4 w-4 text-muted-foreground" />;
      case "EBS": return <HardDrive className="h-4 w-4 text-muted-foreground" />;
      case "S3": return <Database className="h-4 w-4 text-muted-foreground" />;
      default: return <Server className="h-4 w-4 text-muted-foreground" />;
    }
  };

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className="bg-card/40 border border-border/50 rounded-lg overflow-hidden transition-all hover:bg-card/60"
    >
      <CollapsibleTrigger className="w-full flex items-center justify-between p-4 cursor-pointer focus:outline-none focus:bg-muted/20">
        <div className="flex items-center gap-4">
          <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-90' : ''}`} />
          <div className="flex items-center gap-2">
            {getResourceIcon(item.resourceType)}
            <span className="font-semibold">{item.resourceId}</span>
            <span className="text-muted-foreground text-xs px-2 py-0.5 bg-muted/30 rounded border border-border/40">
              {item.region}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right flex flex-col">
            <span className="text-xs text-muted-foreground uppercase">Waste</span>
            <span className="font-mono text-destructive">${item.monthlyWasteCost}/mo</span>
          </div>
          <Badge variant="outline" className={`uppercase text-[10px] tracking-wider font-bold ${getSeverityColor(item.severity)}`}>
            {item.severity}
          </Badge>
        </div>
      </CollapsibleTrigger>
      
      <CollapsibleContent className="p-4 pt-0 border-t border-border/30 bg-muted/5 animate-in slide-in-from-top-2">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
          <div className="space-y-4">
            <div>
              <h4 className="text-xs uppercase text-muted-foreground tracking-widest font-semibold mb-1">Issue</h4>
              <p className="text-sm bg-destructive/10 text-destructive-foreground/90 p-3 rounded border border-destructive/20">{item.reason}</p>
            </div>
            <div>
              <h4 className="text-xs uppercase text-muted-foreground tracking-widest font-semibold mb-1">Recommendation</h4>
              <p className="text-sm bg-primary/10 text-primary/90 p-3 rounded border border-primary/20">{item.recommendation}</p>
            </div>
          </div>
          
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs uppercase text-muted-foreground tracking-widest font-semibold">Remediation Script</h4>
              <Badge variant="secondary" className="text-[10px] uppercase">{item.fixType}</Badge>
            </div>
            <div className="relative group">
              <pre className="bg-black text-green-400 p-4 rounded-md overflow-x-auto text-xs font-mono border border-border/50">
                <code>{item.fixScript}</code>
              </pre>
              <Button 
                size="sm" 
                variant="secondary" 
                className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity h-7 bg-white/10 hover:bg-white/20 text-white border-0"
                onClick={handleCopy}
              >
                {copied ? <CheckCircle2 className="h-3 w-3 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
