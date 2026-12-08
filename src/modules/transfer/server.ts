import "server-only";
/**
 * transfer — kurum taşıma (yalnızca platform yöneticisi). Kendi tablosu yoktur: her parçayı sahibi olan modülün
 * `for-transfer` fonksiyonu dışa aktarır ve tek veritabanı işleminde içe aktarır (catalog, curriculum, question-bank, enrollment,
 * schedule).
 */
export * from "./internal/transfer";
