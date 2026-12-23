// @vitest-environment node
/* eslint-disable no-console */
import http from 'node:http';
import { propagation, SpanKind, SpanStatusCode } from '@opentelemetry/api';
import {
  SimpleLogRecordProcessor,
  type ReadableLogRecord,
} from '@opentelemetry/sdk-logs';
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics';
import {
  SimpleSpanProcessor,
  type ReadableSpan,
} from '@opentelemetry/sdk-trace';
import {
  createApp,
  createError,
  createRouter,
  defineEventHandler,
  toNodeListener,
  type App,
} from 'h3';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AddressInfo } from 'node:net';

type Hook = (...args: never[]) => unknown;

const exported = vi.hoisted(() => ({
  started: false,
  spans: [] as ReadableSpan[],
  logs: [] as ReadableLogRecord[],
}));
// Shutting the SDK down shuts its exporters, so each start gets new ones.
let metricExporter: InMemoryMetricExporter;
let metricReader: PeriodicExportingMetricReader;

// The real SDK starts; only the OTLP exporters are swapped for in-memory ones.
vi.mock('../otel/sdk', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../otel/sdk')>();
  return {
    ...actual,
    startOtel: () => {
      exported.started = true;
      metricExporter = new InMemoryMetricExporter(
        AggregationTemporality.CUMULATIVE,
      );
      metricReader = new PeriodicExportingMetricReader({
        exporter: metricExporter,
        exportIntervalMillis: 60_000,
      });
      const off = (signal: string) =>
        process.env[`OTEL_${signal}_EXPORTER`] === 'none';
      return actual.startOtel({
        spanProcessors: off('TRACES')
          ? undefined
          : [
              new SimpleSpanProcessor({
                exporter: {
                  export: (spans, done) => {
                    exported.spans.push(...spans);
                    done({ code: 0 });
                  },
                  shutdown: () => Promise.resolve(),
                },
              }),
            ],
        logRecordProcessors: off('LOGS')
          ? undefined
          : [
              new SimpleLogRecordProcessor({
                exporter: {
                  export: (records, done) => {
                    exported.logs.push(...records);
                    done({ code: 0 });
                  },
                  shutdown: () => Promise.resolve(),
                  forceFlush: () => Promise.resolve(),
                },
              }),
            ],
        metricReaders: off('METRICS') ? undefined : [metricReader],
      });
    },
  };
});

vi.mock('nitropack/runtime', () => ({
  defineNitroPlugin: (fn: unknown) => fn,
}));

/**
 * The parts of a Nitro app the plugin touches, wired the way Nitro's
 * `createNitroApp` wires them: errors go to the `error` hook and the response
 * end to `afterResponse`.
 */
function createNitroApp() {
  const hooks = new Map<string, Hook[]>();
  const callHook = async (name: string, ...args: unknown[]) => {
    for (const hook of hooks.get(name) ?? []) {
      await (hook as (...a: unknown[]) => unknown)(...args);
    }
  };
  const h3App: App = createApp({
    onError: async (error, event) => {
      await callHook('error', error, { event, tags: ['request'] });
      // Nitro's error handler logs 5xx errors.
      console.error('[nitro] request failed', error);
    },
    onAfterResponse: (event, response) =>
      callHook('afterResponse', event, response),
  });
  return {
    h3App,
    hooks: {
      hook: (name: string, fn: Hook) => {
        hooks.set(name, [...(hooks.get(name) ?? []), fn]);
      },
      has: (name: string) => hooks.has(name),
    },
    close: () => callHook('close'),
  };
}

async function listen(handler: http.RequestListener) {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { server, url: `http://127.0.0.1:${port}` };
}

async function loadPlugin() {
  vi.resetModules();
  const { default: plugin } = await import('../plugins/00.otel');
  // `defineNitroPlugin` is mocked to return the plugin, which takes the fake app.
  return (app: ReturnType<typeof createNitroApp>) =>
    Reflect.apply(plugin, undefined, [app]);
}

/** Runs the plugin and waits for the SDK it imports lazily. */
async function startPlugin(app: ReturnType<typeof createNitroApp>) {
  (await loadPlugin())(app);
  await vi.waitFor(() => expect(exported.started).toBe(true));
}

const CONSOLE_METHODS = [
  'trace',
  'debug',
  'info',
  'log',
  'warn',
  'error',
] as const;

describe('00.otel', () => {
  const saved = new Map(CONSOLE_METHODS.map((m) => [m, console[m]] as const));
  const servers: http.Server[] = [];

  beforeEach(() => {
    for (const name of [
      'OTEL_EXPORTER_OTLP_ENDPOINT',
      'OTEL_EXPORTER_OTLP_LOGS_ENDPOINT',
      'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT',
      'OTEL_EXPORTER_OTLP_METRICS_ENDPOINT',
      'OTEL_SDK_DISABLED',
      'OTEL_SERVICE_NAME',
      'OTEL_RESOURCE_ATTRIBUTES',
    ]) {
      vi.stubEnv(name, '');
    }
    // Keeps the diag logger at its default instead of printing SDK warnings.
    vi.stubEnv('OTEL_LOG_LEVEL', 'none');
  });

  afterEach(async () => {
    for (const [method, original] of saved) console[method] = original;
    const { shutdownOtel } = await import('../otel/sdk');
    await shutdownOtel();
    await Promise.all(
      servers
        .splice(0)
        .map((server) => new Promise((resolve) => server.close(resolve))),
    );
    vi.unstubAllEnvs();
    exported.started = false;
    exported.spans.length = 0;
    exported.logs.length = 0;
  });

  it('starts nothing and leaves the console and handler alone without an endpoint', async () => {
    const app = createNitroApp();
    const handler = app.h3App.handler;
    const log = console.log;

    (await loadPlugin())(app);

    const { isOtelExportEnabled } = await import('../utils/otel-env');
    expect(isOtelExportEnabled()).toBe(false);
    expect(console.log).toBe(log);
    expect(app.h3App.handler).toBe(handler);
    expect(app.hooks.has('close')).toBe(false);
  });

  it('is enabled by any signal-specific endpoint, and off when OTEL_SDK_DISABLED is true', async () => {
    const { isOtelExportEnabled } = await import('../utils/otel-env');
    vi.stubEnv(
      'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT',
      'http://localhost:4318/v1/traces',
    );
    expect(isOtelExportEnabled()).toBe(true);
    vi.stubEnv('OTEL_SDK_DISABLED', 'true');
    expect(isOtelExportEnabled()).toBe(false);
  });

  describe('with an endpoint', () => {
    beforeEach(() => {
      vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318');
    });

    /** afterResponse, which ends the request span, may run after the client has the response. */
    async function closeAfterRequests(
      app: ReturnType<typeof createNitroApp>,
      count = 1,
    ) {
      await vi.waitFor(() =>
        expect(
          exported.spans.filter((s) => s.kind === SpanKind.SERVER),
        ).toHaveLength(count),
      );
      await app.close();
    }

    async function startApp(
      routes: (router: ReturnType<typeof createRouter>) => void,
    ) {
      const app = createNitroApp();
      await startPlugin(app);
      const router = createRouter();
      routes(router);
      app.h3App.use(router);
      const { server, url } = await listen(toNodeListener(app.h3App));
      servers.push(server);
      return { app, url };
    }

    it('exports console calls, printing only warnings and errors', async () => {
      const info = vi.spyOn(console, 'info').mockImplementation(() => {});
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const app = createNitroApp();
      await startPlugin(app);

      console.info('hello');
      console.warn('\x1b[31mred\x1b[0m', { a: 1 });
      await app.close();

      expect(exported.logs).toHaveLength(2);
      const [, record] = exported.logs;
      expect(record!.instrumentationScope.name).toBe('console');
      expect(record!.severityText).toBe('WARN');
      expect(record!.severityNumber).toBe(13);
      expect(record!.body).toBe('red { a: 1 }');
      expect(info).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith('\x1b[31mred\x1b[0m', { a: 1 });
    });

    it('maps an Error argument to exception attributes', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const app = createNitroApp();
      await startPlugin(app);

      console.error('failed', new RangeError('bad'));
      await app.close();

      expect(exported.logs[0]!.severityText).toBe('ERROR');
      expect(exported.logs[0]!.attributes).toMatchObject({
        'exception.type': 'RangeError',
        'exception.message': 'bad',
      });
      expect(exported.logs[0]!.attributes['exception.stacktrace']).toContain(
        'bad',
      );
    });

    it('keeps the console when OTEL_LOGS_EXPORTER is none', async () => {
      vi.stubEnv('OTEL_LOGS_EXPORTER', 'none');
      const log = console.log;
      const app = createNitroApp();
      await startPlugin(app);

      const { isOtelLogExportActive } = await import('../otel/sdk');
      expect(isOtelLogExportActive()).toBe(false);
      expect(console.log).toBe(log);
      expect(app.hooks.has('close')).toBe(true);
    });

    it('records no requests when traces and metrics are none', async () => {
      vi.stubEnv('OTEL_TRACES_EXPORTER', 'none');
      vi.stubEnv('OTEL_METRICS_EXPORTER', 'none');
      const { app, url } = await startApp((router) => {
        router.get(
          '/ping',
          defineEventHandler(() => 'pong'),
        );
      });

      expect(await (await fetch(`${url}/ping`)).text()).toBe('pong');
      const otel = await import('../otel/sdk');
      expect(otel.isOtelTraceExportActive()).toBe(false);
      expect(otel.isOtelMetricExportActive()).toBe(false);
      expect(otel.isOtelLogExportActive()).toBe(true);
      expect(propagation.fields()).toEqual([]);
      await app.close();
      expect(exported.spans).toHaveLength(0);
    });

    it('records metrics but propagates no trace context when traces are none', async () => {
      vi.stubEnv('OTEL_TRACES_EXPORTER', 'none');
      const { app, url } = await startApp((router) => {
        router.get(
          '/ping',
          defineEventHandler(() => 'pong'),
        );
      });

      await (await fetch(`${url}/ping`)).text();
      await vi.waitFor(async () => {
        await metricReader.forceFlush();
        const names = metricExporter
          .getMetrics()
          .flatMap((r) => r.scopeMetrics.flatMap((s) => s.metrics))
          .map((m) => m.descriptor.name);
        expect(names).toContain('http.server.request.duration');
      });
      await app.close();

      expect(propagation.fields()).toEqual([]);
      expect(exported.spans).toHaveLength(0);
    });

    it('samples traces as OTEL_TRACES_SAMPLER says', async () => {
      vi.stubEnv('OTEL_TRACES_SAMPLER', 'always_off');
      const { app, url } = await startApp((router) => {
        router.get(
          '/ping',
          defineEventHandler(() => 'pong'),
        );
      });

      await (await fetch(`${url}/ping`)).text();
      await vi.waitFor(async () => {
        await metricReader.forceFlush();
        expect(metricExporter.getMetrics()).not.toHaveLength(0);
      });
      await app.close();

      expect(exported.spans).toHaveLength(0);
    });

    it('restores the console and flushes pending records on close', async () => {
      const original = console.log;
      const app = createNitroApp();
      await startPlugin(app);

      console.log('pending');
      expect(console.log).not.toBe(original);
      await app.close();

      expect(console.log).toBe(original);
      expect(exported.logs.map((r) => r.body)).toEqual(['pending']);
    });

    it('tags telemetry with the resource attributes from the environment', async () => {
      vi.stubEnv(
        'OTEL_RESOURCE_ATTRIBUTES',
        'service.name=geins-studio,deployment.environment.name=test',
      );
      const app = createNitroApp();
      await startPlugin(app);

      console.info('hello');
      await app.close();

      expect(exported.logs[0]!.resource.attributes).toMatchObject({
        'service.name': 'geins-studio',
        'deployment.environment.name': 'test',
        'telemetry.sdk.name': 'opentelemetry',
        'process.pid': process.pid,
      });
    });

    it('opens a SERVER span per request, named by the matched route', async () => {
      const { app, url } = await startApp((router) => {
        router.get(
          '/api/items/:id',
          defineEventHandler(() => ({ ok: true })),
        );
      });

      const response = await fetch(`${url}/api/items/7?secret=1`);
      expect(response.status).toBe(200);
      await closeAfterRequests(app);

      const server = exported.spans.find((s) => s.kind === SpanKind.SERVER);
      expect(server).toBeDefined();
      expect(server!.name).toBe('GET /api/items/:id');
      expect(server!.attributes).toMatchObject({
        'http.request.method': 'GET',
        'http.route': '/api/items/:id',
        'url.path': '/api/items/7',
        'url.scheme': 'http',
        'http.response.status_code': 200,
      });
      expect(server!.status.code).toBe(SpanStatusCode.UNSET);
    });

    it('names a catch-all API route by its path, with ids and query values masked', async () => {
      const { app, url } = await startApp((router) => {
        router.get(
          '/api/**',
          defineEventHandler(() => ({ ok: true })),
        );
      });

      await (
        await fetch(
          `${url}/api/wholesale/sales-reps/rep-1/accounts?search=jane%40example.com&fields=name`,
        )
      ).text();
      await closeAfterRequests(app);

      const [server] = exported.spans;
      expect(server!.name).toBe('GET /api/wholesale/sales-reps/{id}/accounts');
      expect(server!.attributes).toMatchObject({
        'http.route': '/api/wholesale/sales-reps/{id}/accounts',
        'url.path': '/api/wholesale/sales-reps/rep-1/accounts',
        'url.query': 'search=***&fields=name',
      });
    });

    it('names a refused API path by the catch-all route', async () => {
      const { app, url } = await startApp((router) => {
        router.get(
          '/api/**',
          defineEventHandler(() => {
            throw createError({ statusCode: 404 });
          }),
        );
      });

      expect((await fetch(`${url}/api/some/random/words`)).status).toBe(404);
      await closeAfterRequests(app);

      const server = exported.spans.find((s) => s.kind === SpanKind.SERVER);
      expect(server!.name).toBe('GET /api/**');
      expect(server!.attributes['http.route']).toBe('/api/**');
    });

    it('traces neither static files nor the health check, nor their fetch calls', async () => {
      const upstream = await listen((_req, res) => res.end('{}'));
      servers.push(upstream.server);
      const { app, url } = await startApp((router) => {
        router.get(
          '/api/health',
          defineEventHandler(async () => {
            await (await fetch(`${upstream.url}/v1/health`)).text();
            return { status: 'ok' };
          }),
        );
        router.get(
          '/_nuxt/**',
          defineEventHandler(() => 'asset'),
        );
        router.get(
          '/api/ping',
          defineEventHandler(() => 'pong'),
        );
      });

      await (await fetch(`${url}/api/health`)).text();
      await (await fetch(`${url}/_nuxt/entry.js`)).text();
      await (await fetch(`${url}/api/ping`)).text();
      await closeAfterRequests(app);

      // The test's own requests are traced too, as CLIENT spans without a parent.
      expect(
        exported.spans
          .filter((s) => s.kind === SpanKind.SERVER)
          .map((s) => s.name),
      ).toEqual(['GET /api/ping']);
      expect(
        exported.spans.some((s) => s.attributes['url.path'] === '/v1/health'),
      ).toBe(false);
    });

    it('marks a failed request ERROR and records the exception', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { app, url } = await startApp((router) => {
        router.get(
          '/api/boom',
          defineEventHandler(() => {
            throw createError({ statusCode: 502, statusMessage: 'Bad' });
          }),
        );
        router.get(
          '/api/missing',
          defineEventHandler(() => {
            throw createError({ statusCode: 404 });
          }),
        );
      });

      expect((await fetch(`${url}/api/boom`)).status).toBe(502);
      expect((await fetch(`${url}/api/missing`)).status).toBe(404);
      await closeAfterRequests(app, 2);

      const [boom, missing] = ['/api/boom', '/api/missing'].map((route) =>
        exported.spans.find((s) => s.attributes['http.route'] === route),
      );
      expect(boom!.status.code).toBe(SpanStatusCode.ERROR);
      expect(boom!.attributes['http.response.status_code']).toBe(502);
      expect(boom!.events.map((e) => e.name)).toContain('exception');
      expect(missing!.status.code).toBe(SpanStatusCode.UNSET);
    });

    it('parents outgoing fetch spans and logs to the request span', async () => {
      const upstream = await listen((_req, res) => res.end('{}'));
      servers.push(upstream.server);
      const { app, url } = await startApp((router) => {
        router.get(
          '/api/proxy',
          defineEventHandler(async () => {
            await new Promise((resolve) => setTimeout(resolve, 5));
            const body = await (
              await fetch(
                `${upstream.url}/v1/x?search=jane%40example.com&fields=id`,
              )
            ).json();
            console.info('proxied');
            return body;
          }),
        );
      });

      expect((await fetch(`${url}/api/proxy`)).status).toBe(200);
      await closeAfterRequests(app);

      const server = exported.spans.find((s) => s.kind === SpanKind.SERVER);
      const client = exported.spans.find(
        (s) =>
          s.kind === SpanKind.CLIENT && s.attributes['url.path'] === '/v1/x',
      );
      expect(client).toBeDefined();
      expect(client!.attributes['url.full']).toBe(
        `${upstream.url}/v1/x?search=***&fields=id`,
      );
      expect(client!.attributes['url.query']).toBe('search=***&fields=id');
      expect(client!.spanContext().traceId).toBe(server!.spanContext().traceId);
      expect(client!.parentSpanContext?.spanId).toBe(
        server!.spanContext().spanId,
      );

      const log = exported.logs.find((r) => r.body === 'proxied');
      expect(log!.spanContext?.traceId).toBe(server!.spanContext().traceId);
      expect(log!.spanContext?.spanId).toBe(server!.spanContext().spanId);
    });

    it('logs written by the error handler carry the request trace', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { app, url } = await startApp((router) => {
        router.get(
          '/api/boom',
          defineEventHandler(() => {
            throw new Error('kaput');
          }),
        );
      });

      expect((await fetch(`${url}/api/boom`)).status).toBe(500);
      await closeAfterRequests(app);

      const server = exported.spans.find((s) => s.kind === SpanKind.SERVER);
      const log = exported.logs.find((r) =>
        String(r.body).includes('request failed'),
      );
      expect(log!.spanContext?.traceId).toBe(server!.spanContext().traceId);
      expect(server!.attributes['error.type']).toBe('Error');
    });

    it('records http.server.request.duration per route and status', async () => {
      const { app, url } = await startApp((router) => {
        router.get(
          '/api/ping',
          defineEventHandler(() => ({ status: 'ok' })),
        );
      });

      await (await fetch(`${url}/api/ping`)).text();
      // afterResponse, which records the duration, may run after the client has the body.
      const metrics = await vi.waitFor(async () => {
        await metricReader.forceFlush();
        const all = metricExporter
          .getMetrics()
          .flatMap((r) => r.scopeMetrics.flatMap((s) => s.metrics));
        expect(
          all.some((m) => m.descriptor.name === 'http.server.request.duration'),
        ).toBe(true);
        return all;
      });
      await app.close();

      const duration = metrics.find(
        (m) => m.descriptor.name === 'http.server.request.duration',
      );
      expect(duration!.descriptor.unit).toBe('s');
      expect(duration!.dataPoints[0]!.attributes).toMatchObject({
        'http.request.method': 'GET',
        'http.route': '/api/ping',
        'http.response.status_code': 200,
      });
      expect(
        metrics.some((m) => m.descriptor.name.startsWith('nodejs.eventloop')),
      ).toBe(true);
    });
  });
});
