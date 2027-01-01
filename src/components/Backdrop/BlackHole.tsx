import { useEffect, useRef } from "react";
import { BAND, COVER, DEVELOP, LIGHT, TRACE } from "./blackHoleShaders";

const MAX_DPR = 1.5;
const MAX_PIXELS = 1_600_000;
const SETTLE_MS = 160;
/** How finely the unrolled band of rings is sampled, for each pixel it covers on the screen */
const BAND_ROWS_PER_PIXEL = 6;
const BAND_COLUMNS_PER_PIXEL = 2.5;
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
  let bandPaths: WebGLTexture[] = [];
  let band: WebGLTexture | null = null;
  let bandSize = [1, 1];
  let pixelsPerRadius = 0;
  let centre = [0, 0];
  const pathsTarget = gl.createFramebuffer();
  const litTarget = gl.createFramebuffer();
  const bandPathsTarget = gl.createFramebuffer();
  const bandTarget = gl.createFramebuffer();

  const picture = (
    format: number,
    [width, height]: number[],
    { levels = 1, smooth = false } = {},
  ) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, width, height);
    for (const [name, value] of [
      [
        gl.TEXTURE_MIN_FILTER,
        levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : smooth ? gl.LINEAR : gl.NEAREST,
      ],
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
  const uSize = uniform(develop, "uSize");
  const lightAt = {
    time: uniform(light, "uTime"),
    centre: uniform(light, "uCentre"),
    pixelsPerRadius: uniform(light, "uPixelsPerRadius"),
  };
  gl.useProgram(light);
  ["uFirstTwo", "uThirdAndLeaving", "uBand"].forEach((name, unit) =>
    gl.uniform1i(uniform(light, name), unit),
  );

  const tracePaths = (
    target: WebGLFramebuffer,
    format: number,
    size: number[],
    bandBeingTraced: number[],
  ) => {
    const made = [0, 1].map(() => picture(format, size));
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    made.forEach((texture, slot) => attach(slot, texture));
    gl.drawBuffers(made.map((_, slot) => gl.COLOR_ATTACHMENT0 + slot));
    gl.viewport(0, 0, size[0], size[1]);
    gl.useProgram(trace);
    gl.uniform2f(uniform(trace, "uCentre"), centre[0], centre[1]);
    gl.uniform1f(uniform(trace, "uPixelsPerRadius"), pixelsPerRadius);
    gl.uniform2f(
      uniform(trace, "uBandSize"),
      bandBeingTraced[0],
      bandBeingTraced[1],
    );
    cover();
    return made;
  };

  const resize = (w: number, h: number) => {
    const scale = Math.min(
      window.devicePixelRatio,
      MAX_DPR,
      Math.sqrt(MAX_PIXELS / (w * h)),
    );
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const size = [canvas.width, canvas.height];

    for (const old of [...paths, ...bandPaths, lit, band]) {
      gl.deleteTexture(old);
    }
    gl.activeTexture(gl.TEXTURE0);
    const at = framing(w, h);
    centre = [at.x * size[0], (1 - at.y) * size[1]];
    pixelsPerRadius = (at.shadow * scale) / SHADOW_RADII;
    bandSize = [
      2 * Math.PI * BAND.outer * BAND_COLUMNS_PER_PIXEL,
      (BAND.outer - BAND.inner) * BAND_ROWS_PER_PIXEL,
    ].map((perRadius) => Math.ceil(perRadius * pixelsPerRadius));
    paths = tracePaths(pathsTarget, gl.RGBA32F, size, [0, 0]);
    bandPaths = tracePaths(bandPathsTarget, gl.RGBA16F, bandSize, bandSize);

    band = picture(gl.RGBA16F, bandSize, { smooth: true });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bandTarget);
    attach(0, band);

    const levels = 1 + Math.floor(Math.log2(Math.max(...size)));
    lit = picture(gl.RGBA16F, size, { levels, smooth: true });
    gl.bindFramebuffer(gl.FRAMEBUFFER, litTarget);
    attach(0, lit);
  };

  const bind = (textures: (WebGLTexture | null)[]) =>
    textures.forEach((texture, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });

  const draw = (seconds: number) => {
    gl.useProgram(light);
    gl.uniform1f(lightAt.time, seconds);
    gl.uniform2f(lightAt.centre, centre[0], centre[1]);

    gl.bindFramebuffer(gl.FRAMEBUFFER, bandTarget);
    gl.viewport(0, 0, bandSize[0], bandSize[1]);
    gl.uniform1f(lightAt.pixelsPerRadius, 0);
    bind([...bandPaths, null]);
    cover();

    gl.bindFramebuffer(gl.FRAMEBUFFER, litTarget);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(lightAt.pixelsPerRadius, pixelsPerRadius);
    bind([...paths, band]);
    cover();

    bind([lit]);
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
