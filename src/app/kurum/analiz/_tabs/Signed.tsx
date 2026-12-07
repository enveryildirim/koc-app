import { fmtNet } from "@/modules/exams";

export default function Signed({ v }: { v: number }) {
  return <span className={v > 0 ? "font-semibold text-emerald-700" : v < 0 ? "font-semibold text-red-600" : "text-lead"}>{v > 0 ? "+" : ""}{fmtNet(v)}</span>;
}
