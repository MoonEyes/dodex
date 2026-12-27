import React, { useEffect, useRef } from 'react';
import './LivingFx.css';

type Variant = 'hero' | 'header' | 'button';

const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

const FRAGMENT = `
precision mediump float;
uniform vec2 size, focus, mouse;
uniform float time, power, plume;
uniform vec3 c1, c2, c3;

float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0., a = .5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; }
  return v;
}
// Braises : au plus une par case, qui monte en ondulant avec une petite traînée.
float embers(vec2 p, float scale, float speed){
  p *= scale;
  p.y -= time * speed;
  p.x += sin(p.y * 1.7 + time) * .18;
  vec2 cell = floor(p), f = fract(p) - .5;
  float h = hash(cell);
  if (h < .72) return 0.;
  vec2 d = f - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - .5) * .6;
  d.y *= d.y > 0. ? 1. : .35;
  return smoothstep(.08, 0., length(d)) * (.55 + .45 * sin(time * 5. + h * 40.));
}

void main(){
  vec2 uv = gl_FragCoord.xy / size;
  float ratio = size.x / size.y;
  vec2 p = vec2(uv.x * ratio, uv.y);
  vec2 pull = p - vec2(mouse.x * ratio, mouse.y);
  float near = exp(-dot(pull, pull) * 9.);
  p += vec2(-pull.y, pull.x) * near * .35;

  float t = time * .16;
  vec2 q = vec2(fbm(p * 2.2 + vec2(0., -t * 2.)), fbm(p * 2.2 + vec2(5.2, t)));
  vec2 r = vec2(fbm(p * 2.4 + 3.2 * q + vec2(1.7, -t * 3.)), fbm(p * 2.4 + 3.2 * q + vec2(8.3, -t * 2.)));
  float n = fbm(p * 2.1 + 3. * r - vec2(0., t * 4.));
  // Filaments : les crêtes du bruit deviennent des veines lumineuses.
  float veins = pow(1. - abs(n * 2. - 1.), 9.);

  vec2 d = p - vec2(focus.x * ratio, focus.y);
  float column = exp(-d.x * d.x * 7. / (1. + max(d.y, 0.) * 2.)) * smoothstep(-.75, -.05, d.y) * (1. - smoothstep(.15, .85, d.y));
  float mask = mix(.55 + .45 * smoothstep(.75, 0., uv.y), column * 1.5 + .03, plume);

  vec3 col = mix(c1, c2, smoothstep(.25, .75, r.x));
  col = mix(col, c3, smoothstep(.55, .9, q.y) * .7);
  float glow = (smoothstep(.34, .86, n) * .85 + veins * .4) * mask;
  float spark = embers(p, 9., 1.1) + embers(p + 4.3, 16., 1.7) * .7;
  spark *= mix(1., .45 + column, plume);

  vec3 rgb = col * glow + c3 * veins * mask * .15 + mix(c3, vec3(1.), .35) * spark;
  rgb += c1 * near * .18;
  rgb *= power;
  float alpha = clamp(max(rgb.r, max(rgb.g, rgb.b)), 0., 1.);
  gl_FragColor = vec4(min(rgb, vec3(alpha)), alpha);
}`;

// power : intensité ; plume : 1 = colonne centrée sur focus, 0 = nappe venue du bas.
const PRESETS: Record<Variant, { power: number; plume: number; focus: [number, number]; scale: number; gap: number }> = {
  hero: { power: .5, plume: 1, focus: [.13, .5], scale: .55, gap: 33 },
  header: { power: .2, plume: 0, focus: [.1, .5], scale: .6, gap: 33 },
  button: { power: .85, plume: 0, focus: [.5, .5], scale: .7, gap: 33 },
};

/** Énergie fluide aux couleurs du thème. 30 images/s, à l'arrêt hors écran, fenêtre cachée ou FX coupés. */
export const EnergyField: React.FC<{ variant: Variant }> = ({ variant }) => {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    // Un canevas neuf à chaque montage : un contexte libéré ne peut pas être réutilisé.
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' });
    const program = gl?.createProgram();
    if (!gl || !program) return;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('EnergyField', gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const u = (name: string) => gl.getUniformLocation(program, name);
    const preset = PRESETS[variant];
    gl.uniform1f(u('power'), preset.power);
    gl.uniform1f(u('plume'), preset.plume);
    gl.uniform2f(u('focus'), ...preset.focus);
    const [uSize, uMouse, uTime, ...uColors] = [u('size'), u('mouse'), u('time'), u('c1'), u('c2'), u('c3')];
    box.appendChild(canvas);

    // Les variables du thème peuvent être écrites sous n'importe quelle forme CSS : un pixel les convertit.
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const readColors = () => {
      const style = getComputedStyle(box);
      ['--kg-accent', '--kg-secondary', '--kg-highlight'].forEach((name, i) => {
        probe.fillStyle = style.getPropertyValue(name).trim() || '#8a7cff';
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        gl.uniform3f(uColors[i], r / 255, g / 255, b / 255);
      });
    };

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let onScreen = true;
    const observer = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; });
    observer.observe(box);
    const mouse = { x: -2, y: -2 };
    const move = (e: PointerEvent) => {
      const rect = box.getBoundingClientRect();
      mouse.x = (e.clientX - rect.left) / Math.max(rect.width, 1);
      mouse.y = 1 - (e.clientY - rect.top) / Math.max(rect.height, 1);
    };
    window.addEventListener('pointermove', move, { passive: true });

    let frame = 0;
    let last = 0;
    let colorsAt = -Infinity;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < preset.gap) return;
      last = now;
      const off = reduced.matches || document.documentElement.classList.contains('ec-lite');
      canvas.style.visibility = off ? 'hidden' : 'visible';
      if (off || document.hidden || !onScreen) return;
      const w = Math.max(1, Math.round(box.clientWidth * preset.scale));
      const h = Math.max(1, Math.round(box.clientHeight * preset.scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uSize, w, h);
      }
      if (now - colorsAt > 1000) {
        readColors();
        colorsAt = now;
      }
      gl.uniform1f(uTime, (now / 1000) % 3600);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', move);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    };
  }, [variant]);

  return <div ref={host} className={'fx-energy fx-energy-' + variant} aria-hidden="true" />;
};
