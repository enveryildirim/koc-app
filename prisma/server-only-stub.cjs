// Seed, modüllerin sunucu fonksiyonlarını Next.js dışında çağırır: "server-only" paketi burada boş modül sayılır.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS önyükleme dosyası
const Module = require("module");
const load = Module._load;
Module._load = function (request, ...rest) {
  return request === "server-only" ? {} : load.call(this, request, ...rest);
};
