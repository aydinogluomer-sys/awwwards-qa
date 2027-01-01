export type CheckStatus = "pass" | "warn" | "fail";

export interface AuditFinding {
  readonly id: string;
  readonly status: CheckStatus;
  readonly message: string;
  readonly details?: readonly string[];
}

export interface CdpTelemetryMetrics {
  readonly throttledFps: number;
  readonly longTaskCount: number;
  readonly maxFrameDeltaMs: number;
  readonly concurrentRafPeak: number;
  readonly heapGrowthRatio: number | null;
  readonly domNodeDelta: number | null;
  readonly webglCanvasDetected: boolean;
  readonly webglContextSurvived: boolean | null;
}

export interface AuditReport {
  readonly target: string;
  readonly mode: "runtime" | "static";
  readonly prod: boolean;
  readonly timestamp: string;
  readonly durationMs: number;
  readonly passed: readonly AuditFinding[];
  readonly warnings: readonly AuditFinding[];
  readonly failures: readonly AuditFinding[];
  readonly telemetry?: CdpTelemetryMetrics;
  readonly detectedFrameworks?: readonly string[];
  readonly exitCode: 0 | 1;
}

export interface CliOptions {
  readonly command: "audit" | "scan" | "help";
  readonly target: string;
  readonly prod: boolean;
  readonly json: boolean;
}