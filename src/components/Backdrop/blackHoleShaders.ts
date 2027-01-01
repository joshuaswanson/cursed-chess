/**
 * The band round the shadow, in Schwarzschild radii, where light that has
 * looped the hole piles up in rings thinner than a pixel. It is drawn unrolled,
 * angle across and radius up, with many rows to each pixel of the screen.
 */
export const BAND = { inner: 2.45, outer: 3.3 };
const BAND_GLSL = `
const float BAND_INNER = ${BAND.inner.toFixed(2)};
const float BAND_OUTER = ${BAND.outer.toFixed(2)};
const float TAU = 6.2831853;`;

/** One triangle over the whole canvas */
export const COVER = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

/**
 * Follows the light reaching each pixel backward round the hole, along the
 * geodesics of a Schwarzschild black hole. Lengths are in Schwarzschild radii.
 * Writes the first three places it passes through the disc's plane, and the
 * direction it finally leaves in, if it does. The camera never moves, so this is drawn
 * once for each size of the window.
 */
export const TRACE = `#version 300 es
precision highp float;
uniform vec2 uCentre;
uniform float uPixelsPerRadius;
/** The size of the unrolled band when that is being traced, or else nothing */
uniform vec2 uBandSize;
${BAND_GLSL}
layout(location = 0) out vec4 firstTwo;
layout(location = 1) out vec4 thirdAndLeaving;

const float CAMERA_DISTANCE = 42.0;
const float CAMERA_HEIGHT = 0.165;
const float ROLL = -0.2;
const float NOWHERE = 999.0;

/** A direction folded flat into two numbers, each from -1 to 1 */
vec2 folded(vec3 d) {
  d /= abs(d.x) + abs(d.y) + abs(d.z);
  vec2 side = vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0);
  return d.z >= 0.0 ? d.xy : (1.0 - abs(d.yx)) * side;
}

void main() {
  bool band = uBandSize.x > 0.0;
  vec2 screen = (gl_FragCoord.xy - uCentre) / uPixelsPerRadius;
  if (band) {
    vec2 at = gl_FragCoord.xy / uBandSize;
    screen = mix(BAND_INNER, BAND_OUTER, at.y) * vec2(cos(at.x * TAU), sin(at.x * TAU));
  }
  float stride = band ? 0.5 : 1.0;
  float c = cos(ROLL), s = sin(ROLL);
  screen = mat2(c, s, -s, c) * screen;

  vec3 back = vec3(0.0, sin(CAMERA_HEIGHT), cos(CAMERA_HEIGHT));
  vec3 up = vec3(0.0, cos(CAMERA_HEIGHT), -sin(CAMERA_HEIGHT));
  vec3 pos = back * CAMERA_DISTANCE;
  vec3 dir = normalize(-back * CAMERA_DISTANCE + vec3(screen.x, 0.0, 0.0) + up * screen.y);

  vec3 momentum = cross(pos, dir);
  float h2 = dot(momentum, momentum);
  vec2 hits[3] = vec2[3](vec2(NOWHERE), vec2(NOWHERE), vec2(NOWHERE));
  int found = 0;
  bool captured = false;

  for (int i = 0; i < 840; i++) {
    float r = length(pos);
    if (r < 1.0) { captured = true; break; }
    if (r > CAMERA_DISTANCE * 1.2 && dot(pos, dir) > 0.0) break;
    float dt = stride * clamp(0.07 * (r - 0.6), 0.015, 1.6);
    vec3 pull = -1.5 * h2 * pos / pow(r, 5.0);
    vec3 half_ = dir + pull * dt * 0.5;
    vec3 next = pos + half_ * dt;
    float nr = length(next);
    dir = half_ - 1.5 * h2 * next / pow(nr, 5.0) * dt * 0.5;
    if (pos.y * next.y < 0.0 && found < 3) {
      hits[found++] = mix(pos, next, pos.y / (pos.y - next.y)).xz;
    }
    pos = next;
  }
  firstTwo = vec4(hits[0], hits[1]);
  thirdAndLeaving = vec4(hits[2], captured ? vec2(NOWHERE) : folded(dir));
}`;

/** The gas and the sky, lit afresh each frame along the paths already traced */
export const LIGHT = `#version 300 es
precision highp float;
uniform sampler2D uFirstTwo;
uniform sampler2D uThirdAndLeaving;
uniform sampler2D uBand;
/** Nothing while the band itself is being lit */
uniform float uPixelsPerRadius;
uniform vec2 uCentre;
uniform float uTime;
out vec4 colour;
${BAND_GLSL}
const float INNER = 2.6;
const float OUTER = 14.0;
/** How long the gas shears before a fresh pattern has taken its place */
const float SHEAR_SECONDS = 9.0;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

/** Smooth noise that repeats every so many cells round the disc, so it has no seam */
float ringNoise(vec2 p, float cells) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a0 = mod(i.y, cells), a1 = mod(i.y + 1.0, cells);
  return mix(
    mix(hash(vec2(i.x, a0)), hash(vec2(i.x + 1.0, a0)), f.x),
    mix(hash(vec2(i.x, a1)), hash(vec2(i.x + 1.0, a1)), f.x), f.y);
}

float gas(float r, float angle, float seed) {
  float turn = angle / TAU;
  float cloud = 0.0, weight = 0.5, across = 1.6, around = 7.0;
  for (int i = 0; i < 5; i++) {
    cloud += weight * ringNoise(vec2(r * across + seed, turn * around), around);
    weight *= 0.55;
    across *= 2.3;
    around *= 2.0;
  }
  return cloud;
}

/** How fast the gas goes round, in radians a second: fastest close in */
float spinAt(float r) { return 6.5 * pow(r, -1.5); }

/** Knots of hotter gas, each going round on its own orbit and trailing a tail */
float knots(float r, float angle) {
  float sum = 0.0;
  for (int i = 0; i < 6; i++) {
    float n = float(i);
    float orbit = 3.3 + n * 1.15;
    float behind = mod(angle + spinAt(orbit) * uTime + n * 2.4, TAU);
    float off = (r - orbit - 0.12 * sin(behind * 2.0)) / (0.16 + 0.035 * n);
    float tail = exp(-behind * 1.5) * smoothstep(0.0, 0.1, behind);
    sum += exp(-off * off) * tail * (0.75 + 0.25 * sin(uTime * 0.7 + n * 1.9));
  }
  return sum;
}

vec3 glowAt(float heat) {
  vec3 ember = vec3(0.55, 0.06, 0.008);
  vec3 orange = vec3(1.0, 0.36, 0.07);
  vec3 gold = vec3(1.0, 0.72, 0.36);
  vec3 white = vec3(1.0, 0.95, 0.9);
  vec3 blue = vec3(0.78, 0.88, 1.0);
  vec3 c = mix(ember, orange, smoothstep(0.1, 0.42, heat));
  c = mix(c, gold, smoothstep(0.38, 0.72, heat));
  c = mix(c, white, smoothstep(0.68, 1.1, heat));
  return mix(c, blue, smoothstep(1.15, 1.9, heat));
}

/** The light of the disc at a point of it, and how much it hides what is behind */
vec4 disc(vec2 at) {
  float r = length(at);
  if (r < INNER || r > OUTER) return vec4(0.0);
  float angle = atan(at.y, at.x);
  float spin = spinAt(r);

  // Two patterns take turns, each fading out before it has sheared to threads
  float phase = fract(uTime / SHEAR_SECONDS);
  float other = fract(phase + 0.5);
  float one = gas(r, angle + spin * (phase - 0.5) * SHEAR_SECONDS, 0.0);
  float two = gas(r, angle + spin * (other - 0.5) * SHEAR_SECONDS, 41.0);
  float share = abs(phase * 2.0 - 1.0);
  float cloud = mix(one, two, share);
  cloud = (cloud - 0.48) / sqrt(share * share + (1.0 - share) * (1.0 - share)) + 0.5;
  float hot = knots(r, angle);
  float wisps = min(1.4, smoothstep(0.3, 0.8, cloud) + 0.7 * hot);

  float rim = smoothstep(INNER, INNER + 0.7, r);
  float thinning = pow(1.0 - smoothstep(INNER + 1.0, OUTER, r), 1.5);
  float density = rim * thinning * mix(0.1, 1.4, wisps);

  // Gas coming toward us is brighter and bluer, and light climbing out is dimmed
  vec3 toCamera = normalize(vec3(-at.x, 6.9, 41.4 - at.y));
  vec3 heading = vec3(at.y, 0.0, -at.x) / r;
  float speed = sqrt(0.5 / (r - 1.0));
  float shift = sqrt(1.0 - 1.0 / r) * sqrt(1.0 - speed * speed) /
    (1.0 - speed * dot(heading, toCamera));

  float heat = 1.12 * pow(INNER / r, 0.75) * shift * mix(0.6, 1.15, wisps);
  float power = 2.1 * pow(INNER / r, 1.1) * pow(shift, 2.6);
  power *= 1.0 + 1.3 * hot;
  return vec4(glowAt(heat) * power * density, clamp(density * 1.15, 0.0, 0.97));
}

vec3 unfolded(vec2 f) {
  vec3 d = vec3(f, 1.0 - abs(f.x) - abs(f.y));
  vec2 side = vec2(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0);
  if (d.z < 0.0) d.xy = (1.0 - abs(d.yx)) * side;
  return normalize(d);
}

vec3 starsIn(vec3 dir, float cells, float chance, float size) {
  vec3 p = dir * cells;
  vec3 cell = floor(p);
  vec3 dice = hash3(cell);
  if (dice.x > chance) return vec3(0.0);
  vec3 place = 0.25 + 0.5 * hash3(cell + 17.0);
  float away = length(fract(p) - place);
  float twinkle = 0.85 + 0.15 * sin(uTime * (0.6 + dice.y * 1.8) + dice.z * TAU);
  vec3 tint = mix(vec3(1.0, 0.74, 0.5), vec3(0.72, 0.84, 1.0), dice.z);
  return tint * exp(-away * away / (size * size)) * (0.25 + 2.2 * pow(dice.y, 5.0)) * twinkle;
}

float smoothNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  #define AT(a, b, c) hash3(i + vec3(a, b, c)).x
  return mix(
    mix(mix(AT(0,0,0), AT(1,0,0), f.x), mix(AT(0,1,0), AT(1,1,0), f.x), f.y),
    mix(mix(AT(0,0,1), AT(1,0,1), f.x), mix(AT(0,1,1), AT(1,1,1), f.x), f.y), f.z);
}

vec3 sky(vec3 dir) {
  vec3 light = 1.6 * starsIn(dir, 60.0, 0.12, 0.035) + 0.8 * starsIn(dir, 120.0, 0.2, 0.06);
  float band = dot(dir, normalize(vec3(0.45, 0.8, -0.1)));
  float dust = smoothNoise(dir * 5.0) * 0.6 + smoothNoise(dir * 13.0) * 0.3 + smoothNoise(dir * 31.0) * 0.1;
  float haze = exp(-band * band * 14.0) * smoothstep(0.3, 0.8, dust);
  return light + haze * mix(vec3(0.03, 0.01, 0.006), vec3(0.018, 0.016, 0.028), dust);
}

/** What one pixel takes in of the unrolled band: every row it covers, the middle ones most */
vec3 bandLight(vec2 out_) {
  float turn = atan(out_.y, out_.x) / TAU;
  float pixel = 1.0 / (uPixelsPerRadius * (BAND_OUTER - BAND_INNER));
  float row = (length(out_) - BAND_INNER) / (BAND_OUTER - BAND_INNER);
  float beside = 0.25 / (TAU * length(out_) * uPixelsPerRadius);
  vec3 sum = vec3(0.0);
  float weights = 0.0;
  for (int i = -7; i <= 7; i++) {
    float off = float(i) / 8.0;
    float weight = 1.0 - abs(off);
    float y = row + off * pixel;
    sum += weight * 0.5 *
      (textureLod(uBand, vec2(turn - beside, y), 0.0).rgb + textureLod(uBand, vec2(turn + beside, y), 0.0).rgb);
    weights += weight;
  }
  return sum / weights;
}

vec3 pathLight() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 firstTwo = texelFetch(uFirstTwo, at, 0);
  vec4 third = texelFetch(uThirdAndLeaving, at, 0);
  vec3 light = vec3(0.0);
  float through = 1.0;
  vec2 hits[3] = vec2[3](firstTwo.xy, firstTwo.zw, third.xy);
  for (int i = 0; i < 3; i++) {
    vec4 d = disc(hits[i]);
    light += through * d.rgb;
    through *= 1.0 - d.a;
  }
  if (third.z < 2.0) {
    // The whole sky wheels slowly by, its stars sliding round the hole as they pass behind it
    float turn = uTime * 0.012;
    vec3 dir = unfolded(third.zw);
    dir.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * dir.xz;
    light += through * sky(dir);
  }
  return light;
}

void main() {
  float share = 0.0;
  vec2 out_ = vec2(0.0);
  if (uPixelsPerRadius > 0.0) {
    out_ = (gl_FragCoord.xy - uCentre) / uPixelsPerRadius;
    float away = length(out_);
    share = smoothstep(BAND_INNER + 0.03, BAND_INNER + 0.1, away) *
      (1.0 - smoothstep(BAND_OUTER - 0.25, BAND_OUTER - 0.05, away));
  }
  vec3 light = vec3(0.0);
  if (share < 1.0) light += (1.0 - share) * pathLight();
  if (share > 0.0) light += share * bandLight(out_);
  colour = vec4(light, 1.0);
}`;

/** The glare round the brightest gas, and the film the picture is taken on */
export const DEVELOP = `#version 300 es
precision highp float;
uniform sampler2D uLight;
uniform vec2 uSize;
out vec4 colour;

vec3 blurred(vec2 uv, float level) {
  vec2 reach = exp2(level) / uSize;
  vec3 sum = vec3(0.0);
  for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++)
      sum += textureLod(uLight, uv + vec2(x, y) * reach * 0.75, level).rgb *
        float((2 - abs(x)) * (2 - abs(y)));
  return sum / 16.0;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 light = textureLod(uLight, uv, 0.5).rgb;
  light += 0.10 * blurred(uv, 2.0) + 0.09 * blurred(uv, 4.0) +
    0.08 * blurred(uv, 5.0) + 0.07 * blurred(uv, 6.0);
  light *= 0.9;
  light = light * (2.51 * light + 0.03) / (light * (2.43 * light + 0.59) + 0.14);
  light = pow(clamp(light, 0.0, 1.0), vec3(1.0 / 2.2));
  // A little grain, so the dark glows fade without bands
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  colour = vec4(light + (grain - 0.5) / 255.0, 1.0);
}`;
