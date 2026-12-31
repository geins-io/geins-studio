import {
  context,
  diag,
  DiagConsoleLogger,
  DiagLogLevel,
  logs,
  metrics,
  propagation,
  trace,
  type Attributes,
} from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import {
  CompositePropagator,
  W3CBaggagePropagator,
  W3CTraceContextPropagator,
} from '@opentelemetry/core';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-proto';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import {
  defaultResource,
  detectResources,
  envDetector,
  hostDetector,
  osDetector,
  processDetector,
  serviceInstanceIdDetector,
} from '@opentelemetry/resources';
import {
  BatchLogRecordProcessor,
  LoggerProvider,
  type LogRecordProcessor,
} from '@opentelemetry/sdk-logs';
import {
  MeterProvider,
  PeriodicExportingMetricReader,
  type IMetricReader,
} from '@opentelemetry/sdk-metrics';
import {
  AlwaysOffSampler,
  AlwaysOnSampler,
  BatchSpanProcessor,
  ParentBasedSampler,
  TraceIdRatioBasedSampler,
  TracerProvider,
  type Sampler,
  type SpanProcessor,
} from '@opentelemetry/sdk-trace';
import { isOtelExportEnabled, isOtelSignalOff } from '../utils/otel-env';
import { maskQuery, maskUrl } from '../utils/telemetry-url';

/** Replaces the OTLP exporters; only the tests pass it. */
export interface OtelConfig {
  spanProcessors?: SpanProcessor[];
  logRecordProcessors?: LogRecordProcessor[];
  metricReaders?: IMetricReader[];
}

interface Provider {
  shutdown(): Promise<void>;
}

let providers: Provider[] | undefined;
let instrumentations: (UndiciInstrumentation | RuntimeNodeInstrumentation)[] =
  [];
let logsExported = false;
let tracesExported = false;
let metricsExported = false;

const PROTOCOL_VARIABLES = [
  'OTEL_EXPORTER_OTLP_PROTOCOL',
  'OTEL_EXPORTER_OTLP_LOGS_PROTOCOL',
  'OTEL_EXPORTER_OTLP_TRACES_PROTOCOL',
  'OTEL_EXPORTER_OTLP_METRICS_PROTOCOL',
] as const;

/** `OTEL_TRACES_SAMPLER` and `OTEL_TRACES_SAMPLER_ARG`, read as sdk-node reads them. */
function samplerFromEnv(): Sampler | undefined {
  const name = process.env.OTEL_TRACES_SAMPLER?.trim();
  if (!name) return undefined;
  const ratio = () => {
    const arg = Number(process.env.OTEL_TRACES_SAMPLER_ARG?.trim() || 1);
    return arg >= 0 && arg <= 1 ? arg : 1;
  };
  switch (name) {
    case 'always_on':
      return new AlwaysOnSampler();
    case 'always_off':
      return new AlwaysOffSampler();
    case 'traceidratio':
      return new TraceIdRatioBasedSampler(ratio());
    case 'parentbased_always_on':
      return new ParentBasedSampler({ root: new AlwaysOnSampler() });
    case 'parentbased_always_off':
      return new ParentBasedSampler({ root: new AlwaysOffSampler() });
    case 'parentbased_traceidratio':
      return new ParentBasedSampler({
        root: new TraceIdRatioBasedSampler(ratio()),
      });
    default:
      diag.warn(`OTEL_TRACES_SAMPLER "${name}" is not supported, ignoring it`);
      return undefined;
  }
}

/** `OTEL_METRIC_EXPORT_INTERVAL` and `_TIMEOUT`, in milliseconds. */
function metricReaderTimingFromEnv(): {
  exportIntervalMillis?: number;
  exportTimeoutMillis?: number;
} {
  const read = (name: string) => {
    const value = Number(process.env[name]?.trim() || Number.NaN);
    return value > 0 ? value : undefined;
  };
  const interval = read('OTEL_METRIC_EXPORT_INTERVAL');
  const timeout = read('OTEL_METRIC_EXPORT_TIMEOUT');
  if (interval === undefined && timeout === undefined) return {};
  // The reader's defaults; it refuses a timeout longer than the interval.
  const exportIntervalMillis = interval ?? 60_000;
  return {
    exportIntervalMillis,
    exportTimeoutMillis: Math.min(timeout ?? 30_000, exportIntervalMillis),
  };
}

// The undici spans' own redaction covers signed-URL keys only.
function maskedUrlAttributes(request: {
  origin: string;
  path: string;
}): Attributes {
  const url = new URL(request.path, request.origin);
  const attributes: Attributes = { 'url.full': maskUrl(url.toString()) };
  if (url.search) attributes['url.query'] = maskQuery(url.search.slice(1));
  return attributes;
}

/**
 * Starts the SDK once, when export is enabled: OTLP over HTTP/protobuf (the
 * Litium Cloud default) for every signal that `OTEL_{signal}_EXPORTER` doesn't
 * turn off. The exporters read their `OTEL_EXPORTER_OTLP_*` settings, the
 * resource reads `OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES`, the
 * sampler `OTEL_TRACES_SAMPLER` and the metric reader `OTEL_METRIC_EXPORT_*`.
 *
 * @returns whether the SDK is running
 */
export function startOtel(config: OtelConfig = {}): boolean {
  if (providers) return true;
  if (!isOtelExportEnabled()) return false;

  // DiagConsoleLogger keeps the console methods from before ours replace them,
  // so a failed export prints instead of feeding the log export.
  const logLevel = process.env.OTEL_LOG_LEVEL?.trim().toUpperCase();
  diag.setLogger(new DiagConsoleLogger(), {
    logLevel:
      DiagLogLevel[logLevel as keyof typeof DiagLogLevel] ?? DiagLogLevel.WARN,
  });
  for (const name of PROTOCOL_VARIABLES) {
    const protocol = process.env[name]?.trim();
    if (protocol && protocol !== 'http/protobuf') {
      diag.warn(`${name} is "${protocol}"; only http/protobuf is supported`);
    }
  }

  const resource = defaultResource().merge(
    detectResources({
      detectors: [
        serviceInstanceIdDetector,
        processDetector,
        hostDetector,
        osDetector,
        envDetector,
      ],
    }),
  );
  const contextManager = new AsyncLocalStorageContextManager();
  context.setGlobalContextManager(contextManager.enable());
  providers = [];

  if (!isOtelSignalOff('METRICS')) {
    const provider = new MeterProvider({
      resource,
      readers: config.metricReaders ?? [
        new PeriodicExportingMetricReader({
          exporter: new OTLPMetricExporter(),
          ...metricReaderTimingFromEnv(),
        }),
      ],
    });
    metrics.setGlobalMeterProvider(provider);
    providers.push(provider);
    metricsExported = true;
  }
  if (!isOtelSignalOff('TRACES')) {
    const provider = new TracerProvider({
      resource,
      sampler: samplerFromEnv(),
      spanProcessors: config.spanProcessors ?? [
        new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }),
      ],
    });
    trace.setGlobalTracerProvider(provider);
    // Without traces no propagator is set, so an incoming traceparent isn't
    // passed on to the Geins API untraced.
    propagation.setGlobalPropagator(
      new CompositePropagator({
        propagators: [
          new W3CTraceContextPropagator(),
          new W3CBaggagePropagator(),
        ],
      }),
    );
    providers.push(provider);
    tracesExported = true;
  }
  if (!isOtelSignalOff('LOGS')) {
    const provider = new LoggerProvider({
      resource,
      processors: config.logRecordProcessors ?? [
        new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() }),
      ],
    });
    logs.setGlobalLoggerProvider(provider);
    providers.push(provider);
    logsExported = true;
  }

  // No preload is possible, so nothing patches modules on import: undici is
  // traced through its diagnostics channels, which need no patching. Registered
  // after the providers, as instrumentations take the meter provider set now.
  instrumentations = [
    new UndiciInstrumentation({ startSpanHook: maskedUrlAttributes }),
    new RuntimeNodeInstrumentation(),
  ];
  registerInstrumentations({ instrumentations });
  return true;
}

/** Whether the running SDK exports logs (`OTEL_LOGS_EXPORTER=none` turns them off). */
export function isOtelLogExportActive(): boolean {
  return logsExported;
}

/** Whether the running SDK exports traces (`OTEL_TRACES_EXPORTER=none` turns them off). */
export function isOtelTraceExportActive(): boolean {
  return tracesExported;
}

/** Whether the running SDK exports metrics (`OTEL_METRICS_EXPORTER=none` turns them off). */
export function isOtelMetricExportActive(): boolean {
  return metricsExported;
}

/** Flushes pending telemetry, stops the SDK and unregisters its globals. */
export async function shutdownOtel(): Promise<void> {
  const current = providers;
  if (!current) return;
  providers = undefined;
  logsExported = false;
  tracesExported = false;
  metricsExported = false;
  for (const instrumentation of instrumentations) instrumentation.disable();
  instrumentations = [];
  try {
    await Promise.allSettled(current.map((provider) => provider.shutdown()));
  } finally {
    // The API refuses a second registration, so a later start would be a no-op.
    trace.disable();
    logs.disable();
    metrics.disable();
    propagation.disable();
    context.disable();
  }
}
