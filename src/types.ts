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

/** Scan coverage information. A notice is not a finding and never affects the exit code. */
export interface ScanNotice {
  readonly code: "NO_SOURCE_FILES" | "INVALID_PACKAGE_JSON" | "SYMLINKS_SKIPPED";
  readonly message: string;
  readonly details?: readonly string[];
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
  /** Present only when a static scan has something to disclose. */
  readonly notices?: readonly ScanNotice[];
  readonly exitCode: 0 | 1;
}

export type ScanErrorCode =
  | "TARGET_NOT_FOUND"
  | "TARGET_NOT_DIRECTORY"
  | "TARGET_UNREADABLE"
  | "TARGET_EMPTY"
  | "NO_SCANNABLE_FILES"
  | "SCAN_INCOMPLETE"
  | "FILESYSTEM_ERROR";

export interface ScanError {
  readonly code: ScanErrorCode;
  readonly message: string;
  /** Affected paths relative to the target. */
  readonly details?: readonly string[];
}

/** Static scan that could not produce a verdict. The finding arrays are always empty. */
export interface StaticScanErrorReport {
  readonly target: string;
  readonly mode: "static";
  readonly prod: false;
  readonly timestamp: string;
  readonly durationMs: number;
  readonly status: "error";
  readonly error: ScanError;
  readonly passed: readonly [];
  readonly warnings: readonly [];
  readonly failures: readonly [];
  readonly exitCode: 2;
}

export type StaticScanResult = AuditReport | StaticScanErrorReport;

export interface CliOptions {
  readonly command: "audit" | "scan" | "help";
  readonly target: string;
  readonly prod: boolean;
  readonly json: boolean;
}