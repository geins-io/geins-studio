// Kept free of OpenTelemetry imports: the plugin reads it on every start, and
// the SDK is only loaded when export is on.

const ENDPOINT_VARIABLES = [
  'OTEL_EXPORTER_OTLP_ENDPOINT',
  'OTEL_EXPORTER_OTLP_LOGS_ENDPOINT',
  'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT',
  'OTEL_EXPORTER_OTLP_METRICS_ENDPOINT',
] as const;

/**
 * OTLP export is on when an endpoint is set. In Litium Cloud the platform sets
 * one (a collector next to the app); Azure, Vercel and local runs set none and
 * the SDK is never loaded.
 */
export function isOtelExportEnabled(): boolean {
  if (process.env.OTEL_SDK_DISABLED?.trim().toLowerCase() === 'true') {
    return false;
  }
  return ENDPOINT_VARIABLES.some((name) => !!process.env[name]?.trim());
}

/** Whether `OTEL_{signal}_EXPORTER` turns a signal off (`none`). */
export function isOtelSignalOff(
  signal: 'LOGS' | 'TRACES' | 'METRICS',
): boolean {
  return (
    process.env[`OTEL_${signal}_EXPORTER`]
      ?.split(',')
      .some((name) => name.trim() === 'none') ?? false
  );
}
