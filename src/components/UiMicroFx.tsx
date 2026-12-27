import React, { useEffect, useRef } from 'react';
import './UiMicroFx.css';
import { playStepValidate, playTravelWhoosh, playUiClick } from '../services/uiSound';

const PORTAL_VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

const PORTAL_FRAG = `
precision mediump float;
uniform vec2 size;
uniform float time, boost;
uniform vec3 c1, c2, c3;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(hash(i), hash(i + vec2(1., 0.)), f.x),
    mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x),
    f.y
  );
}
float fbm(vec2 p){
  float v = 0., a = .5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= .5;
  }
  return v;
}

void main(){
  vec2 uv = (gl_FragCoord.xy / size) * 2.0 - 1.0;
  float r = length(uv);
  if (r > 1.0) { gl_FragColor = vec4(0.0); return; }

  float ang = atan(uv.y, uv.x);
  float swirl = ang + (1.0 - r) * (2.6 + boost * 0.85) - time * 0.65;
  vec2 p = vec2(cos(swirl), sin(swirl)) * (r * 2.4);

  float n1 = fbm(p * 1.45 + vec2(time * 0.25, -time * 0.35));
  float n2 = fbm(p * 2.4 - vec2(time * 0.3, time * 0.2) + n1 * 1.6);

  float corona = exp(-pow((r - 0.84) * 7.5, 2.0)) * (0.72 + boost * 0.45 + 0.55 * sin(ang * 3.0 - time * 1.4 + n1 * 4.0));
  float innerRing = exp(-pow((r - 0.56) * 11.0, 2.0)) * (0.4 + 0.6 * n2);
  float nebula = smoothstep(0.18, 0.92, r) * smoothstep(0.28, 0.88, n2) * (0.58 + boost * 0.22);
  float sparks = pow(max(0.0, noise(vec2(ang * 6.0, r * 9.0 - time * 1.8))), 12.0) * smoothstep(0.2, 0.95, r) * (1.4 + boost * 0.9);

  vec3 col = mix(c2, c1, smoothstep(0.2, 0.82, n1));
  vec3 rgb = col * (nebula + innerRing * 0.55)
    + mix(c1, c3, 0.58) * corona * (0.95 + boost * 0.32)
    + c3 * sparks;

  float edgeFade = 1.0 - smoothstep(0.88, 1.0, r);
  rgb *= edgeFade;
  float alpha = clamp(max(rgb.r, max(rgb.g, rgb.b)) * 1.15, 0.0, 0.95);
  gl_FragColor = vec4(rgb, alpha);
}
`;

function isFxPaused(): boolean {
  if (typeof document === 'undefined') return true;
  if (document.hidden) return true;
  if (document.documentElement.classList.contains('ec-lite')) return true;
  if (
    localStorage.getItem('dodex_respect_os_motion') === '1' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }
  return false;
}

interface PortalFxCanvasProps {
  /** Intensifie la rotation et la couronne dorée (ex. au survol d'un bouton héroïque) */
  boosted?: boolean;
  /** Couleur de teinte optionnelle (ex. couleur de classe dans le Studio 3D) */
  tintColor?: string;
  className?: string;
}

/**
 * Portail WebGL temps réel (30fps) monté derrière le personnage 3D (Accueil & Studio 3D) :
 * plasma tourbillonnant, couronne d'éclipse vivante et accélération fluide au survol.
 */
export const PortalFxCanvas: React.FC<PortalFxCanvasProps> = ({
  boosted = false,
  tintColor,
  className = '',
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const boostedRef = useRef(boosted);
  const tintRef = useRef(tintColor);
  boostedRef.current = boosted;
  tintRef.current = tintColor;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'portal-fx-canvas';
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' });
    const prog = gl?.createProgram();
    if (!gl || !prog) return;

    for (const [type, src] of [[gl.VERTEX_SHADER, PORTAL_VERT], [gl.FRAGMENT_SHADER, PORTAL_FRAG]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uSize = gl.getUniformLocation(prog, 'size');
    const uTime = gl.getUniformLocation(prog, 'time');
    const uBoost = gl.getUniformLocation(prog, 'boost');
    const uC1 = gl.getUniformLocation(prog, 'c1');
    const uC2 = gl.getUniformLocation(prog, 'c2');
    const uC3 = gl.getUniformLocation(prog, 'c3');

    host.appendChild(canvas);

    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    let lastTint: string | undefined;
    const readColors = () => {
      if (!probe) return;
      const st = getComputedStyle(document.documentElement);
      const parseColor = (cssVal: string, fb: [number, number, number]): [number, number, number] => {
        if (!cssVal) return fb;
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = cssVal;
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        return [r / 255, g / 255, b / 255];
      };
      const primaryCss = tintRef.current || st.getPropertyValue('--kg-accent').trim();
      gl.uniform3f(uC1, ...parseColor(primaryCss, [0.92, 0.77, 0.42]));
      gl.uniform3f(uC2, ...parseColor(st.getPropertyValue('--kg-secondary').trim(), [0.65, 0.54, 0.98]));
      gl.uniform3f(uC3, ...parseColor(st.getPropertyValue('--kg-highlight').trim(), [1, 0.96, 0.84]));
      lastTint = tintRef.current;
    };

    let visible = true;
    const obs = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
    });
    obs.observe(host);

    let rafId = 0;
    let last = 0;
    let colorAt = -Infinity;
    let simTime = 0;
    let curBoost = 0;

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      if (now - last < 33) return;
      const dt = Math.min(0.1, (now - (last || now)) / 1000);
      last = now;
      const off = !visible || isFxPaused();
      canvas.style.visibility = off ? 'hidden' : 'visible';
      if (off) return;

      const s = Math.max(96, Math.round(host.clientWidth * 0.85));
      if (canvas.width !== s || canvas.height !== s) {
        canvas.width = s;
        canvas.height = s;
        gl.viewport(0, 0, s, s);
        gl.uniform2f(uSize, s, s);
      }
      if (now - colorAt > 1200 || lastTint !== tintRef.current) {
        readColors();
        colorAt = now;
      }

      const targetBoost = boostedRef.current ? 1 : 0;
      curBoost += (targetBoost - curBoost) * 0.1;
      simTime = (simTime + dt * (1 + curBoost * 1.45)) % 3600;

      gl.uniform1f(uTime, simTime);
      gl.uniform1f(uBoost, curBoost);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      obs.disconnect();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    };
  }, []);

  return <div ref={hostRef} className={`portal-fx-host ${className}`} aria-hidden="true" />;
};

/**
 * Orbe arcanique vivant pour l'Oracle IA (accélère son halo quand l'Oracle réfléchit / rédige).
 */
export const OracleOrbFx: React.FC<{ busy?: boolean; iconUrl: string }> = ({ busy = false, iconUrl }) => (
  <div className={`oracle-orb-fx ${busy ? 'is-busy' : ''}`}>
    <span className="oracle-orb-ring outer" aria-hidden="true" />
    <span className="oracle-orb-ring inner" aria-hidden="true" />
    <span className="oracle-orb-core" aria-hidden="true" />
    <img src={iconUrl} alt="" className="oracle-orb-icon" />
  </div>
);

/**
 * Micro-explosion d'étincelles diamantées + sons cristallins au clic sur les actions clés
 * (`Studio 3D`, `HUD`, `Valider`, coordonnées `/travel`). 0 re-render React.
 */
export function useClickSparkBurst() {
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;

      // Son magnétique sur chaque coordonnée /travel
      const coord = target?.closest?.('.coord-chip') as HTMLElement | null;
      if (coord && !coord.hasAttribute('disabled')) {
        playTravelWhoosh();
      }

      // Carillon cristallin + étincelles sur validation d'étape ou CTA principal
      const confirmBtn = target?.closest?.('.xs-confirm, .step-num-badge') as HTMLElement | null;
      const primaryBtn = target?.closest?.('.dofus-btn-primary, .xs-confirm, .hud-cta-btn') as HTMLElement | null;

      if (confirmBtn && !confirmBtn.hasAttribute('disabled')) {
        playStepValidate();
      } else if (primaryBtn && !primaryBtn.hasAttribute('disabled')) {
        playUiClick();
      }

      if (!primaryBtn || primaryBtn.hasAttribute('disabled') || isFxPaused()) return;

      const root = document.createElement('div');
      root.className = 'fx-click-burst';
      root.style.left = `${e.clientX}px`;
      root.style.top = `${e.clientY}px`;

      const ring = document.createElement('span');
      ring.className = 'fx-click-ring';
      root.appendChild(ring);

      const count = 10;
      for (let i = 0; i < count; i++) {
        const spark = document.createElement('i');
        spark.className = 'fx-click-spark';
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const dist = 26 + Math.random() * 28;
        spark.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
        spark.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist)}px`);
        spark.style.setProperty('--dur', `${(0.42 + Math.random() * 0.22).toFixed(2)}s`);
        if (i % 3 === 0) spark.classList.add('secondary');
        root.appendChild(spark);
      }

      document.body.appendChild(root);
      window.setTimeout(() => root.remove(), 700);
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);
}
