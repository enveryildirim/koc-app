/**
 * Aktarım CLI'ları için next/headers ve next/navigation yerine geçer (bkz. Dockerfile).
 * Standalone çıktısındaki next paketinde bu giriş dosyaları yoktur. Oturum kodu modül yüklenirken
 * bu adları içe aktarır ama aktarım yolu onları çağırmaz; çağrılırsa açık bir hata verilir.
 */
function unavailable(name: string): never {
  throw new Error(`${name} aktarım betiğinde kullanılamaz (Next.js isteği yok).`);
}

export const cookies = () => unavailable("cookies()");
export const headers = () => unavailable("headers()");
export const redirect = (path: string) => unavailable(`redirect(${path})`);
