import React from 'react';
import { splitStep } from '../utils/splitStep';
import './StepText.css';

interface RichInlineTextProps {
  text: string;
  onTravel?: (x: number, y: number, label?: string) => void;
  /** Rend les repères [zaap:x,y] cliquables : la commande /zaap est copiée. */
  onCopy?: (text: string) => void;
}

/**
 * Rend le texte d'une étape façon Ganymède :
 * - Chaque coordonnée [x,y] devient une puce cliquable /travel inline
 * - Chaque réponse de dialogue « ... » est mise en valeur en cyan lisible
 */
export const RichInlineText: React.FC<RichInlineTextProps> = ({ text, onTravel, onCopy }) => {
  if (!text) return null;
  const tokenRe = /(\[\s*zaap\s*:\s*-?\d{1,3}\s*,\s*-?\d{1,3}\s*\]|\[-?\d{1,3}\s*,\s*-?\d{1,3}\]|«[^»]{1,120}»)/g;
  const parts = text.split(tokenRe);
  if (parts.length === 1) return <>{text}</>;

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        const zaap = part.match(/^\[\s*zaap\s*:\s*(-?\d{1,3})\s*,\s*(-?\d{1,3})\s*\]$/i);
        if (zaap) {
          const command = `/zaap ${zaap[1]} ${zaap[2]}`;
          return onCopy ? (
            <button
              key={idx}
              type="button"
              className="gany-inline-coord font-mono-coord"
              title={`Copier ${command}`}
              onClick={(e) => {
                e.stopPropagation();
                onCopy(command);
              }}
            >
              Zaap [{zaap[1]},{zaap[2]}]
            </button>
          ) : (
            <span key={idx} className="gany-inline-coord font-mono-coord">
              Zaap [{zaap[1]},{zaap[2]}]
            </span>
          );
        }
        const coordMatch = part.match(/^\[(-?\d{1,3})\s*,\s*(-?\d{1,3})\]$/);
        if (coordMatch) {
          const x = Number(coordMatch[1]);
          const y = Number(coordMatch[2]);
          if (onTravel) {
            return (
              <button
                key={idx}
                type="button"
                className="gany-inline-coord font-mono-coord"
                title={`Aller en [${x},${y}] (/travel ${x} ${y})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onTravel(x, y);
                }}
              >
                [{x},{y}]
              </button>
            );
          }
          return (
            <span key={idx} className="gany-inline-coord font-mono-coord">
              [{x},{y}]
            </span>
          );
        }

        if (part.startsWith('«') && part.endsWith('»')) {
          return (
            <span key={idx} className="gany-inline-dialog">
              {part}
            </span>
          );
        }

        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};

/** L'action en premier ; la suite de la consigne reste repliée. */
export const StepTitle: React.FC<{
  text: string;
  onTravel?: (x: number, y: number, label?: string) => void;
}> = ({ text, onTravel }) => {
  const { head, rest } = splitStep(text);
  if (!rest) return <RichInlineText text={head} onTravel={onTravel} />;
  return (
    <>
      <RichInlineText text={head} onTravel={onTravel} />
      <details className="step-rest" onClick={(e) => e.stopPropagation()}>
        <summary>Détail</summary>
        <span>
          <RichInlineText text={rest} onTravel={onTravel} />
        </span>
      </details>
    </>
  );
};

/** Indice long : deux lignes, un clic pour lire la suite. */
export const TipText: React.FC<{
  text: string;
  onTravel?: (x: number, y: number, label?: string) => void;
}> = ({ text, onTravel }) =>
  text.length <= 140 ? (
    <span>
      <RichInlineText text={text} onTravel={onTravel} />
    </span>
  ) : (
    <details className="tip-more" onClick={(e) => e.stopPropagation()}>
      <summary title="Cliquer pour lire la suite ou replier">
        <RichInlineText text={text} onTravel={onTravel} />
      </summary>
    </details>
  );
