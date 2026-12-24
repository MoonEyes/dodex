import React from 'react';
import { splitStep } from '../utils/splitStep';
import './StepText.css';

/** L'action en premier ; la suite de la consigne reste repliée. */
export const StepTitle: React.FC<{ text: string }> = ({ text }) => {
  const { head, rest } = splitStep(text);
  if (!rest) return <>{head}</>;
  return (
    <>
      {head}
      <details className="step-rest" onClick={(e) => e.stopPropagation()}>
        <summary>Détail</summary>
        <span>{rest}</span>
      </details>
    </>
  );
};

/** Indice long : deux lignes, un clic pour lire la suite. */
export const TipText: React.FC<{ text: string }> = ({ text }) =>
  text.length <= 140 ? <span>{text}</span> : (
    <details className="tip-more" onClick={(e) => e.stopPropagation()}>
      <summary title="Cliquer pour lire la suite ou replier">{text}</summary>
    </details>
  );
