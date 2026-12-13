import { useEffect, useState } from "react";
import type { QuestionContent } from "@/modules/question-bank";
import { send } from "@/shared/ui/request";
import type { ItemContents } from "./bankExam";

const PICKER = "/api/org/exams/from-bank/picker";

export function useBankExamSearch(query: string, subject: string, grade: string) {
  const term = query.trim();
  const key = term ? new URLSearchParams({ q: term, subject, grade }).toString() : "";
  const [result, setResult] = useState<{ key: string; ids?: Set<string>; error?: string }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!key) return;
    let current = true;
    const timer = setTimeout(async () => {
      const response = await send<{ ids: string[] }>(`${PICKER}?${key}`, "GET");
      if (!current) return;
      setResult(response.ok ? { key, ids: new Set(response.data.ids) } : { key, error: response.error });
    }, 220);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [key, retry]);
  const active = result?.key === key ? result : undefined;
  return {
    term,
    ids: active?.ids,
    pending: !!key && !active,
    error: active?.error,
    reload: () => { setResult(undefined); setRetry((value) => value + 1); },
  };
}

export function useBankExamContents(ids: string[]) {
  const [contents, setContents] = useState<ItemContents>(() => new Map());
  const [failure, setFailure] = useState<{ key: string; error: string }>();
  const [retry, setRetry] = useState(0);
  const missing = JSON.stringify(ids.filter((id) => !contents.has(id)));
  useEffect(() => {
    const need = JSON.parse(missing) as string[];
    if (!need.length) return;
    let current = true;
    const batches = [];
    for (let offset = 0; offset < need.length; offset += 220) batches.push(need.slice(offset, offset + 220));
    void Promise.all(batches.map((ids) => send<{ items: { id: string; content: QuestionContent | null }[] }>(PICKER, "POST", { ids })))
      .then((responses) => {
        if (!current) return;
        const failed = responses.find((response) => !response.ok);
        if (failed && !failed.ok) return setFailure({ key: missing, error: failed.error });
        setContents((previous) => {
          const next: ItemContents = new Map();
          for (const id of ids) {
            if (previous.has(id)) next.set(id, previous.get(id) ?? null);
          }
          for (const id of need) next.set(id, null);
          for (const response of responses) {
            if (response.ok) for (const item of response.data.items) next.set(item.id, item.content);
          }
          return next;
        });
      });
    return () => { current = false; };
  }, [ids, missing, retry]);
  return {
    contents,
    error: failure?.key === missing ? failure.error : undefined,
    reload: () => { setFailure(undefined); setRetry((value) => value + 1); },
  };
}
