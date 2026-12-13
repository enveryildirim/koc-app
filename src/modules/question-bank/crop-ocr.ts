/** Türkçe OCR, aynı kökenden yüklenen bir tarayıcı worker'ında yalnızca kesilen görseli okur. */
export async function readCropImage(image: HTMLCanvasElement, signal: AbortSignal) {
  return withCropOcr(signal, (read) => read(image));
}

/** Bir sayfadaki kesimler aynı OCR worker'ını sırayla kullanabilir. */
export async function withCropOcr<T>(signal: AbortSignal, run: (read: (image: HTMLCanvasElement) => Promise<string>) => Promise<T>) {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  signal.throwIfAborted();
  const base = new URL("/ocr-assets/", window.location.origin);
  const asset = (name: string) => new URL(name, base).href;
  let fail: (error: Error) => void = () => {};
  const failure = new Promise<never>((_, reject) => { fail = reject; });
  const cancel = () => fail(new Error("Görsel okuma durduruldu."));
  let timeout: number | undefined;
  const resetTimeout = () => {
    window.clearTimeout(timeout);
    timeout = window.setTimeout(() => fail(new Error("Görsel okuma zaman aşımına uğradı.")), 45_000);
  };
  resetTimeout();
  signal.addEventListener("abort", cancel, { once: true });
  let finished = false;

  const worker = createWorker("tur", OEM.LSTM_ONLY, {
    workerPath: asset("worker.min.js"), corePath: asset("tesseract-core-lstm.wasm.js"), langPath: base.href,
    workerBlobURL: false, cachePath: "derstakip-tur-best-int-v1", errorHandler: (error) => fail(new Error(String(error))),
  });
  try {
    return await Promise.race([failure, worker.then(async (instance) => {
      if (finished) throw new Error("Görsel okuma durduruldu.");
      signal.throwIfAborted();
      await instance.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      return run(async (image) => {
        signal.throwIfAborted();
        resetTimeout();
        const { data } = await instance.recognize(image);
        return data.text.trim();
      });
    })]);
  } finally {
    finished = true;
    window.clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
    void worker.then((instance) => instance.terminate()).catch(() => {});
  }
}
