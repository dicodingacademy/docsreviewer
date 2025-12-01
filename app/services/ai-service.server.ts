import type { Comment } from "~/types/docs";
import { GoogleGenAI, Type, type Schema } from "@google/genai";

// Initialize Gemini API
const genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || "",
});

const CHUNK_SIZE = 20000;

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
                    text: `Kamu akan menerima sebuah artikel. Tugasmu adalah melakukan *review improvement* terhadap artikel tersebut.

                            Berikan penilaian secara **komprehensif**, mencakup aspek-aspek berikut:

                            1.  **Kejelasan dan Kelengkapan Konten** -- apakah ide tersampaikan dengan jelas, logis, dan informatif.
                            2.  **Struktur dan Alur Penulisan** -- apakah artikel mengalir dengan baik, mulai dari pembukaan, isi, hingga penutup.
                            3.  **Bahasa dan Tata Tulis** -- perhatikan typo, tata bahasa, EYD/KBBI, penggunaan tanda baca, dan keterbacaan kalimat.
                            4.  **Gaya Penulisan** -- apakah konsisten dan sesuai konteks (formal/informal).
                            5.  **Eksakness Konten** -- apakah ada bagian yang perlu diperjelas, ditambah, dikurangi, atau diperbaiki.
                            6.  **Rekomendasi Perbaikan** -- berikan saran konkret dan actionable untuk memperbaiki kualitas artikel.

                            Untuk setiap komentar, tentukan \`type\` yang paling sesuai:
                            -   \`improvement\`: Saran perbaikan konten, struktur, atau gaya penulisan.
                            -   \`typo\`: Kesalahan ketik, tata bahasa, atau tanda baca.
                            -   \`praise\`: Pujian untuk bagian yang sudah ditulis dengan baik.
                            -   \`other\`: Komentar umum atau catatan lain.

                            **PENTING**: Format \`text\` komentar MENGGUNAKAN HTML SEMANTIK agar mudah dibaca. Gunakan tag seperti <strong> untuk penekanan, <ul>/<li> untuk daftar poin, dan <br> untuk baris baru. Jangan gunakan Markdown di dalam field \`text\`.

                            Sampaikan review secara terstruktur dan mudah dipahami.`,
                }
            ],
        };

        const chunks = chunkText(text, CHUNK_SIZE);
        console.log(`Processing ${chunks.length} chunks...`);

        const promises = chunks.map(async (chunk, index) => {
            try {
                const result = await genAI.models.generateContent({
                    model: 'gemini-2.0-flash',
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
