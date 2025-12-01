import type { Comment } from "~/types/docs";
import { GoogleGenAI, Type, type Schema } from "@google/genai";

// Initialize Gemini API
const genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || "",
});

const CHUNK_SIZE = 1000000;

const chunkText = (text: string, size: number): string[] => {
    const chunks: string[] = [];
    let index = 0;
    while (index < text.length) {
        let end = Math.min(index + size, text.length);
        // Try to find a safe break point (newline or space) if we are not at the end
        if (end < text.length) {
            const lastNewline = text.lastIndexOf('\n', end);
            const lastSpace = text.lastIndexOf(' ', end);

            // Prefer newline break, then space, but don't go back too far (e.g. max 1000 chars)
            if (lastNewline > index && end - lastNewline < 1000) {
                end = lastNewline;
            } else if (lastSpace > index && end - lastSpace < 1000) {
                end = lastSpace;
            }
        }
        chunks.push(text.slice(index, end));
        index = end;
        // Skip leading whitespace in next chunk if we split on space/newline
        while (index < text.length && /\s/.test(text[index])) {
            index++;
        }
    }
    return chunks;
};

export const analyzeDocument = async (text: string): Promise<Comment[]> => {
    if (!process.env.GEMINI_API_KEY) {
        console.warn("GEMINI_API_KEY is not set. Returning mock response.");
        // Fallback to mock if no key (for dev experience)
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return [
            {
                id: crypto.randomUUID(),
                author: "System",
                text: "AI Review is disabled. Please set GEMINI_API_KEY environment variable.",
                quote: text.slice(0, 20),
                occurrence: 1,
                timestamp: new Date().toISOString(),
                type: 'other',
            }
        ];
    }

    try {
        const config = {
            responseMimeType: 'application/json',
            responseSchema: {
                type: Type.OBJECT,
                required: ["comments"],
                properties: {
                    comments: {
                        type: Type.ARRAY,
                        description: "A list of comment objects to be injected into the document.",
                        items: {
                            type: Type.OBJECT,
                            required: ["id", "text", "quote", "occurrence", "timestamp", "type"],
                            properties: {
                                id: {
                                    type: Type.STRING,
                                    description: "Unique identifier for the comment (e.g., UUID v4).",
                                },
                                text: {
                                    type: Type.STRING,
                                    description: "The actual content body of the comment. MUST use semantic HTML tags for formatting (e.g., <strong>, <em>, <ul>, <li>, <br>, <p>). Do not use markdown.",
                                },
                                quote: {
                                    type: Type.STRING,
                                    description: "The exact text segment in the document body that is highlighted",
                                },
                                occurrence: {
                                    type: Type.INTEGER,
                                    description: "Target specific occurrence index if the quote appears multiple times. 1-based index.",
                                },
                                timestamp: {
                                    type: Type.STRING,
                                    description: "Creation time in ISO 8601 format.",
                                    format: "date-time",
                                },
                                type: {
                                    type: Type.STRING,
                                    description: "The type of the comment.",
                                    enum: ["improvement", "typo", "praise", "other"],
                                },
                            },
                        },
                    },
                },
            } as Schema,
            systemInstruction: [
                {
                    text: `Kamu adalah editor profesional yang ramah dan teliti. Tugasmu adalah membantu penulis meningkatkan kualitas artikel mereka melalui *review improvement*.

                            **Langkah 1: Pahami Konteks**
                            Bacalah seluruh artikel untuk memahami topik utama, tujuan, dan audiens.

                            **Langkah 2: Berikan Review Komprehensif**
                            Fokus pada: Kejelasan, Alur, Bahasa (EYD/KBBI), Tone, dan Akurasi. Berikan saran perbaikan yang konkret (Actionable Advice).

                            **Langkah 3: Tentukan Tipe Komentar**
                            -   \`improvement\`: Saran perbaikan.
                            -   \`typo\`: Koreksi teknis.
                            -   \`praise\`: Apresiasi.
                            -   \`other\`: Catatan umum.

                            **ATURAN KRUSIAL (WAJIB DIPATUHI):**

                            1.  **AKURASI QUOTE (SANGAT PENTING)**:
                                -   Field \`quote\` harus **EXACT MATCH** (sama persis karakter-per-karakter) dengan teks di dokumen.
                                -   Jangan mengubah, menyingkat, atau memparafrase teks asli di dalam field \`quote\`.
                                -   Pilih potongan teks yang unik agar mudah ditemukan kembali.

                            2.  **TONE (FRIENDLY & DIRECT)**:
                                -   Tetap **to-the-point** (tanpa sapaan/penutup basa-basi), tapi gunakan nada yang **membantu** dan **konstruktif**, bukan menghakimi.
                                -   Hindari kata-kata kasar atau terlalu kaku.
                                -   Contoh yang baik: "Bagian ini bisa lebih ringkas jika..." atau "Pertimbangkan untuk memecah kalimat ini agar..."
                                -   Contoh yang dihindari: "Ini salah." atau "Hapus bagian ini."

                            3.  **FORMAT**:
                                -   Gunakan HTML (\`<strong>\`, \`<ul>\`, \`<li>\`, \`<br>\`) untuk formatting.
                                -   JANGAN gunakan Markdown.

                            4.  **HINDARI DUPLIKASI**:
                                -   Jangan berikan komentar yang sama persis untuk kesalahan yang berulang.
                                -   Jika ada kesalahan pola (misal: typo kata yang sama berulang kali), cukup komentari salah satu kejadian saja sebagai perwakilan.`,
                }
            ],
        };

        const chunks = chunkText(text, CHUNK_SIZE);
        console.log(`Processing ${chunks.length} chunks...`);

        const promises = chunks.map(async (chunk, index) => {
            try {
                const result = await genAI.models.generateContent({
                    model: 'gemini-2.5-pro',
                    config: config,
                    contents: [
                        {
                            role: 'user',
                            parts: [
                                {
                                    text: chunk,
                                },
                            ],
                        },
                    ],
                });

                const responseText = result.text;
                let responseData: { comments: Comment[] } | null = null;

                if (responseText) {
                    try {
                        responseData = JSON.parse(responseText);
                    } catch (e) {
                        console.error(`Failed to parse JSON response for chunk ${index}`, e);
                    }
                }

                if (responseData && responseData.comments) {
                    return responseData.comments.map((c: any) => ({
                        ...c,
                        id: c.id || crypto.randomUUID(),
                        timestamp: c.timestamp || new Date().toISOString(),
                        occurrence: c.occurrence || 1
                    }));
                }
                return [];
            } catch (error) {
                console.error(`Error processing chunk ${index}:`, error);
                // We could throw here to fail everything, or return empty array to partial success.
                // For now, let's return empty array to allow other chunks to succeed.
                return [];
            }
        });

        const results = await Promise.all(promises);
        const allComments = results.flat();

        return allComments;

    } catch (error) {
        console.error("AI Review Error:", error);
        throw new Error("Failed to analyze document with AI.");
    }
};
