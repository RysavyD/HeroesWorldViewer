/**
 * Performance measurement of the 360° view (T43): frame time statistics and an optional GPU timer.
 * `frameStats` is pure (tested in Node); `GpuTimer` needs a WebGL2 context.
 */

export interface FrameStats {
  frames: number;
  /** Average FPS over the whole run (frames / time). */
  fps: number;
  /** Frame time percentiles and the worst frame, ms. */
  p50: number;
  p95: number;
  p99: number;
  worst: number;
  /** FPS of the slowest 1 % of frames ("1% low"). */
  low1: number;
}

/** Value at quantile `q` (0–1) of an ascending array, nearest rank. */
function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[i];
}

/** Statistics of frame times `dts` (ms between consecutive frames). */
export function frameStats(dts: number[]): FrameStats {
  const sorted = [...dts].sort((a, b) => a - b);
  const total = dts.reduce((s, v) => s + v, 0);
  const slowest = sorted.slice(Math.floor(sorted.length * 0.99));
  const slowAvg = slowest.length ? slowest.reduce((s, v) => s + v, 0) / slowest.length : 0;
  return {
    frames: dts.length,
    fps: total > 0 ? (dts.length * 1000) / total : 0,
    p50: quantile(sorted, 0.5),
    p95: quantile(sorted, 0.95),
    p99: quantile(sorted, 0.99),
    worst: sorted[sorted.length - 1] ?? 0,
    low1: slowAvg > 0 ? 1000 / slowAvg : 0,
  };
}

/** Result of `PanoramaView.benchmark()`. */
export interface BenchResult extends FrameStats {
  seconds: number;
  /** CPU time spent in `renderer.render()` per frame, ms (average). */
  cpuMs: number;
  /** GPU time per frame from EXT_disjoint_timer_query_webgl2, ms (average); undefined without the extension. */
  gpuMs?: number;
  /** FPS the GPU alone would allow (1000 / gpuMs) — useful when rAF is capped by the display's refresh rate. */
  gpuFps?: number;
  /** Most draw calls and triangles seen in any direction. */
  calls: number;
  triangles: number;
  /** Drawing buffer size in pixels and the pixel ratio. */
  width: number;
  height: number;
  pixelRatio: number;
  /** GPU name (WEBGL_debug_renderer_info), when the browser tells it. */
  gpu?: string;
  /** Time of the last scene build (show()), ms. */
  buildMs?: number;
}

/** Text lines of a benchmark result for the stats panel (Czech UI). */
export function benchLines(r: BenchResult): string[] {
  const f = (v: number, d = 1) => v.toFixed(d);
  return [
    `— měření ${f(r.seconds, 0)} s, otočka 360° —`,
    `FPS ⌀ ${f(r.fps)} · 1% low ${f(r.low1)}`,
    `snímek p50 ${f(r.p50)} · p95 ${f(r.p95)} · max ${f(r.worst)} ms`,
    `CPU render ${f(r.cpuMs, 2)} ms` + (r.gpuMs !== undefined ? ` · GPU ${f(r.gpuMs, 2)} ms (≈ ${f(r.gpuFps ?? 0, 0)} FPS)` : ' · GPU čas nedostupný'),
    `max draw cally ${r.calls} · trojúhelníky ${r.triangles.toLocaleString('cs-CZ')}`,
    `${r.width}×${r.height} px, pixel ratio ${f(r.pixelRatio, 2)}` + (r.buildMs !== undefined ? ` · stavba ${f(r.buildMs, 0)} ms` : ''),
    ...(r.gpu ? [r.gpu] : []),
  ];
}

interface TimerQueryExt {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

/** GPU time of rendered frames via EXT_disjoint_timer_query_webgl2 (results arrive a few frames later). */
export class GpuTimer {
  private ext: TimerQueryExt | null;
  private pending: WebGLQuery[] = [];
  private active?: WebGLQuery;
  readonly samples: number[] = [];
  private gl: WebGL2RenderingContext;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQueryExt | null;
  }

  get available(): boolean {
    return !!this.ext;
  }

  begin(): void {
    if (!this.ext || this.active) return;
    const q = this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.active = q;
  }

  end(): void {
    if (!this.ext || !this.active) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.active);
    this.active = undefined;
    this.poll();
  }

  /** Collects finished queries; a disjoint event (GPU clock change) drops them. */
  poll(): void {
    if (!this.ext) return;
    const gl = this.gl;
    const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    while (this.pending.length) {
      const q = this.pending[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
      if (!disjoint) this.samples.push(ns / 1e6);
      gl.deleteQuery(q);
      this.pending.shift();
    }
  }

  dispose(): void {
    for (const q of this.pending) this.gl.deleteQuery(q);
    this.pending = [];
  }
}
