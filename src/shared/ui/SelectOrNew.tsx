"use client";
import { useState } from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  /** Boş seçeneğin yazısı */
  empty: string;
  /** Listede olmayanı yazma seçeneği, ör. "Yeni ders yaz" */
  newLabel: string;
  /** Yazarken görünen ipucu */
  placeholder?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
};

const NEW = "__new__";

/**
 * Seçim kutusu; son seçeneği listede olmayan bir değeri yazdırır. Öneri listeli yazı alanının (datalist) yerine kullanılır:
 * o, alan doluyken yalnızca eşleşenleri gösterip diğer seçenekleri gizliyordu. Yazılan değer alandan çıkınca seçili
 * seçenek olarak durur. Hiç seçenek yoksa düz yazı alanıdır.
 */
export default function SelectOrNew({ value, onChange, options, empty, newLabel, placeholder, className = "input", ...rest }: Props) {
  const [typing, setTyping] = useState(false);
  const list = [...new Set(options)];

  if (!list.length || typing) {
    return (
      <input {...rest} className={className} autoFocus={typing} value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} onBlur={() => setTyping(false)} />
    );
  }
  return (
    <select {...rest} className={className} value={value}
      onChange={(e) => {
        if (e.target.value !== NEW) return onChange(e.target.value);
        // Listeden seçili değer silinir; önceden yazılmış değer düzeltilmek üzere kalır
        if (list.includes(value)) onChange("");
        setTyping(true);
      }}>
      <option value="">{empty}</option>
      {value && !list.includes(value) && <option value={value}>{value}</option>}
      {list.map((o) => <option key={o} value={o}>{o}</option>)}
      <option value={NEW}>+ {newLabel}</option>
    </select>
  );
}
