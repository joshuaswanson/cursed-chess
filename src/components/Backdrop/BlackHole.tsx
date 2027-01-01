import { useEffect, useRef } from "react";
import { COVER, DEVELOP, LIGHT, TRACE } from "./blackHoleShaders";

const MAX_DPR = 1.5;
const MAX_PIXELS = 1_600_000;
const SETTLE_MS = 160;
/** The shadow's radius, in Schwarzschild radii */
const SHADOW_RADII = 2.6;

/** Where the hole sits, as shares of the window from its top left, and how big its shadow is in CSS pixels */
function framing(w: number, h: number) {
  return h > w
    ? { x: 0.5, y: 0.9, shadow: w * 0.15 }
    : { x: 0.8, y: 0.74, shadow: Math.min(w, h) * 0.115 };
}

function program(gl: WebGL2RenderingContext, fragment: string) {
  const made = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, COVER],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (gl.getProgramParameter(made, gl.LINK_STATUS)) return made;
  for (const shader of gl.getAttachedShaders(made) ?? []) {
    console.error(gl.getShaderInfoLog(shader));
  }
  return null;
}

/** Sets the black hole going on a canvas, and gives back how to draw it at a size and at a moment */
function blackHole(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  const trace = program(gl, TRACE);
  const light = program(gl, LIGHT);
  const develop = program(gl, DEVELOP);
  if (!trace || !light || !develop) return null;
  gl.bindVertexArray(gl.createVertexArray());

  let paths: WebGLTexture[] = [];
  let lit: WebGLTexture | null = null;
  const pathsTarget = gl.createFramebuffer();
  const litTarget = gl.createFramebuffer();

  const picture = (format: number, levels: number) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, canvas.width, canvas.height);
    const smooth = levels > 1;
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
    return texture;
  };
  const attach = (slot: number, texture: WebGLTexture) =>
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0 + slot,
      gl.TEXTURE_2D,
      texture,
      0,
    );
  const cover = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const uniform = (of: WebGLProgram, name: string) =>
    gl.getUniformLocation(of, name);
  const uTime = uniform(light, "uTime");
  const uSize = uniform(develop, "uSize");
  gl.useProgram(light);
  ["uFirstTwo", "uThirdAndLeaving"].forEach((name, unit) =>
    gl.uniform1i(uniform(light, name), unit),
  );

  const resize = (w: number, h: number) => {
    const scale = Math.min(
      window.devicePixelRatio,
      MAX_DPR,
      Math.sqrt(MAX_PIXELS / (w * h)),
    );
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);

    for (const old of [...paths, lit]) gl.deleteTexture(old);
    gl.activeTexture(gl.TEXTURE0);
    paths = [0, 1].map(() => picture(gl.RGBA32F, 1));
    gl.bindFramebuffer(gl.FRAMEBUFFER, pathsTarget);
    paths.forEach((texture, slot) => attach(slot, texture));
    gl.drawBuffers(paths.map((_, slot) => gl.COLOR_ATTACHMENT0 + slot));

    const at = framing(w, h);
    gl.useProgram(trace);
    gl.uniform2f(
      uniform(trace, "uCentre"),
      at.x * canvas.width,
      (1 - at.y) * canvas.height,
    );
    gl.uniform1f(
      uniform(trace, "uPixelsPerRadius"),
      (at.shadow * scale) / SHADOW_RADII,
    );
    cover();

    const levels =
      1 + Math.floor(Math.log2(Math.max(canvas.width, canvas.height)));
    lit = picture(gl.RGBA16F, levels);
    gl.bindFramebuffer(gl.FRAMEBUFFER, litTarget);
    attach(0, lit);
  };

  const draw = (seconds: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, litTarget);
    gl.useProgram(light);
    gl.uniform1f(uTime, seconds);
    paths.forEach((texture, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    cover();

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, lit);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(develop);
    gl.uniform2f(uSize, canvas.width, canvas.height);
    cover();
  };

  const end = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  return { resize, draw, end };
}

/**
 * A black hole as it would really look: its disc of white-hot gas bent up
 * over and under it by its own gravity, brighter on the side rushing toward
 * us, with the stars behind smeared into rings round its shadow
 */
export function BlackHole() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const place = ref.current;
    if (!place) return;
    // A canvas that has lost its drawing context never gets it back, so each run has its own
    const canvas = document.createElement("canvas");
    canvas.className = "black-hole-canvas";
    const hole = blackHole(canvas);
    if (!hole) return;
    place.append(canvas);

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let settling: number | undefined;
    const draw = (now: number) => {
      hole.draw(now / 1000);
      if (!still) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      hole.resize(place.clientWidth, place.clientHeight);
      draw(performance.now());
    };
    start();
    const onResize = () => {
      window.clearTimeout(settling);
      settling = window.setTimeout(start, SETTLE_MS);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.clearTimeout(settling);
      cancelAnimationFrame(frame);
      hole.end();
      canvas.remove();
    };
  }, []);
  return <div ref={ref} className="black-hole" />;
}
