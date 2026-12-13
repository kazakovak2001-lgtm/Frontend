import {
  TrendingUp,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  FileText,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

interface QualityScorecardProps {
  quality?: {
    score?: number;
    economyHealth?: number;
    economyIssues?: string[];
    securitySafe?: boolean;
    securityIssues?: string[];
    securityScore?: number;
  };
}

export function QualityScorecard({ quality }: QualityScorecardProps) {
  const score = quality?.score ?? 0;
  const economyHealth = quality?.economyHealth;
  const securitySafe = quality?.securitySafe;
  const securityScore = quality?.securityScore;

  return (
    <div className="space-y-4">
      {/* Quality Score Card */}
      <Card className="border-border/60 bg-card/50">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="font-semibold">Quality Score</span>
            <Badge
              variant={
                score >= 80
                  ? "default"
                  : score >= 60
                    ? "outline"
                    : "destructive"
              }
              className="text-lg font-bold"
            >
              {score}/100
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div>
              <div className="mb-2 flex justify-between text-xs text-muted-foreground">
                <span>Overall Score</span>
                <span>{score}%</span>
              </div>
              <Progress value={score} className="h-2" />
            </div>
            <p className="text-xs text-muted-foreground">
              {score >= 80
                ? "Excellent! The project meets high quality standards."
                : score >= 60
                  ? "Good. Some improvements can be made."
                  : "Needs attention. Several critical issues detected."}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Economy Health */}
      {economyHealth !== undefined && (
        <Card className="border-border/60 bg-card/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500" />
              <span className="font-semibold">Economy</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div>
                <div className="mb-2 flex justify-between text-xs text-muted-foreground">
                  <span>Health</span>
                  <span>{economyHealth}%</span>
                </div>
                <Progress value={economyHealth} className="h-2" />
              </div>
              {quality?.economyIssues && quality.economyIssues.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-warning">
                    Economical issues ({quality.economyIssues.length})
                  </p>
                  <ul className="space-y-1">
                    {quality.economyIssues.map((issue, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs text-muted-foreground"
                      >
                        <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-warning" />
                        {issue}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Security Status */}
      {securitySafe !== undefined && (
        <Card className="border-border/60 bg-card/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-500" />
              <span className="font-semibold">Security</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {securitySafe ? (
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <p className="text-xs text-muted-foreground">
                    No serious security issues detected. Recommended to review
                    warnings before release.
                  </p>
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  <p className="text-xs text-muted-foreground">
                    Security warnings detected. Review issues before release.
                  </p>
                </div>
              )}
              {securityScore !== undefined && (
                <div>
                  <div className="mb-2 flex justify-between text-xs text-muted-foreground">
                    <span>Security Score</span>
                    <span>{securityScore}%</span>
                  </div>
                  <Progress value={securityScore} className="h-2" />
                </div>
              )}
              {quality?.securityIssues && quality.securityIssues.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-destructive">
                    Security warnings ({quality.securityIssues.length})
                  </p>
                  <ul className="space-y-1">
                    {quality.securityIssues.map((issue, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs text-muted-foreground"
                      >
                        <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-warning" />
                        {issue}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recommendations */}
      <Card className="border-border/60 bg-card/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <span className="font-semibold">Recommendations</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            {score >= 80
              ? "Project is ready for release. Consider testing with a small audience."
              : score >= 60
                ? "Address the identified issues before publishing to optimize player experience."
                : "Critical issues require immediate attention. Review the detailed reports and fix before proceeding."}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
