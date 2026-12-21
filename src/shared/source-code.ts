/**
 * Uygulamanın kaynak kodu. Soru bulucu (services/question-crop) AGPL-3.0 lisanslı PyMuPDF'i kullanır;
 * AGPL, uygulamayı ağ üzerinden kullananlara çalışan sürümün kaynağının sunulmasını ister.
 * Bağlantı sürüm etiketini (v<sürüm>, bkz. CLAUDE.md "Sürüm") gösterir.
 */
export const SOURCE_REPO = "https://github.com/enveryildirim/koc-app";

export const sourceUrl = (version: string) => `${SOURCE_REPO}/tree/v${version}`;
