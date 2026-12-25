import "server-only";

export const ACCEPTED = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
} as const;

export const MAX_BYTES = 8 * 1024 * 1024;

/** Plain text of an uploaded CV. Throws a user-readable error for files we can't read. */
export async function cvText(bytes: Uint8Array, mime: string, name: string): Promise<string> {
  const kind = ACCEPTED[mime as keyof typeof ACCEPTED] ?? (/\.pdf$/i.test(name) ? "pdf" : /\.docx$/i.test(name) ? "docx" : /\.txt$/i.test(name) ? "txt" : undefined);
  let text = "";
  if (kind === "pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const doc = await getDocumentProxy(bytes);
    text = (await extractText(doc, { mergePages: true })).text;
  } else if (kind === "docx") {
    const mammoth = await import("mammoth");
    text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
  } else if (kind === "txt") {
    text = new TextDecoder().decode(bytes);
  } else {
    throw new Error("Підтримуються PDF, DOCX або TXT.");
  }
  text = text.replace(/\u0000/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 200) throw new Error("Не вдалося прочитати текст резюме. Якщо це скан, завантаж версію з текстом (PDF з Word або Google Docs).");
  return text;
}
