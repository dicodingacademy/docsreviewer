import type { Comment, StructuralElement, Paragraph, ParagraphElement, TextStyle } from "~/types/docs";
import { AGENT_LIST, type AgentId } from "~/types/agents";
import { type AIProvider, PROVIDER_MODELS } from "./providers/types";
import { callGemini, isGeminiConfigured } from "./providers/gemini";
import { callOpenAI, isOpenAIConfigured } from "./providers/openai";
import type { ReviewContext } from "~/types/review-context";


const convertToSemanticHtml = (content: StructuralElement[]): string => {
  const htmlParts: string[] = [];
  let currentListType: 'ul' | 'ol' | null = null;
  let currentListId: string | null = null;

  const applyTextStyle = (text: string, style?: TextStyle): string => {
    if (!style || !text.trim()) return escapeHtml(text);

    let result = escapeHtml(text);
    if (style.bold) result = `<strong>${result}</strong>`;
    if (style.italic) result = `<em>${result}</em>`;
    return result;
  };

  const escapeHtml = (text: string): string => {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  };

  const getHeadingTag = (namedStyleType: string): string => {
    const headingMap: Record<string, string> = {
      'TITLE': 'h1',
      'HEADING_1': 'h1',
      'HEADING_2': 'h2',
      'HEADING_3': 'h3',
      'HEADING_4': 'h4',
      'HEADING_5': 'h5',
      'HEADING_6': 'h6',
      'SUBTITLE': 'h2',
      'NORMAL_TEXT': 'p'
    };
    return headingMap[namedStyleType] || 'p';
  };

  const extractParagraphText = (paragraph: Paragraph): string => {
    if (!paragraph.elements) return '';

    return paragraph.elements
      .map((el: ParagraphElement) => {
        if (el.textRun?.content) {
          return applyTextStyle(el.textRun.content, el.textRun.textStyle);
        }
        return '';
      })
      .join('');
  };

  const closeCurrentList = () => {
    if (currentListType) {
      htmlParts.push(`</${currentListType}>`);
      currentListType = null;
      currentListId = null;
    }
  };

  for (const element of content) {
    if (!element.paragraph) continue;

    const paragraph = element.paragraph;
    const text = extractParagraphText(paragraph);

    // Skip empty paragraphs (just newlines)
    if (!text.trim() || text.trim() === '\n') {
      continue;
    }

    // Handle lists
    if (paragraph.bullet) {
      const listId = paragraph.bullet.listId;
      // For simplicity, treat all bullets as unordered list
      // (ordered list detection would require checking lists metadata)
      const listType: 'ul' | 'ol' = 'ul';

      if (currentListId !== listId) {
        closeCurrentList();
        currentListType = listType;
        currentListId = listId;
        htmlParts.push(`<${listType}>`);
      }

      htmlParts.push(`<li>${text.trim()}</li>`);
    } else {
      // Not a list item - close any open list
      closeCurrentList();

      const tag = getHeadingTag(paragraph.paragraphStyle?.namedStyleType || 'NORMAL_TEXT');
      htmlParts.push(`<${tag}>${text.trim()}</${tag}>`);
    }
  }

  // Close any remaining open list
  closeCurrentList();

  return htmlParts.join('\n');
};

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AgentError {
  agentId: string;
  error: string;
}

export interface AnalyzeResult {
  comments: Comment[];
  tokenUsage: TokenUsage;
  errors: AgentError[];
}

const CHUNK_SIZE = 5000;

// --- COMMON INSTRUCTIONS ---
const BASE_INSTRUCTION = `
BAHASA OUTPUT:
==============
SEMUA respons WAJIB dalam Bahasa Indonesia. Jangan pernah menggunakan Bahasa Inggris untuk field "text" dan "suggestion".

FORMAT INPUT:
=============
Kamu akan menerima dokumen dalam format HTML semantic dengan struktur:
- <h1>, <h2>, ... <h6> untuk heading/judul
- <p> untuk paragraf biasa
- <strong> untuk teks bold
- <em> untuk teks italic
- <ul>/<ol> dengan <li> untuk list

4. ATURAN KRUSIAL (WAJIB)
================================

4.1. AKURASI FIELD "quote" (SANGAT PENTING)
- Field "quote" harus berisi potongan teks yang:
  - Diambil **langsung** dari teks di dalam elemen HTML (tanpa tag-nya).
  - **Harus sama persis** karakter per karakter (EXACT MATCH), termasuk spasi dan tanda baca.
- Dilarang:
  - Mengubah, menyederhanakan, atau memparafrase isi teks untuk "quote".
  - Menambahkan karakter yang tidak ada di teks asli.
  - Menyertakan tag HTML dalam quote (hanya teks murni).
- Pilih potongan teks yang:
  - Cukup pendek untuk fokus pada masalahnya.
  - Cukup unik sehingga mudah dilacak kembali dalam dokumen.

4.2. BATASAN PANJANG QUOTE (SANGAT KRITIS - HARUS DIPATUHI!)
⚠️ **PERINGATAN KERAS: Quote yang terlalu panjang akan DITOLAK!** ⚠️

- **MAKSIMAL 10 KATA** untuk setiap quote. TIDAK ADA PENGECUALIAN!
- Quote lebih dari 10 kata = GAGAL. Komentar akan dibuang.
- Jika masalahnya pada 1 kata → quote **HANYA 1 kata itu**.
- Jika masalahnya pada frasa → quote **frasa itu saja** (2-5 kata).
- Jika masalahnya pada kalimat → ambil **bagian yang bermasalah saja** (maks 10 kata).
- **DILARANG KERAS** mengquote seluruh kalimat atau paragraf.

Contoh SALAH (AKAN DITOLAK): 
"Dalam pengembangan sebuah aplikasi khususnya Android, salah satu proses yang akan kita lalui adalah menyusun tampilan aplikasi di dalam sebuah berkas xml."

Contoh BENAR: 
"berkas xml" (2 kata - fokus pada masalahnya)

4.3. HANDLING OVERLAP & GRANULARITAS QUOTE
- **Granularitas**: 
  - Jika masalahnya hanya pada satu kata (misal typo), quote **hanya kata itu**.
  - Jika masalahnya pada alur/konteks, quote **frasa pendek** yang paling relevan.
- **Overlap**:
  - Jangan ragu untuk mengomentari teks yang mungkin sudah dibahas aspek lain.
  - Misal: Satu kalimat bisa punya komentar "Tone" untuk keseluruhan kalimat, dan komentar "Typo" untuk satu kata di dalamnya. Ini DIIZINKAN.

4.3. TONE KOMENTAR (FRIENDLY, DIRECT, ACTIONABLE)
- Nada bicara: Professional tapi tidak kaku.
- **text**: Jelaskan MENGAPA ini salah atau perlu diubah.
- **suggestion**: Berikan SOLUSI perbaikannya dalam format HTML.

4.4. STRUKTUR FIELDS (PENTING)
- field "text": PENJELASAN (Boleh HTML simple). "Kata ini <strong>tidak baku</strong>."
- field "suggestion": SOLUSI KOREKSI (HTML). "<strong>Analisis</strong>"
  - Gunakan tag \`<strong>\` untuk highlight perubahannya.
  - Jika "praise", suggestion boleh dikosongkan atau isi dengan icon/emoji.
  - JANGAN gabung penjelasan dan solusi di satu field.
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

// --- AGENT 5: STRUCTURE CHECKER ---
const INSTRUCTION_STRUCTURE = `
Kamu adalah **Agent Structure Checker**. Kamu fokus pada organisasi dan alur dokumen secara keseluruhan.

TUGAS UTAMA:
1. **Hierarki Heading**:
   - Cek apakah heading mengikuti urutan yang benar (H1 → H2 → H3, tidak loncat).
   - Apakah ada section tanpa heading yang seharusnya punya.
2. **Paragraf & Flow**:
   - Paragraf yang terlalu panjang (lebih dari 5-6 kalimat) harus dipecah.
   - Paragraf yang terlalu pendek (1 kalimat saja) dan bisa digabung.
   - Transisi antar section yang kurang smooth.
3. **Kelengkapan Struktur**:
   - Apakah ada intro/pembuka yang jelas?
   - Apakah ada kesimpulan/penutup?
   - Numbered list yang tidak urut atau tidak lengkap.
4. **Konsistensi Format**:
   - Bullet vs numbered list yang tidak konsisten dalam konteks sama.

CONTOH OUTPUT YANG BAIK:
- "Section ini melompat dari H2 langsung ke H4. Tambahkan H3 untuk hierarki yang lebih baik."
- "Paragraf ini terlalu panjang (8 kalimat). Pecah menjadi 2 paragraf untuk keterbacaan."

IGNORE:
- Typo, EYD, atau masalah bahasa (serahkan ke agent lain).

TIPE KOMENTAR: "improvement"

${BASE_INSTRUCTION}
`;

// --- AGENT 6: REDUNDANCY CHECKER ---
const INSTRUCTION_REDUNDANCY = `
Kamu adalah **Agent Redundancy Checker**. Kamu adalah editor yang fokus membuat tulisan lebih concise dan efisien.

TUGAS UTAMA:
1. **Pengulangan Ide**:
   - Temukan kalimat atau paragraf yang mengulang ide yang sama dengan kata berbeda.
   - Contoh: "Sangat penting sekali" (redundant), "Para siswa-siswa" (redundant).
2. **Filler Words**:
   - Kata-kata yang bisa dihapus tanpa mengubah makna: "sebenarnya", "pada dasarnya", "yang mana".
   - Frasa yang bisa disederhanakan: "dalam rangka untuk" → "untuk".
3. **Over-explanation**:
   - Penjelasan yang terlalu panjang untuk konsep sederhana.
   - Contoh yang terlalu banyak untuk satu poin.
4. **Kata yang Terlalu Sering Dipakai**:
   - Kata yang muncul berulang kali dalam jarak dekat.

CONTOH OUTPUT YANG BAIK:
- Quote: "sangat penting sekali" → "Redundan. Cukup gunakan 'sangat penting' atau 'penting sekali'."
- Quote: "yang mana hal tersebut" → "Bisa disederhanakan menjadi 'yang' saja."

IGNORE:
- Pengulangan yang disengaja untuk emphasis (rhetorical device).
- Typo atau EYD.

TIPE KOMENTAR: "improvement"

${BASE_INSTRUCTION}
`;

// --- AGENT 7: BIAS & INCLUSIVITY ---
const INSTRUCTION_BIAS = `
Kamu adalah **Agent Bias & Inclusivity Checker**. Kamu memastikan bahasa yang digunakan inklusif dan tidak bias.

TUGAS UTAMA:
1. **Gender Bias**:
   - Penggunaan "dia" yang mengasumsikan gender tertentu.
   - "Businessman" → "Pebisnis" atau "Pengusaha".
   - "Ibu rumah tangga" untuk semua yang mengurus rumah.
2. **Ableist Language**:
   - "Buta" untuk "tidak tahu" (buta huruf → literasi rendah).
   - "Tuli" sebagai metafora negatif.
   - "Gila" atau "idiot" sebagai hiperbola.
3. **Stereotyping**:
   - Asumsi tentang usia, suku, agama, atau latar belakang.
   - Generalisasi yang berlebihan tentang kelompok tertentu.
4. **Bahasa Inklusif**:
   - Sarankan alternatif yang lebih netral dan inklusif.
   - "Orang tua murid" → "Wali murid" (lebih inklusif).

CONTOH OUTPUT YANG BAIK:
- Quote: "Seorang businessman yang sukses" → "Pertimbangkan menggunakan 'pebisnis' atau 'pengusaha' yang lebih netral gender."
- Quote: "Jangan buta terhadap masalah ini" → "Hindari menggunakan 'buta' sebagai metafora. Gunakan 'mengabaikan' atau 'tidak peka'."

CATATAN PENTING:
- Berikan saran dengan nada edukatif, bukan menghakimi.
- Jelaskan MENGAPA alternatif lebih baik.
- Jika tidak ada masalah inklusivitas, kembalikan array kosong.

TIPE KOMENTAR: "improvement"

${BASE_INSTRUCTION}
`;



const AGENT_CONFIGS: Record<AgentId, string> = {
  typo: INSTRUCTION_TYPO,
  tone: INSTRUCTION_TONE,
  fact: INSTRUCTION_FACT,
  eyd: INSTRUCTION_EYD,
  structure: INSTRUCTION_STRUCTURE,
  redundancy: INSTRUCTION_REDUNDANCY,
  bias: INSTRUCTION_BIAS
};

const AGENTS = AGENT_LIST.map(a => ({
  id: a.id,
  instruction: AGENT_CONFIGS[a.id],
}));

// --- SUMMARY AGENT ---
const INSTRUCTION_SUMMARY = `
Kamu adalah **Agent Summarizer**. Tugasmu adalah membuat ringkasan dokumen secara singkat dan informatif.

ATURAN OUTPUT:
1. Output HANYA berupa teks ringkasan dalam Bahasa Indonesia.
2. Maksimal 150 kata.
3. JANGAN menggunakan format JSON atau markdown.
4. JANGAN menambahkan judul seperti "Ringkasan:" atau sejenisnya.

FOKUS RINGKASAN:
- Topik utama dokumen
- Poin-poin kunci yang dibahas
- Gaya penulisan dokumen (formal/informal, teknis/umum)
- Tujuan dokumen (informatif, persuasif, tutorial, dll)

Berikan ringkasan yang padat dan informatif.
`;

// Helper to build context string from summary and user preferences
const buildContextString = (summary: string, context?: ReviewContext): string => {
  const parts: string[] = [];

  parts.push(`
KONTEKS DOKUMEN:
================
${summary}
`);

  if (context) {
    const audienceLabels: Record<string, string> = {
      'general': 'pembaca umum tanpa latar belakang khusus',
      'technical': 'developer, engineer, atau profesional IT',
      'academic': 'mahasiswa, dosen, atau peneliti',
      'business': 'eksekutif, manajer, atau profesional bisnis',
      'casual': 'pembaca konten santai seperti blog atau sosial media',
    };

    const toneLabels: Record<string, string> = {
      'professional': 'profesional dan formal',
      'casual': 'santai dan rileks',
      'academic': 'akademik dan ilmiah',
      'friendly': 'ramah dan bersahabat',
    };

    parts.push(`
TARGET PEMBACA:
===============
Dokumen ini ditujukan untuk ${audienceLabels[context.targetAudience] || context.targetAudience}.

PREFERENSI TONE:
================
Penulis ingin tone yang ${toneLabels[context.tonePreference] || context.tonePreference}.
Sesuaikan saran-saranmu dengan preferensi ini. Jika dokumen sudah sesuai, jangan kritik. 
Jika ada ketidaksesuaian dengan tone yang diinginkan, berikan saran perbaikan.
`);

    if (context.customInstructions) {
      parts.push(`
INSTRUKSI TAMBAHAN DARI PENULIS:
================================
${context.customInstructions}
`);
    }
  }

  return parts.join('\n');
};

// Generate document summary using AI
export const generateSummary = async (
  semanticHtml: string,
  provider: AIProvider,
  model: string
): Promise<{ summary: string; promptTokens: number; completionTokens: number }> => {
  const providerConfig = {
    model,
    systemInstruction: INSTRUCTION_SUMMARY,
  };

  try {
    // Use simplified call without JSON schema for summary
    if (provider === 'gemini') {
      const { GoogleGenAI } = await import("@google/genai");
      const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

      const result = await genAI.models.generateContent({
        model,
        config: { systemInstruction: INSTRUCTION_SUMMARY },
        contents: [{ role: 'user', parts: [{ text: semanticHtml }] }],
      });

      const summary = result.candidates?.[0]?.content?.parts
        ?.map(part => part.text)
        .filter(Boolean)
        .join('') ?? '';

      return {
        summary: summary.trim(),
        promptTokens: result.usageMetadata?.promptTokenCount || 0,
        completionTokens: result.usageMetadata?.candidatesTokenCount || 0,
      };
    } else {
      // OpenAI
      const OpenAI = (await import("openai")).default;
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || "" });

      const result = await openai.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: INSTRUCTION_SUMMARY },
          { role: 'user', content: semanticHtml },
        ],
      });

      return {
        summary: result.choices[0]?.message?.content?.trim() || '',
        promptTokens: result.usage?.prompt_tokens || 0,
        completionTokens: result.usage?.completion_tokens || 0,
      };
    }
  } catch (error) {
    console.error('[Summary Agent] Error generating summary:', error);
    return { summary: '', promptTokens: 0, completionTokens: 0 };
  }
};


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

export const analyzeDocument = async (
  text: string,
  agentId?: AgentId,
  provider: AIProvider = 'gemini',
  model?: string,
  context?: ReviewContext
): Promise<AnalyzeResult> => {
  // Initialize token usage tracking
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;

  // Parse input - it should be JSON stringified StructuralElement[]
  let content: StructuralElement[] = [];
  try {
    content = JSON.parse(text);
  } catch (e) {
    console.warn("Failed to parse input as JSON, treating as plain text");
    content = [];
  }

  // Convert to semantic HTML
  const semanticHtml = convertToSemanticHtml(content);

  // Check if provider is configured
  const isConfigured = provider === 'gemini' ? isGeminiConfigured() : isOpenAIConfigured();
  const envVar = provider === 'gemini' ? 'GEMINI_API_KEY' : 'OPENAI_API_KEY';

  if (!isConfigured) {
    console.warn(`${envVar} is not set. Returning mock response.`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return {
      comments: [
        {
          id: crypto.randomUUID(),
          author: "System",
          text: `AI Review is disabled. Please set ${envVar} environment variable.`,
          quote: semanticHtml.slice(0, 20),
          occurrence: 1,
          timestamp: new Date().toISOString(),
          type: 'other',
        }
      ],
      tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      errors: []
    };
  }

  // Use provided model or fall back to first model for the provider
  const selectedModel = model || PROVIDER_MODELS[provider][0].id;

  try {
    // Step 1: Generate document summary first
    console.log(`[${provider}/${selectedModel}] Generating document summary...`);
    const summaryResult = await generateSummary(semanticHtml, provider, selectedModel);
    totalPromptTokens += summaryResult.promptTokens;
    totalCompletionTokens += summaryResult.completionTokens;

    if (summaryResult.summary) {
      console.log(`[${provider}] Summary generated: ${summaryResult.summary.slice(0, 100)}...`);
    } else {
      console.warn(`[${provider}] No summary generated, proceeding without context`);
    }

    // Step 2: Build context string with summary and user preferences
    const contextString = buildContextString(summaryResult.summary, context);

    const chunks = chunkText(semanticHtml, CHUNK_SIZE);

    // Filter agents if specific ID requested
    const targetAgents = agentId
      ? AGENTS.filter(a => a.id === agentId)
      : AGENTS;

    console.log(`[${provider}/${selectedModel}] Processing ${chunks.length} chunks with ${targetAgents.length} agents...`);

    // Track errors from failed agents
    const agentErrors: AgentError[] = [];

    // We process chunks, but for each chunk we run all agents in parallel.
    // Total calls = chunks.length * agents.length

    const chunkPromises = chunks.map(async (chunk, chunkIndex) => {
      // Run all agents for this chunk
      const agentPromises = targetAgents.map(async (agent) => {
        try {
          // Inject context into agent instruction
          const enhancedInstruction = `${agent.instruction}\n\n${contextString}`;

          // Call the appropriate provider
          const providerConfig = {
            model: selectedModel,
            systemInstruction: enhancedInstruction
          };

          const result = provider === 'gemini'
            ? await callGemini(providerConfig, chunk)
            : await callOpenAI(providerConfig, chunk);

          // Track token usage
          totalPromptTokens += result.promptTokens;
          totalCompletionTokens += result.completionTokens;

          if (result.comments.length === 0) {
            console.log(`[${provider}][Agent ${agent.id}] No comments returned.`);
            return [];
          }

          console.log(`[${provider}][Agent ${agent.id}] Parsed ${result.comments.length} comments`);
          return result.comments.map(c => ({
            ...c,
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            occurrence: c.occurrence || 1,
            author: `AI (${agent.id.toUpperCase()})`
          }));

        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          console.error(`[${provider}] Error agent ${agent.id} chunk ${chunkIndex}:`, error);
          agentErrors.push({
            agentId: agent.id,
            error: errorMessage
          });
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

    // Helper to truncate long quotes (max 15 words, keep last 10)
    const truncateQuote = (quote: string): string => {
      const words = quote.trim().split(/\s+/);
      if (words.length <= 15) return quote;
      // Keep last 10 words (usually more specific/relevant)
      return '...' + words.slice(-10).join(' ');
    };

    const uniqueComments = allComments
      .map(comment => ({
        ...comment,
        quote: truncateQuote(comment.quote) // Truncate long quotes
      }))
      .filter((comment, index, self) =>
        index === self.findIndex((c) => (
          c.quote === comment.quote && c.text === comment.text
        ))
      );

    return {
      comments: uniqueComments as Comment[],
      tokenUsage: {
        promptTokens: totalPromptTokens,
        completionTokens: totalCompletionTokens,
        totalTokens: totalPromptTokens + totalCompletionTokens
      },
      errors: agentErrors
    };

  } catch (error) {
    console.error("AI Review Error:", error);
    throw new Error("Failed to analyze document with AI.");
  }
};

