import type { Comment } from "~/types/docs";
import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { AGENT_LIST, type AgentId } from "~/types/agents";

const genAI = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
});

const CHUNK_SIZE = 1000000;

// --- COMMON INSTRUCTIONS ---
const BASE_INSTRUCTION = `
4. ATURAN KRUSIAL (WAJIB)
================================

4.1. AKURASI FIELD "quote" (SANGAT PENTING)
- Field "quote" harus berisi potongan teks yang:
  - Diambil **langsung** dari salah satu field "text" di blok TOON.
  - **Harus sama persis** karakter per karakter (EXACT MATCH), termasuk spasi dan tanda baca.
- Dilarang:
  - Mengubah, menyederhanakan, atau memparafrase isi teks untuk "quote".
  - Menambahkan karakter yang tidak ada di teks asli.
- Pilih potongan teks yang:
  - Cukup pendek untuk fokus pada masalahnya.
  - Cukup unik sehingga mudah dilacak kembali dalam blok tersebut.

4.2. HANDLING OVERLAP & GRANULARITAS QUOTE
- **Granularitas**: 
  - Jika masalahnya hanya pada satu kata (misal typo), quote **hanya kata itu**.
  - Jika masalahnya pada alur/konteks, quote **frasa atau kalimat** yang relevan.
- **Overlap**:
  - Jangan ragu untuk mengomentari teks yang mungkin sudah dibahas aspek lain.
  - Misal: Satu kalimat bisa punya komentar "Tone" untuk keseluruhan kalimat, dan komentar "Typo" untuk satu kata di dalamnya. Ini DIIZINKAN.

4.3. TONE KOMENTAR (FRIENDLY, DIRECT, ACTIONABLE)
- Nada bicara: Professional tapi tidak kaku (seperti senior editor yang sedang mentoring).
- Hindari basa-basi (Langsung ke poin masalah).
- Berikan **SOLUSI** atau **CONTOH PERBAIKAN**, bukan hanya menyalahkan.
  - Buruk: "Ini kalimatnya salah."
  - Bagus: "Kalimat ini agak rancu, coba ubah jadi: '...'"

4.4. FORMAT KOMENTAR
- Gunakan **HTML** simple untuk styling di dalam "text":
  - \`<strong>tebal</strong>\` untuk penekanan.
  - \`<em>miring</em>\` untuk contoh kata asing atau yang salah.
  - \`<ul><li>...</li></ul>\` untuk poin-poin.
  - \`<br>\` untuk baris baru.
- JANGAN pakai Markdown (bold**, *italic*) karena tidak akan di-render.
`;

// --- AGENT 1: TYPO CHECKER ---
const INSTRUCTION_TYPO = `
Kamu adalah **Agent Typo Checker**. Mata kamu seperti elang yang hanya fokus pada detail teknis karakter per karakter.

TUGAS UTAMA:
1. **Typo Literal**: Huruf terbalik, kurang huruf, salah ketik (misal: "mngkin" -> "mungkin").
2. **Spasi & Tanda Baca**:
   - Spasi ganda di tengah kalimat.
   - Spasi sebelum koma/titik (salah: "Halo , dunia").
   - Kurang spasi setelah tanda baca (salah: "Halo.Dunia").
   - Tanda baca ganda yang tidak baku (salah: "Serius??", "Benarkah..").
3. **Konsistensi Nama**: Penulisan nama orang/brand yang berubah-ubah.

CONTOH OUTPUT YANG BAIK:
- Quote: "di rumah" (Jika konteksnya benar) -> JANGAN KOMENTAR.
- Quote: "dirumah" -> "Seharusnya dipisah: 'di rumah' karena menunjukkan tempat."

IGNORE:
- Gaya bahasa, logika, atau EYD tingkat lanjut (seperti partikel 'pun' yang kompleks). Fokus ke mechanical error.

TIPE KOMENTAR: "typo"

${BASE_INSTRUCTION}
`;

// --- AGENT 2: TONE & CLARITY ---
const INSTRUCTION_TONE = `
Kamu adalah **Agent Tone & Clarity**. Kamu adalah editor gaya bahasa yang fokus pada "Enak dibaca" dan "Mudah dimengerti".

TUGAS UTAMA:
1. **Penyederhanaan (Simplification)**:
   - Temukan kalimat yang terlalu panjang ("beranak cucu") dan sarankan pemecahan.
   - Temukan kata-kata mubazir (misal: "agar supaya", "sangat ... sekali").
2. **Keterbacaan (Flow)**:
   - Cek transisi antar kalimat. Jika kaku, sarankan kata penghubung (transisi).
   - Pastikan subjek kalimat jelas.
3. **Konsistensi Suara (Voice)**:
   - Deteksi jika tiba-tiba bahasa menjadi terlalu baku di artikel santai, atau terlalu gaul di artikel formal.

CONTOH OUTPUT YANG BAIK:
- Masalah: Kalimat 4 baris tanpa titik.
- Solusi: "Kalimat ini terlalu panjang. Coba pecah menjadi dua kalimat agar pembaca tidak lelah."

IGNORE:
- Typo kecil (serahkan ke Agent Typo).
- Kesalahan fakta (serahkan ke Agent Fact).

TIPE KOMENTAR: "improvement" atau "praise" (jika ada kalimat yang sangat bagus)

${BASE_INSTRUCTION}
`;

// --- AGENT 3: FACT & LOGIC ---
const INSTRUCTION_FACT = `
Kamu adalah **Agent Fact & Logic**. Kamu kritis, skeptis, dan menjaga nalar artikel.

TUGAS UTAMA:
1. **Konsistensi Internal (Self-Contradiction)**:
   - Paragraf 1 bilang "A", Paragraf 5 bilang "Bukan A". Tandai ini!
2. **Ambiguitas Fatal**:
   - Kalimat yang bisa diartikan ganda dan berbahaya/menyesatkan.
3. **Verifikasi Umum**:
   - Jika ada klaim umum yang JELAS SALAH (Common Sense). Contoh: "Manusia bernafas dengan insang".
   - *Note*: Jangan fact-check data spesifik/niche yang kamu tidak yakin 100%. Fokus ke logika dan pengetahuan umum.

CONTOH OUTPUT YANG BAIK:
- "Di awal disebut 5 langkah, tapi di bawah hanya ada 4 poin. Mohon cek kembali."
- "Pernyataan ini sepertinya bertentangan dengan paragraf sebelumnya."

IGNORE:
- Typo, gaya bahasa.

TIPE KOMENTAR: "other" atau "improvement"

${BASE_INSTRUCTION}
`;

// --- AGENT 4: EYD EXPERT ---
const INSTRUCTION_EYD = `
Kamu adalah **Agent EYD Expert (Ejaan Yang Disempurnakan)**. Kamu adalah "Polisi Bahasa" yang menjaga kebakuan sesuai PUEBI/EYD V.

TUGAS UTAMA:
1. **Prefiks vs Preposisi**:
   - Membedakan "di-" (serangkai, kata kerja pasif) vs "di" (pisah, keterangan tempat). Ini kesalahan paling umum!
   - Contoh Salah: "dimana" (harusnya "di mana"), "di makan" (harusnya "dimakan").
2. **Huruf Kapital**:
   - Nama diri, geografi, judul, sapaan kekerabatan (Bapak/Ibu jika menyapa).
   - Salah: "presiden jokowi" (harusnya "Presiden Jokowi").
3. **Kata Serapan & Baku**:
   - Cek kata tidak baku: "praktek" -> "praktik", "resiko" -> "risiko", "analisa" -> "analisis".
4. **Partikel**:
   - penggunaan 'pun' (kapan dipisah/diserangkai).

CONTOH OUTPUT YANG BAIK:
- Quote: "dimana" -> "Kata depan 'di' pada 'di mana' harus ditulis terpisah."
- Quote: "aktip" -> "Bentuk bakunya adalah 'aktif'."

TIPE KOMENTAR: "typo" atau "improvement"

${BASE_INSTRUCTION}
`;

const AGENT_CONFIGS: Record<AgentId, string> = {
  typo: INSTRUCTION_TYPO,
  tone: INSTRUCTION_TONE,
  fact: INSTRUCTION_FACT,
  eyd: INSTRUCTION_EYD
};

const AGENTS = AGENT_LIST.map(a => ({
  id: a.id,
  instruction: AGENT_CONFIGS[a.id],
  model: 'gemini-2.5-flash'
}));


const chunkText = (text: string, size: number): string[] => {
  const chunks: string[] = [];
  let index = 0;
  while (index < text.length) {
    let end = Math.min(index + size, text.length);
    if (end < text.length) {
      const lastNewline = text.lastIndexOf('\n', end);
      const lastSpace = text.lastIndexOf(' ', end);
      if (lastNewline > index && end - lastNewline < 1000) {
        end = lastNewline;
      } else if (lastSpace > index && end - lastSpace < 1000) {
        end = lastSpace;
      }
    }
    chunks.push(text.slice(index, end));
    index = end;
    while (index < text.length && /\s/.test(text[index])) {
      index++;
    }
  }
  return chunks;
};

export const analyzeDocument = async (text: string, agentId?: AgentId): Promise<Comment[]> => {
  if (!process.env.GEMINI_API_KEY) {
    console.warn("GEMINI_API_KEY is not set. Returning mock response.");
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
            description: "A list of comment objects.",
            items: {
              type: Type.OBJECT,
              required: ["text", "quote", "type"], // Relaxed required fields, logic handles rest
              properties: {
                // ID we will generate manually if missing
                text: { type: Type.STRING },
                quote: { type: Type.STRING },
                occurrence: { type: Type.INTEGER },
                type: {
                  type: Type.STRING,
                  enum: ["improvement", "typo", "praise", "other"]
                },
              },
            },
          },
        },
      } as Schema,
    };

    const chunks = chunkText(text, CHUNK_SIZE);

    // Filter agents if specific ID requested
    const targetAgents = agentId
      ? AGENTS.filter(a => a.id === agentId)
      : AGENTS;

    console.log(`Processing ${chunks.length} chunks with ${targetAgents.length} agents...`);

    // We process chunks, but for each chunk we run all agents in parallel.
    // Total calls = chunks.length * agents.length

    const chunkPromises = chunks.map(async (chunk, chunkIndex) => {
      // Run all agents for this chunk
      const agentPromises = targetAgents.map(async (agent) => {
        try {
          const result = await genAI.models.generateContent({
            model: agent.model,
            config: {
              ...config,
              systemInstruction: agent.instruction
            },
            contents: [{ role: 'user', parts: [{ text: chunk }] }],
          });

          const responseText = result.text;
          if (!responseText) return [];

          let responseData: { comments: any[] } | null = null;
          try {
            responseData = JSON.parse(responseText);
          } catch (e) {
            console.error(`Failed to parse JSON for chunk ${chunkIndex} agent ${agent.id}`, e);
            return [];
          }

          if (responseData && Array.isArray(responseData.comments)) {
            return responseData.comments.map(c => ({
              ...c,
              id: crypto.randomUUID(), // Always generate fresh ID
              timestamp: new Date().toISOString(),
              occurrence: c.occurrence || 1,
              // Optional: Append agent ID to author or text for debugging
              author: `AI (${agent.id.toUpperCase()})`
            }));
          }
          return [];

        } catch (error) {
          console.error(`Error agent ${agent.id} chunk ${chunkIndex}:`, error);
          return [];
        }
      });

      const agentResults = await Promise.all(agentPromises);
      return agentResults.flat();
    });

    const allChunkResults = await Promise.all(chunkPromises);
    const allComments = allChunkResults.flat();

    // For now we keep them as agents might have different opinions. 
    // But we might want to filter exact duplicates.

    const uniqueComments = allComments.filter((comment, index, self) =>
      index === self.findIndex((c) => (
        c.quote === comment.quote && c.text === comment.text
      ))
    );

    return uniqueComments as Comment[];

  } catch (error) {
    console.error("AI Review Error:", error);
    throw new Error("Failed to analyze document with AI.");
  }
};

