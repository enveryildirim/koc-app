"use client";
import { useState } from "react";
import { send } from "@/shared/ui/request";
import { EVALUATION_LIMITS } from "../../term-report";

type StudentRow = {
  id: string;
  name: string;
  studentNo: string;
  scores: { title: string; type: string; percent: number | null; absent: boolean }[];
  comment: string;
};

type SaveState = "saving" | "saved" | "error";

/** Öğretmenin `/ogretmen/kanaat` ekranında kendi dersinin öğrencileri için dönem görüşü yazması. */
export default function TeacherCommentPanel({
  termId,
  sourceKey,
  courseName,
  students: initial,
}: {
  termId: string;
  sourceKey: string;
  courseName: string;
  students: StudentRow[];
}) {
  const [students, setStudents] = useState(initial);
  const [state, setState] = useState<Record<string, SaveState>>({});
  const [error, setError] = useState("");

  async function save(studentId: string, body: string) {
    const trimmed = body.trim();
    setStudents((list) => list.map((s) => (s.id === studentId ? { ...s, comment: trimmed } : s)));
    setState((st) => ({ ...st, [studentId]: "saving" }));
    setError("");
    const r = await send("/api/org/term-reports/comments", "PUT", {
      termId,
      studentId,
      sourceKey,
      body: trimmed,
    });
    setState((st) => ({ ...st, [studentId]: r.ok ? "saved" : "error" }));
    if (!r.ok) setError(r.error);
  }

  const filled = students.filter((s) => s.comment.trim().length > 0).length;

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>}
      <div className="text-xs text-lead">
        <b className="text-graphite">{filled} / {students.length}</b> öğrenci için görüş yazıldı · {courseName}
      </div>
      {students.map((s) => {
        const st = state[s.id];
        return (
          <div key={s.id} className="card p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-graphite">{s.name}</div>
                <div className="text-xs text-lead">
                  No {s.studentNo}
                  {st === "saving" && " · kaydediliyor…"}
                  {st === "saved" && <span className="text-emerald-700"> · kaydedildi ✓</span>}
                  {st === "error" && <span className="text-red-700"> · kaydedilemedi</span>}
                </div>
              </div>
              {s.scores.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {s.scores.map((sc, i) => (
                    <span key={i} className="rounded bg-paper px-2 py-0.5 text-[11px] text-lead ring-1 ring-rule">
                      {sc.title}: <b className="text-graphite">{sc.absent ? "Girmedi" : sc.percent ?? "—"}</b>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <textarea
              aria-label={`${s.name} görüşü`}
              className="input mt-2 text-sm"
              rows={3}
              maxLength={EVALUATION_LIMITS.maxComment}
              defaultValue={s.comment}
              placeholder="Öğrenci hakkında dönem görüşünüz… (alandan çıkınca kaydedilir)"
              onBlur={(e) => {
                if (e.target.value.trim() !== s.comment.trim()) void save(s.id, e.target.value);
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
