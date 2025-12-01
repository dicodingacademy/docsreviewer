import { useState, useEffect, useRef } from "react";
import type { Route } from "./+types/docs";
import { Form, Link } from "react-router";
import { getGoogleDoc } from "~/services/google-docs.server";
import { DocumentRenderer } from "~/components/docs/DocumentRenderer";
import { useCommentInjector } from "~/hooks/useCommentInjector";
import { CommentTooltip } from "~/components/docs/CommentTooltip";
import { mockComments } from "~/data/mock-comments";
import type { Comment } from "~/types/docs";
import { AIReviewButton } from "~/components/docs/AIReviewButton";
import { getSession } from "~/lib/session.server";
import { analyzeDocument } from "~/services/ai-service";

export function meta({ }: Route.MetaArgs) {
    return [
        { title: "Google Docs Viewer" },
        { name: "description", content: "A premium Google Docs viewer experience" },
    ];
}

export const loader = async ({ request }: Route.LoaderArgs) => {
    const url = new URL(request.url);
    const documentId = url.searchParams.get("documentId");
    const session = await getSession(request.headers.get("Cookie"));
    const user = session.get("user");

    let doc = null;
    let error = null;

    if (documentId && user) {
        try {
            doc = await getGoogleDoc(request, documentId);
        } catch (e: any) {
            console.error("Error loading doc:", e);
            error = e.message;
        }
    }

    return { doc, error, documentId, user };
};

export default function DocsPage({ loaderData }: Route.ComponentProps) {
    const { doc, error, documentId, user } = loaderData;
    const [comments, setComments] = useState<Comment[]>(mockComments);
    const [isReviewing, setIsReviewing] = useState(false);
    const docRef = useRef<HTMLDivElement>(null);

    const {
        activeComment,
        tooltipPosition,
        injectComments,
    } = useCommentInjector(docRef, comments);

    useEffect(() => {
        if (doc) {
            // Small delay to ensure DOM is rendered
            setTimeout(() => {
                injectComments();
            }, 100);
        }
    }, [doc, comments, injectComments]);

    const handleAIReview = async () => {
        if (!doc || !doc.body?.content) return;
        setIsReviewing(true);
        try {
            // Extract text content from document (simplified)
            // In a real app, we'd traverse the doc structure to get plain text
            const textContent = JSON.stringify(doc.body.content);
            const newComments = await analyzeDocument(textContent);
            setComments((prev) => [...prev, ...newComments]);
        } catch (error) {
            console.error("AI Review failed:", error);
        } finally {
            setIsReviewing(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#F9FBFD] font-sans text-gray-900">
            {/* Header */}
            <header className="sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm">
                <div className="max-w-[1600px] mx-auto px-4 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2 text-blue-600">
                            <svg className="w-8 h-8" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 2l5 5h-5V4zM6 20V4h5v5h5v11H6z" />
                            </svg>
                            <span className="text-xl font-semibold tracking-tight text-gray-800">
                                Docs Viewer
                            </span>
                        </div>
                    </div>

                    <div className="flex-1 max-w-2xl mx-auto px-8">
                        <Form method="get" className="relative group">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <svg
                                    className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                >
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth={2}
                                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                                    />
                                </svg>
                            </div>
                            <input
                                type="text"
                                name="documentId"
                                defaultValue={documentId || ""}
                                placeholder="Paste Google Doc ID..."
                                className="block w-full pl-10 pr-3 py-2.5 border border-gray-200 rounded-xl leading-5 bg-gray-50 placeholder-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all duration-200 sm:text-sm"
                            />
                        </Form>
                    </div>

                    <div className="flex items-center gap-4">
                        {user ? (
                            <>
                                <div className="flex items-center gap-3 pl-4 border-l border-gray-200">
                                    {user.picture && (
                                        <img
                                            src={user.picture}
                                            alt={user.name}
                                            className="w-8 h-8 rounded-full border border-gray-200"
                                        />
                                    )}
                                    <div className="text-sm">
                                        <p className="font-medium text-gray-700">{user.name}</p>
                                    </div>
                                </div>
                                <Form action="/auth/logout" method="post">
                                    <button
                                        type="submit"
                                        className="text-sm font-medium text-gray-500 hover:text-red-600 transition-colors"
                                    >
                                        Sign Out
                                    </button>
                                </Form>
                            </>
                        ) : (
                            <a
                                href="/auth/google"
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm hover:shadow"
                            >
                                Sign In
                            </a>
                        )}
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-[1200px] mx-auto py-8 px-4 sm:px-6 lg:px-8">
                {!user ? (
                    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
                        <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-6">
                            <svg className="w-8 h-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                            </svg>
                        </div>
                        <h2 className="text-2xl font-bold text-gray-900 mb-2">Authentication Required</h2>
                        <p className="text-gray-500 mb-8 max-w-md">
                            Please sign in with your Google account to access and view documents securely.
                        </p>
                        <a
                            href="/auth/google"
                            className="inline-flex items-center gap-3 px-6 py-3 rounded-xl bg-white border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 hover:border-gray-300 transition-all shadow-sm hover:shadow-md"
                        >
                            <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5" />
                            Sign In with Google
                        </a>
                    </div>
                ) : error ? (
                    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
                        <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mb-6">
                            <svg
                                className="w-8 h-8 text-red-500"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                                />
                            </svg>
                        </div>
                        <h3 className="text-xl font-bold text-gray-900 mb-2">
                            Unable to Load Document
                        </h3>
                        <p className="text-gray-500 max-w-md mb-8">{error}</p>
                        {error.includes("Unauthorized") || error.includes("Access token") ? (
                            <a
                                href="/auth/google"
                                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 transition-all shadow-sm hover:shadow-md"
                            >
                                Sign In with Google
                            </a>
                        ) : (
                            <Link
                                to="."
                                className="text-blue-600 hover:text-blue-700 font-medium"
                            >
                                Try Again
                            </Link>
                        )}
                    </div>
                ) : doc ? (
                    <div className="relative">
                        <div className="absolute right-0 top-0 -mt-16 mr-4">
                            <AIReviewButton onReview={handleAIReview} isLoading={isReviewing} />
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 min-h-[1100px] p-16 relative">
                            <DocumentRenderer document={doc as any} ref={docRef} />
                            <CommentTooltip
                                comment={activeComment}
                                position={tooltipPosition}
                            />
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center opacity-60">
                        <div className="w-20 h-20 bg-gray-100 rounded-2xl flex items-center justify-center mb-6">
                            <svg
                                className="w-10 h-10 text-gray-400"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.5}
                                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                                />
                            </svg>
                        </div>
                        <p className="text-xl font-medium text-gray-900 mb-2">
                            Ready to View
                        </p>
                        <p className="text-gray-500">
                            Paste a Google Doc ID above to get started
                        </p>
                    </div>
                )}
            </main>
        </div>
    );

}
