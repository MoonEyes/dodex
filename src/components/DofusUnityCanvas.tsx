import React, { useEffect, useRef, useState } from 'react';
import {
  configure,
  DofusSprite,
  Look,
  SpritePlayback,
  type Directions,
} from 'd3-ts-renderer';
import { Loader2 } from './DofusGlyphs';
import unityBreedsRaw from '../data/unityBreeds.json';
import { CharacterColors } from '../services/characterRenderer';

export interface UnityBreedEntry {
  id: number;
  boneName: string;
  idleAnim: string;
  maleBody: number;
  femaleBody: number;
  maleHeads: number[];
  femaleHeads: number[];
  maleColors: number[];
  femaleColors: number[];
}

export const UNITY_BREEDS = unityBreedsRaw as Record<string, UnityBreedEntry>;

let d3Configured = false;
function ensureD3Configured() {
  if (d3Configured) return;
  // In Electron production (file://), use the local HTTP asset bridge exposed via preload, else ./d3-assets/
  const electronBase = (window as any).krosmoAPI?.unityAssetsBaseUrl;
  const basePath = electronBase || new URL('./d3-assets/', window.location.href).href;
  configure({
    strategy: 'url',
    basePath,
    ImageExtension: 'webp',
    renderCache: { maxTextureMB: 512 },
  });
  d3Configured = true;
}

function hexToInt(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const n = parseInt(clean, 16);
  return Number.isFinite(n) ? n : 0xffffff;
}

export function intToHex(n: number): string {
  return `#${((n >>> 0) & 0xffffff).toString(16).padStart(6, '0')}`;
}

export function getOfficialUnityColors(classId: number, gender: 'male' | 'female' = 'male'): CharacterColors {
  const b = UNITY_BREEDS[String(classId)] || UNITY_BREEDS['8'];
  const arr = gender === 'female' ? b.femaleColors : b.maleColors;
  return {
    skin: intToHex(arr[0] ?? 0xf2c191),
    hair: intToHex(arr[1] ?? 0xe86f18),
    outfit1: intToHex(arr[2] ?? 0xf0ece1),
    outfit2: intToHex(arr[3] ?? 0xc53030),
    details: intToHex(arr[4] ?? 0x1f6f8b),
  };
}

interface DofusUnityCanvasProps {
  classId: number;
  gender: 'male' | 'female';
  faceIndex: number;
  direction: number; // 0..7
  colors: CharacterColors;
  scale?: number;
  paused?: boolean;
  extraSkins?: number[];
  hasWings?: boolean;
  className?: string;
}

/**
 * REAL LIVE WEBGL DOFUS 3 UNITY CHARACTER RENDERER (powered by d3-ts-renderer + local Dofus 3 Unity bundles).
 * Renders all 20 official Dofus 3 Unity classes (including Bellaphone 3.8 & Forgelance) with real idle animations!
 */
export const DofusUnityCanvas: React.FC<DofusUnityCanvasProps> = ({
  classId,
  gender,
  faceIndex,
  direction,
  colors,
  scale = 2.4,
  paused = false,
  extraSkins = [],
  hasWings = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playbackRef = useRef<SpritePlayback | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const breed = UNITY_BREEDS[String(classId)] || UNITY_BREEDS['8'];
  const bodySkin = gender === 'female' ? breed.femaleBody : breed.maleBody;
  const heads = gender === 'female' ? breed.femaleHeads : breed.maleHeads;
  const headSkin = heads.length > 0 ? heads[((faceIndex % heads.length) + heads.length) % heads.length] : 0;

  // Build Dofus 3 EntityLook string with 6 color channels
  const defaultArr = gender === 'female' ? breed.femaleColors : breed.maleColors;
  const c6 = defaultArr[5] ?? hexToInt(colors.details);
  const skinList = [bodySkin, ...(headSkin ? [headSkin] : []), ...extraSkins.filter((x) => x > 0)];
  const colorStr = [
    `1=${hexToInt(colors.skin)}`,
    `2=${hexToInt(colors.hair)}`,
    `3=${hexToInt(colors.outfit1)}`,
    `4=${hexToInt(colors.outfit2)}`,
    `5=${hexToInt(colors.details)}`,
    `6=${c6}`,
  ].join(',');
  const lookString = `{1|${skinList.join(',')}|${colorStr}|56}`;

  // Clean up playback loop on unmount
  useEffect(() => {
    return () => {
      if (playbackRef.current) {
        try {
          playbackRef.current.stop();
        } catch {
          // ignore
        }
        playbackRef.current = null;
      }
    };
  }, []);

  // Load / update Dofus 3 Unity sprite whenever look, bone, or direction changes
  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Ensure WebGL keeps drawing buffer for instant high-res Showcase PNG capture!
    if (!(canvas as any).__dodexPreservePatched) {
      const origGetContext = canvas.getContext.bind(canvas);
      (canvas as any).getContext = (type: string, attrs?: any) => {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
          return origGetContext(type, { ...(attrs || {}), preserveDrawingBuffer: true });
        }
        return origGetContext(type, attrs);
      };
      (canvas as any).__dodexPreservePatched = true;
    }

    ensureD3Configured();
    setLoading(true);
    setErrorMsg(null);

    if (!playbackRef.current) {
      playbackRef.current = new SpritePlayback();
    }
    const playback = playbackRef.current;

    const dir = (((direction % 8) + 8) % 8) as Directions;
    const look = Look.fromString(lookString);

    // Use calm in-game Dofus 3 Unity breathing idle ('1-static' / 'AnimStatiqueExplo0')
    // so classes don't spam their periodic flourish emote (e.g., Iop drawing his sword) in a loop!
    const tryRender = async () => {
      try {
        await playback.renderLook(
          look,
          () => DofusSprite.create(look, canvas, { boneName: '1-static' }),
          {
            boneName: '1-static',
            animName: 'AnimStatiqueExplo0',
            direction: dir,
            scale,
            audio: false,
            paused,
          }
        );
        if (!cancelled) setLoading(false);
      } catch (primaryErr) {
        if (cancelled) return;
        try {
          await playback.renderLook(
            look,
            () => DofusSprite.create(look, canvas, { boneName: breed.boneName }),
            {
              boneName: breed.boneName,
              animName: breed.idleAnim,
              direction: dir,
              scale,
              audio: false,
              paused,
            }
          );
          if (!cancelled) setLoading(false);
        } catch (fallbackErr: any) {
          console.error('[DofusUnityCanvas] WebGL render error:', primaryErr, fallbackErr);
          if (!cancelled) {
            setErrorMsg(fallbackErr?.message || 'Erreur rendu WebGL Dofus 3');
            setLoading(false);
          }
        }
      }
    };

    tryRender();

    return () => {
      cancelled = true;
    };
  }, [lookString, breed.boneName, breed.idleAnim, direction, scale, paused]);

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: 300,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {loading && (
        <div
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            zIndex: 5,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: 10,
            color: 'var(--kg-accent)',
          }}
        >
          <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
        </div>
      )}

      {errorMsg && (
        <div style={{ fontSize: 11, color: '#fca5a5', textAlign: 'center', padding: 16 }}>
          {errorMsg}
        </div>
      )}
        <canvas
          hidden={!!errorMsg}
          ref={canvasRef}
          data-dodex-unity="1"
          style={{
            maxWidth: '94%',
            maxHeight: 276,
            width: 'auto',
            height: 'auto',
            objectFit: 'contain',
            position: 'relative',
            zIndex: 2,
            marginBottom: 14,
            // Compensate asymmetric wing bounding-box expansion so character torso stays dead-center!
            transform: hasWings
              ? direction === 0 || direction === 1 || direction === 7
                ? 'translateX(-16px)'
                : direction === 3 || direction === 4 || direction === 5
                  ? 'translateX(16px)'
                  : 'none'
              : 'none',
            transition: 'transform 0.16s ease',
            filter: 'drop-shadow(0 16px 26px rgba(0,0,0,0.82))',
          }}
        />
    </div>
  );
};
