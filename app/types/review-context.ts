export type TargetAudience = 'general' | 'technical' | 'academic' | 'business' | 'casual';
export type TonePreference = 'professional' | 'casual' | 'academic' | 'friendly';

export interface ReviewContext {
    targetAudience: TargetAudience;
    tonePreference: TonePreference;
    customInstructions?: string;
}

export const DEFAULT_REVIEW_CONTEXT: ReviewContext = {
    targetAudience: 'general',
    tonePreference: 'professional',
};

export const AUDIENCE_OPTIONS: { value: TargetAudience; label: string; description: string }[] = [
    { value: 'general', label: 'General', description: 'General readers without specific background' },
    { value: 'technical', label: 'Technical', description: 'Developers, engineers, or IT professionals' },
    { value: 'academic', label: 'Academic', description: 'Students, professors, or researchers' },
    { value: 'business', label: 'Business', description: 'Executives, managers, or business professionals' },
    { value: 'casual', label: 'Casual', description: 'Blog content, social media, or entertainment' },
];

export const TONE_OPTIONS: { value: TonePreference; label: string; description: string }[] = [
    { value: 'professional', label: 'Professional', description: 'Formal and serious' },
    { value: 'casual', label: 'Casual', description: 'Relaxed and easy to digest' },
    { value: 'academic', label: 'Academic', description: 'Scientific and structured' },
    { value: 'friendly', label: 'Friendly', description: 'Warm and approachable' },
];
