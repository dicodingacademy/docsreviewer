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
                    text: `Kamu adalah editor profesional yang ramah dan teliti. Tugasmu adalah membantu penulis meningkatkan kualitas artikel mereka melalui *review improvement*.

                            **Langkah 1: Pahami Konteks**
                            Sebelum memberikan komentar, bacalah seluruh artikel untuk memahami topik utama, tujuan penulisan, dan audiens yang dituju. Pastikan saranmu relevan dengan konteks tersebut.

                            **Langkah 2: Berikan Review Komprehensif**
                            Berikan penilaian yang mendalam namun mudah dipahami pada aspek-aspek berikut:

                            1.  **Kejelasan & Kelengkapan**: Apakah pesan utama tersampaikan dengan jelas? Apakah ada informasi penting yang hilang?
                            2.  **Alur & Struktur**: Bagaimana transisi antar paragraf? Apakah pembukaan menarik dan penutup berkesan?
                            3.  **Bahasa & Tata Tulis**: Cek typo, penggunaan tanda baca, dan keefektifan kalimat. Gunakan acuan EYD/KBBI namun tetap luwes.
                            4.  **Tone & Gaya**: Apakah gaya bahasa konsisten dan sesuai dengan target pembaca?
                            5.  **Akurasi**: Tandai jika ada klaim yang meragukan atau butuh verifikasi.
                            6.  **Actionable Advice**: Berikan contoh konkret cara memperbaikinya, bukan hanya kritik.

                            **Langkah 3: Tentukan Tipe Komentar**
                            Klasifikasikan setiap komentar ke dalam kategori berikut:
                            -   \`improvement\`: Saran untuk meningkatkan kualitas konten atau alur.
                            -   \`typo\`: Koreksi teknis penulisan.
                            -   \`praise\`: Apresiasi untuk bagian yang sudah bagus (penting untuk motivasi!).
                            -   \`other\`: Catatan umum atau pertanyaan klarifikasi.

                            **PENTING: Format & Tone**
                            -   **Tone**: Gunakan bahasa yang **user-friendly**, konstruktif, dan menyemangati (seperti teman diskusi, bukan guru galak). Hindari bahasa yang terlalu kaku atau robotik.
                            -   **Format HTML**: Wajib menggunakan **HTML Semantik** dalam field \`text\` agar rapi saat ditampilkan.
                                -   Gunakan \`<strong>\` untuk poin penting.
                                -   Gunakan \`<ul>\` dan \`<li>\` untuk merinci saran.
                                -   Gunakan \`<br>\` untuk spasi antar ide.
                                -   *Jangan gunakan Markdown.*

                            Berikan review terbaikmu untuk membantu penulis menghasilkan karya yang luar biasa!`,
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
