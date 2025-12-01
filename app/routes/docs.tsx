import { useState, useEffect, useRef } from "react";
import type { Route } from "./+types/docs";
import { Form, Link, useFetcher, redirect, useSubmit } from "react-router";
import { getGoogleDoc } from "~/services/google-docs.server";
import { DocumentRenderer } from "~/components/docs/DocumentRenderer";
import { useCommentInjector } from "~/hooks/useCommentInjector";
import { CommentTooltip } from "~/components/docs/CommentTooltip";
import { mockComments } from "~/data/mock-comments";
import type { Comment } from "~/types/docs";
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

export default function DocsPage({ loaderData }: Route.ComponentProps) {
    const { doc, error, docUrl, user } = loaderData;
    const [comments, setComments] = useState<Comment[]>([]);
    const docRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const fetcher = useFetcher();
    const submit = useSubmit();

    // Review status
    const isReviewing = fetcher.state === "submitting" || fetcher.state === "loading";
    const [hasReviewed, setHasReviewed] = useState(false);

    // Auto-trigger review when doc is loaded
    useEffect(() => {
        if (doc && doc.body?.content && !hasReviewed && !isReviewing && comments.length === 0) {
            const textContent = JSON.stringify(doc.body.content);
            fetcher.submit(
                { textContent },
                { method: "post", action: "/api/ai-review" }
            );
            setHasReviewed(true);
        }
    }, [doc, hasReviewed, isReviewing, comments.length, fetcher]);

    // Handle review results
    useEffect(() => {
        if (fetcher.data?.comments) {
            setComments((prev) => [...prev, ...fetcher.data.comments]);
        }
    }, [fetcher.data]);

    const {
        activeComment,
        activeRect,
        injectComments,
    } = useCommentInjector(docRef, containerRef, comments);

    useEffect(() => {
        if (doc) {
            // Small delay to ensure DOM is ready
            const timer = setTimeout(() => {
                injectComments();
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [doc, comments, injectComments]);

    const isLoadingDoc = !doc && docUrl && !error;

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
                                {user.picture ? (
                                    <img src={user.picture} alt={user.name} className="w-8 h-8 rounded-full ring-2 ring-border" />
                                ) : (
                                    <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-xs font-medium">
                                        {user.name.charAt(0)}
                                    </div>
                                )}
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
                    <Form method="get" className="flex gap-2">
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

                    {/* Loading State (Review) */}
                    {isReviewing && (
                        <div className="absolute inset-0 z-50 flex flex-col items-center justify-start pt-20 bg-background/60 backdrop-blur-sm rounded-lg">
                            <div className="sticky top-24 flex items-center gap-3 bg-background border border-border px-6 py-4 rounded-full shadow-lg">
                                <span className="relative flex h-3 w-3">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-500"></span>
                                </span>
                                <p className="text-sm font-medium">AI is reviewing content...</p>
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
                            className={`relative p-8 md:p-12 min-h-[800px] transition-opacity duration-300 ${isReviewing ? 'opacity-50 pointer-events-none select-none' : ''}`}
                        >
                            <DocumentRenderer document={doc as any} ref={docRef} />

                            {/* Comments Layer */}
                            {!isReviewing && (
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
