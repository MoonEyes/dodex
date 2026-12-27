/**
 * Jauge de lave en WebGL : écoulement de lave par bruit déformé (domain warping),
 * veines incandescentes, tube de verre avec reflet, braises, et un cristal facetté à la tête.
 * Les couleurs suivent le thème (--kg-accent / --kg-secondary / --kg-highlight).
 */

const VERT = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uDpr; uniform float uTime; uniform float uPct;
uniform vec4 uTrack; // x0, x1, cy, h (px CSS)
uniform vec3 uDark; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
const float PI = 3.14159265;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.02 + vec2(17.1, 9.7); a *= 0.5; } return v; }
float sdCapsule(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float sdHex(vec2 p, float r){
  const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  p = abs(p); p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  float x0 = uTrack.x, x1 = uTrack.y, cy = uTrack.z, h = uTrack.w, r = h * 0.5;
  float t = uTime;
  float xf = x0 + uPct * (x1 - x0);
  float aa = 0.8;
  vec2 cs = uRes / uDpr;
  float ef = smoothstep(0.0, 9.0, min(min(px.x, cs.x - px.x), min(px.y, cs.y - px.y)));

  // Rail de verre sombre
  float trackD = sdCapsule(px, vec2(x0 + r, cy), vec2(x1 - r, cy), r);
  float tm = 1.0 - smoothstep(-aa, aa, trackD);
  float ny = (px.y - cy) / r;
  vec3 col = mix(vec3(0.010, 0.012, 0.028), vec3(0.035, 0.040, 0.080), smoothstep(1.0, -1.0, ny));
  col += (1.0 - smoothstep(0.0, 1.3, abs(trackD + 0.6))) * 0.10;
  float a = tm * 0.94;

  // Lave
  float fillD = sdCapsule(px, vec2(x0 + r, cy), vec2(max(xf - r, x0 + r + 0.01), cy), r);
  float fm = (1.0 - smoothstep(-aa, aa, fillD)) * step(0.004, uPct);
  vec2 p = (px - vec2(x0, cy)) / h;
  p = p * vec2(0.55, 1.3); p.x -= t * 0.22;
  vec2 q = vec2(fbm(p * 1.1 + vec2(0.0, t * 0.07)), fbm(p * 1.1 + vec2(5.2, 1.3) - t * 0.05));
  vec2 rr = vec2(fbm(p * 1.1 + 2.0 * q + vec2(1.7, 9.2) + t * 0.11), fbm(p * 1.1 + 2.0 * q + vec2(8.3, 2.8) - t * 0.09));
  float f = fbm(p * 1.1 + 2.0 * rr);
  float heat = clamp((f - 0.20) * 1.7 + length(rr) * 0.22, 0.0, 1.0);
  heat = smoothstep(0.05, 0.95, heat) * 0.84;
  float vein = 1.0 - smoothstep(0.0, 0.05, abs(f - 0.55));
  heat = clamp(heat + vein * 0.16, 0.0, 0.92);

  vec3 lava = mix(uC1 * 0.16, uC1 * 0.6, smoothstep(0.0, 0.30, heat));
  lava = mix(lava, uC1, smoothstep(0.30, 0.60, heat));
  lava = mix(lava, uC2, smoothstep(0.55, 0.85, heat));
  lava = mix(lava, uC3, smoothstep(0.80, 1.0, heat));
  lava = mix(lava, vec3(1.0), smoothstep(0.96, 1.0, heat) * 0.35);

  lava *= 0.55 + 0.45 * sqrt(max(1.0 - ny * ny, 0.0));
  lava *= 1.0 - smoothstep(0.5, 1.0, ny) * 0.45;
  lava += mix(uC3, vec3(1.0), 0.5) * exp(-pow((ny + 0.5) / 0.16, 2.0)) * 0.16;
  lava += uC2 * exp(-pow((px.x - xf) / (h * 1.3), 2.0)) * 0.28;

  // Braises
  float em = 0.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float ex = mix(x0, xf, fract(hash(vec2(fi, 1.7)) + t * 0.04 * (1.0 + fi * 0.35)));
    float ey = cy + (hash(vec2(fi, 9.0)) - 0.5) * h * 0.5 + sin(t * 2.0 + fi * 3.0) * h * 0.12;
    em += smoothstep(1.5, 0.0, length(px - vec2(ex, ey))) * (0.5 + 0.5 * sin(t * 6.0 + fi * 2.0));
  }
  lava += uC3 * em * 0.9;

  col = mix(col, lava, fm);
  a = max(a, fm);
  vec3 pre = col * a;

  // Halo de la lave
  float ga = 0.22 * ef * exp(-max(fillD, 0.0) / (h * 0.45)) * (1.0 - fm) * step(0.004, uPct);
  pre += uC1 * ga;

  // Cristal facetté à la tête
  if (uPct > 0.004) {
    float R = h * 0.62;
    vec2 gp = px - vec2(max(xf, x0 + r), cy);
    gp.y -= sin(t * 1.7) * 0.6;
    vec2 gq = gp.yx;
    float hd = sdHex(gq, R);
    float ang = atan(gp.y, gp.x);
    float sec = (ang + PI) / (PI / 3.0);
    float sc = (floor(sec) + 0.5) * (PI / 3.0) - PI;
    float lit = 0.5 + 0.5 * cos(sc + 2.36);
    vec3 facet = mix(uC1 * 0.55, uC2, lit);
    float ihd = sdHex(gq, R * 0.42);
    facet = mix(facet, mix(uC3, vec3(1.0), 0.25), (1.0 - smoothstep(-1.0, 1.0, ihd)) * (0.4 + 0.1 * sin(t * 2.0)));
    float fr = fract(sec);
    float edge = (1.0 - smoothstep(0.0, 0.07, min(fr, 1.0 - fr))) * smoothstep(0.12, 0.5, length(gp) / R);
    facet += edge * 0.3;
    float glint = exp(-pow((gp.x + gp.y * 0.6 - (mod(t * 14.0, 60.0) - 30.0) * 0.5) / (R * 0.11), 2.0));
    facet += vec3(1.0) * glint * 0.55;
    facet = mix(facet, uDark, smoothstep(-1.4, 0.0, hd) * 0.6);
    float gemA = 1.0 - smoothstep(-aa, aa, hd);
    float bloom = exp(-max(hd, 0.0) / (R * 0.7)) * 0.3 * ef * (1.0 - gemA);
    pre += uC2 * bloom;
    pre = mix(pre, facet, gemA);
    a = max(a, max(gemA, bloom * 0.5));
  }

  gl_FragColor = vec4(pre, a);
}
`;

type Rgb = [number, number, number];

function readColor(probe: HTMLElement, cssVar: string, fallback: Rgb): Rgb {
  probe.style.color = `var(${cssVar})`;
  const m = getComputedStyle(probe).color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  return m ? [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255] : fallback;
}

export interface LavaGauge {
  destroy(): void;
}

/** Remplace le rendu CSS d'une jauge (.dofus-progress-track) par un canvas WebGL. Retourne null si WebGL est indisponible. */
export function attachLavaGauge(track: HTMLElement): LavaGauge | null {
  const fill = track.querySelector<HTMLElement>('.dofus-progress-fill');
  if (!fill) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'lava-canvas';
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const U = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = U('uRes'), uDpr = U('uDpr'), uTime = U('uTime'), uPct = U('uPct'), uTrack = U('uTrack');
  const uDark = U('uDark'), uC1 = U('uC1'), uC2 = U('uC2'), uC3 = U('uC3');

  const PAD_L = 8;
  const PAD_R = 22;
  const H = 40;
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
  track.appendChild(probe);
  track.classList.add('lava-track');
  track.appendChild(canvas);

  let w = 0, trackW = 0, trackH = 12, dpr = 1;
  let target = 0, shown = -1, last = performance.now(), colorsAt = 0;
  let colors: Rgb[] = [[0.02, 0.02, 0.05], [0.36, 0.42, 1], [0.24, 0.89, 0.91], [0.78, 0.82, 1]];
  let visible = true;

  const readPct = () => {
    const m = fill.style.width.match(/([\d.]+)%/);
    if (m) return Math.max(0, Math.min(1, Number(m[1]) / 100));
    return track.clientWidth > 0 ? Math.max(0, Math.min(1, fill.offsetWidth / track.clientWidth)) : 0;
  };

  const resize = () => {
    trackW = track.clientWidth;
    trackH = Math.max(12, track.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = trackW + PAD_L + PAD_R;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${H}px`;
    canvas.style.left = `${-PAD_L}px`;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const ro = new ResizeObserver(resize);
  ro.observe(track);
  resize();
  target = readPct();
  const mo = new MutationObserver(() => { target = readPct(); });
  mo.observe(fill, { attributes: true, attributeFilter: ['style'] });
  const io = new IntersectionObserver((e) => { visible = e[e.length - 1]?.isIntersecting ?? true; });
  io.observe(track);

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible || document.hidden) return;
    if (shown < 0) shown = target;
    shown += (target - shown) * Math.min(1, dt * 5);
    if (now - colorsAt > 1000) {
      colorsAt = now;
      colors = [
        readColor(probe, '--kg-bg-base', [0.02, 0.02, 0.05]),
        readColor(probe, '--kg-accent', colors[1]),
        readColor(probe, '--kg-secondary', colors[2]),
        readColor(probe, '--kg-highlight', colors[3]),
      ];
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uDpr, dpr);
    gl.uniform1f(uTime, now / 1000);
    gl.uniform1f(uPct, shown);
    gl.uniform4f(uTrack, PAD_L, PAD_L + trackW, H / 2, trackH);
    gl.uniform3f(uDark, ...colors[0]);
    gl.uniform3f(uC1, ...colors[1]);
    gl.uniform3f(uC2, ...colors[2]);
    gl.uniform3f(uC3, ...colors[3]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  let raf = 0;
  const loop = (now: number) => {
    frame(now);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      io.disconnect();
      track.classList.remove('lava-track');
      canvas.remove();
      probe.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
