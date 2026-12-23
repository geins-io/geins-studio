import {
  context,
  diag,
  DiagConsoleLogger,
  DiagLogLevel,
  logs,
  metrics,
  propagation,
  ProxyTracerProvider,
  trace,
  type TracerProvider,
} from '@opentelemetry/api';
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import { NodeSDK, type NodeSDKConfiguration } from '@opentelemetry/sdk-node';

const ENDPOINT_VARIABLES = [
  'OTEL_EXPORTER_OTLP_ENDPOINT',
  'OTEL_EXPORTER_OTLP_LOGS_ENDPOINT',
  'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT',
  'OTEL_EXPORTER_OTLP_METRICS_ENDPOINT',
] as const;

/**
 * OTLP export is on when an endpoint is set. In Litium Cloud the platform sets
 * one (a collector next to the app); Azure, Vercel and local runs set none and
 * the SDK is never started.
 */
export function isOtelExportEnabled(): boolean {
  if (process.env.OTEL_SDK_DISABLED?.trim().toLowerCase() === 'true') {
    return false;
  }
  return ENDPOINT_VARIABLES.some((name) => !!process.env[name]?.trim());
}

let sdk: NodeSDK | undefined;
let instrumentations: (UndiciInstrumentation | RuntimeNodeInstrumentation)[] =
  [];
let logsExported = false;
let tracesExported = false;
let metricsExported = false;

// The API hands out the same proxy before and after registration; only its delegate changes.
function tracerProvider(): TracerProvider {
  const provider = trace.getTracerProvider();
  return provider instanceof ProxyTracerProvider
    ? provider.getDelegate()
    : provider;
}

/**
 * Starts the NodeSDK once, when export is enabled. Exporters, protocol,
 * sampler and resource detectors come from the `OTEL_*` variables (sdk-node
 * reads them); `config` overrides them, which only the tests do.
 *
 * @returns whether the SDK is running
 */
export function startOtel(config: Partial<NodeSDKConfiguration> = {}): boolean {
  if (sdk) return true;
  if (!isOtelExportEnabled()) return false;

  // NodeSDK only installs a diag logger when OTEL_LOG_LEVEL is set, which leaves
  // failed exports silent. DiagConsoleLogger keeps the console methods from
  // before ours replace them, so it prints instead of feeding the log export.
  if (!process.env.OTEL_LOG_LEVEL) {
    diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.WARN);
  }

  // No preload is possible, so nothing patches modules on import: undici is
  // traced through its diagnostics channels, which need no patching.
  instrumentations = [
    new UndiciInstrumentation(),
    new RuntimeNodeInstrumentation(),
  ];
  // The API returns the same proxy until a provider is registered.
  const noLoggerProvider = logs.getLoggerProvider();
  const noTracerProvider = tracerProvider();
  const noMeterProvider = metrics.getMeterProvider();
  sdk = new NodeSDK({ instrumentations, ...config });
  sdk.start();
  logsExported = logs.getLoggerProvider() !== noLoggerProvider;
  tracesExported = tracerProvider() !== noTracerProvider;
  metricsExported = metrics.getMeterProvider() !== noMeterProvider;
  // sdk-node registers the propagator even without a tracer provider, which
  // would pass an incoming traceparent on to the Geins API untraced.
  if (!tracesExported) propagation.disable();
  return true;
}

/** Whether the running SDK exports logs (`OTEL_LOGS_EXPORTER=none` turns them off). */
export function isOtelLogExportActive(): boolean {
  return !!sdk && logsExported;
}

/** Whether the running SDK exports traces (`OTEL_TRACES_EXPORTER=none` turns them off). */
export function isOtelTraceExportActive(): boolean {
  return !!sdk && tracesExported;
}

/** Whether the running SDK exports metrics (`OTEL_METRICS_EXPORTER=none` turns them off). */
export function isOtelMetricExportActive(): boolean {
  return !!sdk && metricsExported;
}

/** Flushes pending telemetry, stops the SDK and unregisters its globals. */
export async function shutdownOtel(): Promise<void> {
  const current = sdk;
  if (!current) return;
  sdk = undefined;
  logsExported = false;
  tracesExported = false;
  metricsExported = false;
  for (const instrumentation of instrumentations) instrumentation.disable();
  instrumentations = [];
  try {
    await current.shutdown();
  } finally {
    // NodeSDK.shutdown leaves its providers registered, and the API refuses a
    // second registration, so a later start would be a no-op.
    trace.disable();
    logs.disable();
    metrics.disable();
    propagation.disable();
    context.disable();
  }
}
