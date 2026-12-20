/**
 * Detects software WebGL renderers (SwiftShader, llvmpipe, WARP) by inspecting
 * the GPU renderer string rather than user-agent heuristics.
 * Used strictly for rendering cost (pixel ratio, shadows, frame pacing).
 */
let cachedSoftwareGl: boolean | null = null;

export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (gl && 'getExtension' in gl) {
      (gl as WebGLRenderingContext).getExtension('WEBGL_lose_context')?.loseContext();
    }
    return Boolean(gl);
  } catch {
    return false;
  }
}

/**
 * Waits for the GPU/CPU WebGL command queue to finish before scheduling the
 * next frame via setTimeout so software WebGL never starves the main thread.
 */
export function scheduleAfterDraw(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  cb: () => void,
  registerTimer: (id: number) => void,
  pauseMs = 80,
): void {
  const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  if (!isWebGL2) {
    registerTimer(window.setTimeout(cb, Math.max(pauseMs, 90)));
    return;
  }
  const gl2 = gl as WebGL2RenderingContext;
  const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl2.flush();
  const poll = () => {
    const state = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.SIGNALED;
    if (state === gl2.UNSIGNALED) {
      registerTimer(window.setTimeout(poll, 8));
    } else {
      if (sync) gl2.deleteSync(sync);
      registerTimer(window.setTimeout(cb, pauseMs));
    }
  };
  registerTimer(window.setTimeout(poll, 8));
}
