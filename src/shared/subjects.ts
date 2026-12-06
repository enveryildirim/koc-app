/** Ders eş adları (istemci + sunucu güvenli). Karşılaştırma catalog > subjectKey / sameSubject ile yapılır. */

/** Aynı dersin başka adları (küçük harf → ders). Ders kataloğu da bu eşleri tek ders sayar (catalog > subjectKey). */
export const ALIASES: Record<string, string> = {
  "temel matematik": "matematik",
  "t.c. inkılap tarihi": "inkılap tarihi",
  "tc inkılap tarihi": "inkılap tarihi",
  "t.c. inkılap tarihi ve atatürkçülük": "inkılap tarihi",
  "inkılap tarihi ve atatürkçülük": "inkılap tarihi",
  "din kültürü ve ahlak bilgisi": "din kültürü",
  "ingilizce": "ingilizce",
  "yabancı dil": "ingilizce",
};
