import React from 'react';
import { CoordChip } from './CoordChip';

interface OracleMessageProps {
  text: string;
  onTravel: (x: number, y: number) => void;
}

// Gras puis italique, uniquement en nœuds React : le HTML reçu reste du texte.
function renderSegment(segment: string): React.ReactNode {
  const bold: string[] = [];
  // Chaque gras est masqué par un caractère nul pour que l'italique puisse l'entourer.
  const masked = segment.replace(/\0/g, '').replace(/\*\*([^*]+)\*\*/g, (_, inner: string) => {
    bold.push(inner);
    return '\0';
  });
  let next = 0;
  const restore = (part: string) =>
    part.split('\0').flatMap((chunk, i) => {
      if (i === 0) return [chunk];
      const n = next++;
      return [<strong key={n} style={{ color: '#fff' }}>{bold[n]}</strong>, chunk];
    });

  return masked.split(/\*([^*]+)\*/).map((part, i) =>
    i % 2 ? (
      <em key={i} style={{ color: 'var(--kg-accent)' }}>{restore(part)}</em>
    ) : (
      <React.Fragment key={i}>{restore(part)}</React.Fragment>
    )
  );
}

export const OracleMessage: React.FC<OracleMessageProps> = ({ text, onTravel }) => {
  const regex = /\[(-?\d+)\s*,\s*(-?\d+)\]/g;

  return (
    <>
      {text.split('\n').map((line, lIdx) => {
        const parts: React.ReactNode[] = [];
        let lastIndex = 0;
        let match: RegExpExecArray | null;

        while ((match = regex.exec(line)) !== null) {
          if (match.index > lastIndex) {
            parts.push(<span key={`t-${lIdx}-${lastIndex}`}>{renderSegment(line.slice(lastIndex, match.index))}</span>);
          }
          const x = Number(match[1]);
          const y = Number(match[2]);
          parts.push(
            <span key={`c-${lIdx}-${match.index}`} style={{ display: 'inline-block', margin: '0 3px', verticalAlign: 'middle' }}>
              <CoordChip x={x} y={y} onTravel={onTravel} compact />
            </span>
          );
          lastIndex = regex.lastIndex;
        }

        if (lastIndex < line.length) {
          parts.push(<span key={`e-${lIdx}-${lastIndex}`}>{renderSegment(line.slice(lastIndex))}</span>);
        }

        return (
          <div key={lIdx} style={{ minHeight: line.trim() ? undefined : 6, lineHeight: 1.55 }}>
            {parts}
          </div>
        );
      })}
    </>
  );
};
