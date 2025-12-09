import { useState, useEffect, useRef, useCallback } from "react";
import type { Route } from "./+types/docs";
import { Form, Link, useFetcher, redirect, useSubmit } from "react-router";
import { getGoogleDoc } from "~/services/google-docs.server";
import { DocumentRenderer } from "~/components/docs/DocumentRenderer";
import { useCommentInjector } from "~/hooks/useCommentInjector";
import { CommentTooltip } from "~/components/docs/CommentTooltip";
import type { Comment } from "~/types/docs";
import { AGENT_LIST, type AgentId } from "~/types/agents";
import { getSession } from "~/lib/session.server";
import { type AIProvider, PROVIDER_MODELS } from "~/services/providers/types";
import { type TargetAudience, type TonePreference, AUDIENCE_OPTIONS, TONE_OPTIONS } from "~/types/review-context";

export function meta({ }: Route.MetaArgs) {
    return [
        { title: "Docs Reviewer" },
        { name: "description", content: "AI-powered Google Docs review" },
    ];
}

function extractDocumentId(url: string): string | null {
    const match = url.match(/\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : url.length > 20 ? url : null; // Fallback to assuming it's an ID if long enough
}

export const action = async ({ request }: Route.ActionArgs) => {
    // This action handles loading the doc, not the AI review
    const session = await getSession(request.headers.get("Cookie"));
    const user = session.get("user");
    const formData = await request.formData();
    const docUrl = formData.get("url") as string;

    let doc = null;
    let error = null;
    let documentId = null;

    if (docUrl) {
        documentId = extractDocumentId(docUrl);
        if (documentId && user) {
            try {
                doc = await getGoogleDoc(request, documentId);
            } catch (e: any) {
                console.error("Error loading doc:", e);
                // Check for auth errors
                if (e.message?.toLowerCase().includes("unauthorized") ||
                    e.message?.toLowerCase().includes("token") ||
                    e.status === 401) {
                    throw redirect("/auth/google");
                }
                error = e.message || "Failed to load document";
            }
        } else if (!user && documentId) {
            throw redirect("/auth/google");
        }
    }

    return { doc, error, docUrl, user };
};

export const loader = async ({ request }: Route.LoaderArgs) => {
    const url = new URL(request.url);
    const docUrl = url.searchParams.get("url");
    const session = await getSession(request.headers.get("Cookie"));
    const user = session.get("user");

    let doc = null;
    let error = null;
    let documentId = null;

    if (docUrl) {
        documentId = extractDocumentId(docUrl);
        if (documentId && user) {
            try {
                doc = await getGoogleDoc(request, documentId);
            } catch (e: any) {
                console.error("Error loading doc:", e);
                // Check for auth errors
                if (e.message?.toLowerCase().includes("unauthorized") ||
                    e.message?.toLowerCase().includes("token") ||
                    e.status === 401) {
                    throw redirect("/auth/google");
                }
                error = e.message || "Failed to load document";
            }
        } else if (!user && documentId) {
            throw redirect("/auth/google");
        }
    }

    return { doc, error, docUrl, user };
};

type AgentStatus = 'idle' | 'pending' | 'running' | 'completed' | 'failed';

interface TokenUsage {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
}

export default function DocsPage({ loaderData, actionData }: Route.ComponentProps) {
    const { user } = loaderData;
    const doc = actionData?.doc || loaderData?.doc;
    const error = actionData?.error || loaderData?.error;
    const docUrl = actionData?.docUrl || loaderData?.docUrl;

    // Comments state
    const [comments, setComments] = useState<Comment[]>([]);

    // Agent Queue State
    const [agentStatuses, setAgentStatuses] = useState<Record<AgentId, AgentStatus>>(
        AGENT_LIST.reduce((acc, agent) => ({ ...acc, [agent.id]: 'idle' }), {} as Record<AgentId, AgentStatus>)
    );
    const [queueStarted, setQueueStarted] = useState(false);

    // Token usage and summary tracking
    const [tokenUsage, setTokenUsage] = useState<TokenUsage>({ promptTokens: 0, completionTokens: 0, totalTokens: 0 });
    const [agentCommentCounts, setAgentCommentCounts] = useState<Record<AgentId, number>>(
        AGENT_LIST.reduce((acc, agent) => ({ ...acc, [agent.id]: 0 }), {} as Record<AgentId, number>)
    );
    const [agentErrors, setAgentErrors] = useState<Record<AgentId, string>>(
        AGENT_LIST.reduce((acc, agent) => ({ ...acc, [agent.id]: '' }), {} as Record<AgentId, string>)
    );
    const [summaryExpanded, setSummaryExpanded] = useState(true);
    const [selectedProvider, setSelectedProvider] = useState<AIProvider>('gemini');
    const [selectedModel, setSelectedModel] = useState(PROVIDER_MODELS.gemini[0].id);

    // Context options for AI review
    const [targetAudience, setTargetAudience] = useState<TargetAudience>('general');
    const [tonePreference, setTonePreference] = useState<TonePreference>('professional');
    const [showContextOptions, setShowContextOptions] = useState(false);

    // Update model when provider changes
    const handleProviderChange = (newProvider: AIProvider) => {
        setSelectedProvider(newProvider);
        setSelectedModel(PROVIDER_MODELS[newProvider][0].id);
    };

    const docRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Helper to update specific agent status
    const updateAgentStatus = (id: AgentId, status: AgentStatus) => {
        setAgentStatuses(prev => ({ ...prev, [id]: status }));
    };

    // Queue Manager
    useEffect(() => {
        if (!doc || !queueStarted) return;

        const runQueue = async () => {
            const currentStatuses = agentStatuses;
            const runningCount = Object.values(currentStatuses).filter(s => s === 'running').length;
            const pendingAgents = AGENT_LIST.filter(a => currentStatuses[a.id] === 'pending');

            if (runningCount < 2 && pendingAgents.length > 0) {
                // Pick next agent
                const nextAgent = pendingAgents[0];
                updateAgentStatus(nextAgent.id, 'running');

                try {
                    const formData = new FormData();
                    formData.append("textContent", JSON.stringify(doc.body?.content || []));
                    formData.append("agentId", nextAgent.id);
                    formData.append("provider", selectedProvider);
                    formData.append("model", selectedModel);
                    formData.append("targetAudience", targetAudience);
                    formData.append("tonePreference", tonePreference);

                    const response = await fetch("/api/ai-review", {
                        method: "POST",
                        body: formData,
                    });

                    if (!response.ok) throw new Error("API failed");

                    const data = await response.json();

                    if (data.error) {
                        throw new Error(data.error);
                    }

                    // Track token usage
                    if (data.tokenUsage) {
                        setTokenUsage(prev => ({
                            promptTokens: prev.promptTokens + data.tokenUsage.promptTokens,
                            completionTokens: prev.completionTokens + data.tokenUsage.completionTokens,
                            totalTokens: prev.totalTokens + data.tokenUsage.totalTokens
                        }));
                    }

                    if (data.comments) {
                        console.log(`Agent ${nextAgent.id} returned ${data.comments.length} comments.`);
                        setComments(prev => [...prev, ...data.comments]);
                        setAgentCommentCounts(prev => ({ ...prev, [nextAgent.id]: data.comments.length }));
                        updateAgentStatus(nextAgent.id, 'completed');
                    } else {
                        console.log(`Agent ${nextAgent.id} returned empty comments.`);
                        // Empty comments but success
                        setAgentCommentCounts(prev => ({ ...prev, [nextAgent.id]: 0 }));
                        updateAgentStatus(nextAgent.id, 'completed');
                    }

                    // Check for any errors returned (partial failures)
                    if (data.errors && data.errors.length > 0) {
                        data.errors.forEach((err: { agentId: string; error: string }) => {
                            console.warn(`Agent ${err.agentId} had error: ${err.error}`);
                            setAgentErrors(prev => ({ ...prev, [err.agentId]: err.error }));
                        });
                    }
                } catch (err) {
                    const errorMessage = err instanceof Error ? err.message : 'Request failed';
                    console.error(`Agent ${nextAgent.id} failed:`, err);
                    setAgentErrors(prev => ({ ...prev, [nextAgent.id]: errorMessage }));
                    updateAgentStatus(nextAgent.id, 'failed');
                }
            }
        };

        // Run queue logic whenever dependencies change
        runQueue();

    }, [doc, queueStarted, agentStatuses]); // Depends on statuses to trigger next item

    // Auto-start queue when doc loads
    useEffect(() => {
        if (doc && !queueStarted && comments.length === 0) {
            // Reset statuses to pending to start
            const initialStatuses = AGENT_LIST.reduce((acc, agent) => ({ ...acc, [agent.id]: 'pending' }), {} as Record<AgentId, AgentStatus>);
            setAgentStatuses(initialStatuses);
            setQueueStarted(true);
        }
    }, [doc, queueStarted, comments.length]);


    const {
        activeComment,
        activeRect,
        injectComments,
    } = useCommentInjector(docRef, containerRef, comments);

    // State to keep tooltip visible when hovering on it
    const [isHoveringTooltip, setIsHoveringTooltip] = useState(false);
    const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Debounced hover handlers to prevent flicker
    const handleTooltipMouseEnter = useCallback(() => {
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
            hoverTimeoutRef.current = null;
        }
        setIsHoveringTooltip(true);
    }, []);

    const handleTooltipMouseLeave = useCallback(() => {
        // Delay hiding to prevent flicker when moving between highlight and tooltip
        hoverTimeoutRef.current = setTimeout(() => {
            setIsHoveringTooltip(false);
        }, 150);
    }, []);

    // Handler to dismiss a comment
    const handleDismissComment = useCallback((commentId: string) => {
        setComments(prev => prev.filter(c => c.id !== commentId));
        // Remove the highlight from DOM
        const highlights = document.querySelectorAll(`[data-comment-id="${commentId}"]`);
        highlights.forEach(el => {
            const parent = el.parentNode;
            if (parent) {
                while (el.firstChild) {
                    parent.insertBefore(el.firstChild, el);
                }
                parent.removeChild(el);
            }
        });
    }, []);

    // Handler to accept a suggestion (for now, just dismiss)
    const handleAcceptComment = useCallback((comment: Comment) => {
        // TODO: In the future, this could apply the suggestion to the document
        console.log('Accepted suggestion:', comment.suggestion);
        handleDismissComment(comment.id);
    }, [handleDismissComment]);

    useEffect(() => {
        if (doc) {
            const timer = setTimeout(() => injectComments(), 100);
            return () => clearTimeout(timer);
        }
    }, [doc, comments, injectComments]);

    const isLoadingDoc = !doc && docUrl && !error;

    // Are any agents strictly running?
    // We show the widget if queue started and (running OR pending OR failed agents exist)
    // Actually, we probably always want to show it once started until user dismisses, 
    // but for now let's keep it visible if ANY work is happening or HAS FAILED.
    const isWorkingOrHasFailed = Object.values(agentStatuses).some(s => s === 'running' || s === 'pending' || s === 'failed');

    return (
        <div className="min-h-screen bg-background font-sans text-foreground">
            {/* Header */}
            <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
                <div className="container mx-auto px-4 h-14 flex items-center justify-between">
                    <div className="flex items-center gap-2 font-semibold text-lg tracking-tight">
                        <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                        </div>
                        <span>DocsReviewer</span>
                    </div>

                    <div className="flex items-center gap-4">
                        {user ? (
                            <div className="flex items-center gap-3">
                                <span className="text-sm text-muted-foreground hidden sm:inline-block">{user.name}</span>
                                <Form action="/auth/logout" method="post">
                                    <button className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                                        Sign out
                                    </button>
                                </Form>
                            </div>
                        ) : (
                            <a href="/auth/google" className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-4 py-2">
                                Sign In
                            </a>
                        )}
                    </div>
                </div>
            </header>

            <main className="container mx-auto px-4 py-8 max-w-5xl">
                {/* Input Section */}
                <div className="mb-8 w-full mx-auto">
                    <Form method="post" className="flex gap-2">
                        <div className="relative flex-1">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted-foreground">
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                                </svg>
                            </div>
                            <input
                                type="text"
                                name="url"
                                defaultValue={docUrl || ""}
                                placeholder="Paste Google Docs URL here..."
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 pl-9 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            />
                        </div>
                        {/* Provider Selector */}
                        <select
                            value={selectedProvider}
                            onChange={(e) => handleProviderChange(e.target.value as AIProvider)}
                            className="h-10 rounded-md border border-input bg-background pl-3 pr-8 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2371717a%22%20stroke-width%3D%222%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')] bg-[length:16px] bg-[right_8px_center] bg-no-repeat"
                        >
                            <option value="gemini">🔷 Gemini</option>
                            <option value="openai">🟢 OpenAI</option>
                        </select>
                        {/* Model Selector */}
                        <select
                            value={selectedModel}
                            onChange={(e) => setSelectedModel(e.target.value)}
                            className="h-10 rounded-md border border-input bg-background pl-3 pr-8 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2371717a%22%20stroke-width%3D%222%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')] bg-[length:16px] bg-[right_8px_center] bg-no-repeat"
                        >
                            {PROVIDER_MODELS[selectedProvider].map((m) => (
                                <option key={m.id} value={m.id}>{m.name}</option>
                            ))}
                        </select>
                        <button type="submit" className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2">
                            Load Doc
                        </button>
                    </Form>

                    {/* Context Options Toggle */}
                    <div className="mt-3">
                        <button
                            type="button"
                            onClick={() => setShowContextOptions(!showContextOptions)}
                            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                        >
                            <svg
                                className={`w-4 h-4 transition-transform duration-200 ${showContextOptions ? 'rotate-180' : ''}`}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                            <span>Review Options</span>
                            <span className="text-xs bg-muted px-2 py-0.5 rounded-full">
                                {AUDIENCE_OPTIONS.find(o => o.value === targetAudience)?.label} • {TONE_OPTIONS.find(o => o.value === tonePreference)?.label}
                            </span>
                        </button>

                        {/* Collapsible Options Panel */}
                        {showContextOptions && (
                            <div className="mt-3 p-4 rounded-lg border border-border bg-muted/30 animate-in slide-in-from-top-2 duration-200">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* Target Audience */}
                                    <div>
                                        <label className="block text-sm font-medium mb-1.5">
                                            🎯 Target Pembaca
                                        </label>
                                        <select
                                            value={targetAudience}
                                            onChange={(e) => setTargetAudience(e.target.value as TargetAudience)}
                                            className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2371717a%22%20stroke-width%3D%222%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')] bg-[length:16px] bg-[right_8px_center] bg-no-repeat"
                                        >
                                            {AUDIENCE_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                                            ))}
                                        </select>
                                        <p className="text-xs text-muted-foreground mt-1">
                                            {AUDIENCE_OPTIONS.find(o => o.value === targetAudience)?.description}
                                        </p>
                                    </div>

                                    {/* Tone Preference */}
                                    <div>
                                        <label className="block text-sm font-medium mb-1.5">
                                            🎨 Preferensi Tone
                                        </label>
                                        <select
                                            value={tonePreference}
                                            onChange={(e) => setTonePreference(e.target.value as TonePreference)}
                                            className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2216%22%20height%3D%2216%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2371717a%22%20stroke-width%3D%222%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')] bg-[length:16px] bg-[right_8px_center] bg-no-repeat"
                                        >
                                            {TONE_OPTIONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                                            ))}
                                        </select>
                                        <p className="text-xs text-muted-foreground mt-1">
                                            {TONE_OPTIONS.find(o => o.value === tonePreference)?.description}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Content Area */}
                <div className="relative min-h-[500px] rounded-lg border border-border bg-card text-card-foreground shadow-sm">

                    {/* Loading State (Doc) */}
                    {isLoadingDoc && (
                        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm rounded-lg">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-4"></div>
                            <p className="text-sm font-medium text-muted-foreground">Fetching document...</p>
                        </div>
                    )}

                    {/* Agents Status Overlay - Google Docs Style */}
                    {queueStarted && (() => {
                        const completedCount = Object.values(agentStatuses).filter(s => s === 'completed').length;
                        const failedCount = Object.values(agentStatuses).filter(s => s === 'failed').length;
                        const isAllDone = completedCount + failedCount === AGENT_LIST.length;
                        const totalComments = Object.values(agentCommentCounts).reduce((sum, count) => sum + count, 0);

                        // Format token count with K suffix for large numbers
                        const formatTokens = (count: number) => {
                            if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
                            return count.toString();
                        };

                        // Collapsed/Minimized View
                        if (!summaryExpanded) {
                            return (
                                <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-2 duration-200">
                                    <button
                                        onClick={() => setSummaryExpanded(true)}
                                        className="flex items-center gap-2.5 px-4 py-2.5 bg-white rounded-full shadow-[0_1px_3px_0_rgba(60,64,67,0.3),0_4px_8px_3px_rgba(60,64,67,0.15)] hover:shadow-[0_1px_3px_0_rgba(60,64,67,0.4),0_6px_12px_4px_rgba(60,64,67,0.2)] transition-shadow"
                                    >
                                        {!isAllDone ? (
                                            <>
                                                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                                                    <circle cx="12" cy="12" r="10" stroke="#dadce0" strokeWidth="3" />
                                                    <path d="M12 2a10 10 0 0 1 10 10" stroke="#1a73e8" strokeWidth="3" strokeLinecap="round" />
                                                </svg>
                                                <span className="text-[13px] font-medium text-[#202124]">
                                                    Reviewing... {Math.round((completedCount / AGENT_LIST.length) * 100)}%
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                <div className="w-4 h-4 rounded-full bg-[#e6f4ea] flex items-center justify-center">
                                                    <svg className="w-2.5 h-2.5 text-[#1e8e3e]" viewBox="0 0 24 24" fill="currentColor">
                                                        <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                                                    </svg>
                                                </div>
                                                <span className="text-[13px] font-medium text-[#202124]">
                                                    {totalComments} issues found
                                                </span>
                                            </>
                                        )}
                                        {/* Expand icon */}
                                        <svg className="w-4 h-4 text-[#5f6368]" viewBox="0 0 24 24" fill="currentColor">
                                            <path d="M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z" />
                                        </svg>
                                    </button>
                                </div>
                            );
                        }

                        // Expanded View
                        return (
                            <div className="fixed bottom-6 right-6 z-50 w-[340px] animate-in slide-in-from-bottom-4 duration-300 fade-in">
                                <div className="bg-white rounded-lg shadow-[0_1px_3px_0_rgba(60,64,67,0.3),0_4px_8px_3px_rgba(60,64,67,0.15)] overflow-hidden">
                                    {/* Header - Changes based on completion state */}
                                    <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            {!isAllDone ? (
                                                <>
                                                    {/* Google-style spinner */}
                                                    <div className="relative w-5 h-5">
                                                        <svg className="animate-spin" viewBox="0 0 24 24" fill="none">
                                                            <circle cx="12" cy="12" r="10" stroke="#dadce0" strokeWidth="3" />
                                                            <path d="M12 2a10 10 0 0 1 10 10" stroke="#1a73e8" strokeWidth="3" strokeLinecap="round" />
                                                        </svg>
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-[14px] font-medium text-[#202124]">Reviewing document...</span>
                                                        <span className="text-[10px] text-[#5f6368]">
                                                            {selectedProvider === 'gemini' ? '🔷' : '🟢'} {PROVIDER_MODELS[selectedProvider].find(m => m.id === selectedModel)?.name || selectedModel}
                                                        </span>
                                                    </div>
                                                </>
                                            ) : (
                                                <>
                                                    {/* Checkmark icon */}
                                                    <div className="w-5 h-5 rounded-full bg-[#e6f4ea] flex items-center justify-center">
                                                        <svg className="w-3 h-3 text-[#1e8e3e]" viewBox="0 0 24 24" fill="currentColor">
                                                            <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                                                        </svg>
                                                    </div>
                                                    <span className="text-[14px] font-medium text-[#202124]">Review Complete</span>
                                                </>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1">
                                            {/* Minimize button */}
                                            <button
                                                onClick={() => setSummaryExpanded(false)}
                                                className="p-1.5 rounded-full hover:bg-gray-100 transition-colors text-[#5f6368]"
                                                title="Minimize"
                                            >
                                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                                                    <path d="M19 13H5v-2h14v2z" />
                                                </svg>
                                            </button>
                                            {/* Close button */}
                                            <button
                                                onClick={() => setQueueStarted(false)}
                                                className="p-1.5 rounded-full hover:bg-gray-100 transition-colors text-[#5f6368]"
                                                title="Close"
                                            >
                                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                                                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                                                </svg>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Content */}
                                    <div className="px-4 py-3">
                                        {/* Summary Section - Only shown when complete */}
                                        {isAllDone && (
                                            <div className="mb-3 pb-3 border-b border-gray-100">
                                                {/* Total Comments Found */}
                                                <div className="flex items-center justify-between mb-2">
                                                    <span className="text-[13px] text-[#5f6368]">Issues found</span>
                                                    <span className="text-[14px] font-semibold text-[#202124]">{totalComments}</span>
                                                </div>

                                                {/* Token Usage */}
                                                <div className="bg-[#f8f9fa] rounded-lg p-2.5 space-y-1.5">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[11px] text-[#5f6368] flex items-center gap-1.5">
                                                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                                <circle cx="12" cy="12" r="10" />
                                                                <path d="M12 6v6l4 2" />
                                                            </svg>
                                                            Token Usage
                                                        </span>
                                                        <span className="text-[11px] font-medium text-[#202124]">
                                                            {formatTokens(tokenUsage.totalTokens)} total
                                                        </span>
                                                    </div>
                                                    <div className="flex gap-3 text-[10px] text-[#80868b]">
                                                        <span>Input: {formatTokens(tokenUsage.promptTokens)}</span>
                                                        <span>Output: {formatTokens(tokenUsage.completionTokens)}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Agent List - Vertical style like Google Docs suggestions */}
                                        <div className="space-y-1">
                                            {AGENT_LIST.map(agent => (
                                                <div
                                                    key={agent.id}
                                                    className={`
                                                        flex items-center gap-3 px-2 py-1.5 rounded transition-all duration-200
                                                        ${agentStatuses[agent.id] === 'running' ? 'bg-[#e8f0fe]' : 'hover:bg-gray-50'}
                                                    `}
                                                >
                                                    {/* Status Icon */}
                                                    <div className="w-5 h-5 flex items-center justify-center flex-shrink-0">
                                                        {agentStatuses[agent.id] === 'running' ? (
                                                            <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                                                                <circle cx="12" cy="12" r="10" stroke="#c2e7ff" strokeWidth="3" />
                                                                <path d="M12 2a10 10 0 0 1 10 10" stroke="#1a73e8" strokeWidth="3" strokeLinecap="round" />
                                                            </svg>
                                                        ) : agentStatuses[agent.id] === 'completed' ? (
                                                            <svg className="w-4 h-4 text-[#1e8e3e]" viewBox="0 0 24 24" fill="currentColor">
                                                                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                                                            </svg>
                                                        ) : agentStatuses[agent.id] === 'failed' ? (
                                                            <svg className="w-4 h-4 text-[#d93025]" viewBox="0 0 24 24" fill="currentColor">
                                                                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                                                            </svg>
                                                        ) : (
                                                            <div className="w-2 h-2 rounded-full bg-[#dadce0]" />
                                                        )}
                                                    </div>

                                                    <span className={`text-[13px] flex-1 truncate transition-colors duration-200
                                                        ${agentStatuses[agent.id] === 'running' ? 'text-[#1a73e8] font-medium' :
                                                            agentStatuses[agent.id] === 'completed' ? 'text-[#5f6368]' :
                                                                agentStatuses[agent.id] === 'failed' ? 'text-[#d93025]' :
                                                                    'text-[#80868b]'}
                                                    `}>
                                                        {agent.name}
                                                    </span>

                                                    {/* Status text / Comment count */}
                                                    <span
                                                        className="text-[11px] text-[#80868b] flex-shrink-0"
                                                        title={agentStatuses[agent.id] === 'failed' && agentErrors[agent.id] ? agentErrors[agent.id] : undefined}
                                                    >
                                                        {agentStatuses[agent.id] === 'running' ? 'Checking...' :
                                                            agentStatuses[agent.id] === 'completed' ?
                                                                (agentCommentCounts[agent.id] > 0 ? `${agentCommentCounts[agent.id]} issues` : 'No issues') :
                                                                agentStatuses[agent.id] === 'failed' ? (
                                                                    <span className="cursor-help underline decoration-dotted">
                                                                        Failed {agentErrors[agent.id] ? '⚠' : ''}
                                                                    </span>
                                                                ) : 'Waiting'}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Progress Bar - Google blue style (hide when complete) */}
                                    {!isAllDone && (
                                        <div className="h-1 bg-[#e8eaed]">
                                            <div
                                                className="h-full bg-[#1a73e8] transition-all duration-500 ease-out"
                                                style={{ width: `${(completedCount / AGENT_LIST.length) * 100}%` }}
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })()}

                    {/* Error State */}
                    {error && (
                        <div className="flex flex-col items-center justify-center h-[400px] text-center p-8">
                            <div className="w-12 h-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mb-4">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>
                            <h3 className="text-lg font-semibold mb-2">Failed to load document</h3>
                            <p className="text-sm text-muted-foreground max-w-md mb-6">{error}</p>
                            <Link to="." className="text-sm font-medium text-primary hover:underline">Try again</Link>
                        </div>
                    )}

                    {/* Empty State */}
                    {!doc && !isLoadingDoc && !error && (
                        <div className="flex flex-col items-center justify-center h-[400px] text-center p-8 text-muted-foreground">
                            <svg className="w-16 h-16 mb-4 opacity-20" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <p className="text-lg font-medium text-foreground">No document loaded</p>
                            <p className="text-sm">Enter a Google Docs URL above to start reviewing.</p>
                        </div>
                    )}

                    {/* Document Content */}
                    {doc && (
                        <div
                            ref={containerRef}
                            className={`relative p-8 md:p-12 min-h-[800px] transition-opacity duration-300`}
                        >
                            <DocumentRenderer document={doc as any} ref={docRef} />

                            {/* Comments Layer */}
                            {(activeComment || isHoveringTooltip) && (
                                <div
                                    onMouseEnter={handleTooltipMouseEnter}
                                    onMouseLeave={handleTooltipMouseLeave}
                                >
                                    <CommentTooltip
                                        comment={activeComment}
                                        targetRect={activeRect}
                                        containerRef={containerRef}
                                        onDismiss={handleDismissComment}
                                        onAccept={handleAcceptComment}
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
