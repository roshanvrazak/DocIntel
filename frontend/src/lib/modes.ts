import type { Mode } from '../types';

export interface ModeDefinition {
  id: Mode;
  label: string;
  description: string;
  /** Used when the user sends this mode with an empty text box. */
  defaultPrompt?: string;
  minDocs: number;
  overflow?: boolean;
}

export const MODES: ModeDefinition[] = [
  {
    id: 'qa',
    label: 'Ask',
    description: 'Answer a question from the selected documents.',
    minDocs: 1,
  },
  {
    id: 'summarize',
    label: 'Summarize',
    description: 'Summarize the selected documents.',
    defaultPrompt: 'Summarize the selected documents.',
    minDocs: 1,
  },
  {
    id: 'compare',
    label: 'Compare',
    description: 'Compare two or more documents.',
    defaultPrompt: 'Compare the selected documents.',
    minDocs: 2,
  },
  {
    id: 'extract',
    label: 'Extract',
    description: 'Pull out entities, metrics, and findings.',
    defaultPrompt: 'Extract the key entities, metrics, findings, and terms from the selected documents.',
    minDocs: 1,
  },
  {
    id: 'action_items',
    label: 'Action items',
    description: 'Find decisions, owners, and deadlines.',
    defaultPrompt: 'Extract action items, decisions, and follow-ups from the selected documents.',
    minDocs: 1,
    overflow: true,
  },
  {
    id: 'timeline',
    label: 'Timeline',
    description: 'Reconstruct a chronological sequence.',
    defaultPrompt: 'Build a chronological timeline of events from the selected documents.',
    minDocs: 1,
    overflow: true,
  },
];

export const modeById = (id: Mode): ModeDefinition => MODES.find((mode) => mode.id === id) ?? MODES[0];
