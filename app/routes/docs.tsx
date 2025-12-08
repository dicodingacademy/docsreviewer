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

                    const response = await fetch("/api/ai-review", {
                        method: "POST",
                        body: formData,
                    });

                    if (!response.ok) throw new Error("API failed");

                    const data = await response.json();
                    if (data.comments) {
                        setComments(prev => [...prev, ...data.comments]);
                    }
                    updateAgentStatus(nextAgent.id, 'completed');
                } catch (err) {
                    console.error(`Agent ${nextAgent.id} failed:`, err);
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

    useEffect(() => {
        if (doc) {
            const timer = setTimeout(() => injectComments(), 100);
            return () => clearTimeout(timer);
        }
    }, [doc, comments, injectComments]);

    const isLoadingDoc = !doc && docUrl && !error;

    // Are any agents strictly running?
    const isAnyAgentRunning = Object.values(agentStatuses).some(s => s === 'running' || s === 'pending');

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
                <div className="mb-8 max-w-2xl mx-auto">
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
                        <button type="submit" className="inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2">
                            Load Doc
                        </button>
                    </Form>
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

                    {/* Agents Status Overlay */}
                    {queueStarted && isAnyAgentRunning && (
                        <div className="absolute top-4 right-4 z-50 w-72 bg-background/95 backdrop-blur-sm border border-border rounded-lg shadow-lg p-4">
                            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                                <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                                </span>
                                AI Editors Working
                            </h3>
                            <div className="space-y-3">
                                {AGENT_LIST.map(agent => (
                                    <div key={agent.id} className="flex items-center justify-between text-sm">
                                        <div className="flex items-center gap-2">
                                            <span className={`w-2 h-2 rounded-full ${agentStatuses[agent.id] === 'running' ? 'bg-blue-500 animate-pulse' :
                                                    agentStatuses[agent.id] === 'completed' ? 'bg-green-500' :
                                                        agentStatuses[agent.id] === 'failed' ? 'bg-red-500' :
                                                            'bg-gray-300'
                                                }`} />
                                            <span className={agentStatuses[agent.id] === 'running' ? 'font-medium' : 'text-muted-foreground'}>
                                                {agent.name}
                                            </span>
                                        </div>
                                        <span className="text-xs text-muted-foreground capitalize">
                                            {agentStatuses[agent.id]}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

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
                            {comments.length > 0 && (
                                <CommentTooltip
                                    comment={activeComment}
                                    targetRect={activeRect}
                                    containerRef={containerRef}
                                />
                            )}
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
