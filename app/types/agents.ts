export type AgentId = 'typo' | 'tone' | 'fact' | 'eyd' | 'structure' | 'redundancy' | 'bias';

export interface AgentInfo {
    id: AgentId;
    name: string;
    description: string;
}

export const AGENT_LIST: AgentInfo[] = [
    { id: 'typo', name: 'Typo Checker', description: 'Fixes mechanical errors' },
    { id: 'tone', name: 'Tone & Clarity', description: 'Improves flow and readability' },
    { id: 'fact', name: 'Fact & Logic', description: 'Checks consistency' },
    { id: 'eyd', name: 'EYD Expert', description: 'Enforces formal grammar' },
    { id: 'structure', name: 'Structure', description: 'Checks document organization' },
    { id: 'redundancy', name: 'Redundancy', description: 'Finds repetitive content' },
    { id: 'bias', name: 'Inclusivity', description: 'Ensures inclusive language' },
];
