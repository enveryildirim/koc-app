"use client";
import { useState } from "react";
import HomeworkForm from "./HomeworkForm";
import type { HomeworkKind } from "../labels";

export default function NewHomework(props: {
  classrooms: { id: string; name: string }[]; subjects: string[]; subjectsByClass?: Record<string, string[]>; defaultOpen?: boolean; kinds?: HomeworkKind[];
}) {
  const [open, setOpen] = useState(props.defaultOpen ?? false);
  return (
    <div id="yeni-odev" className="card mb-4 scroll-mt-16 px-4 py-2.5">
      <div className="flex items-center justify-between">
        <h2 className="card-title">Yeni ödev</h2>
        <button className="btn-secondary" onClick={() => setOpen(!open)}>{open ? "Kapat" : "+ Ödev ver"}</button>
      </div>
      {open && (
        <div className="mt-4">
          <HomeworkForm {...props} />
          <p className="mt-2 text-xs text-lead">
            {props.kinds?.includes("PERFORMANCE_TASK")
              ? "Ödev ya da okulun verdiği performans görevi, seçilen sınıftaki tüm öğrencilere “Bekliyor” durumuyla atanır."
              : "Ödev, seçilen sınıftaki tüm öğrencilere “Bekliyor” durumuyla atanır."}
          </p>
        </div>
      )}
    </div>
  );
}
