/** Yapay zekâ agent'ının notu: soruyu yazarken emin olmadığı noktalar. */
export default function AgentNote({ note, className = "" }: { note: string; className?: string }) {
  return (
    <p dir="auto" className={`whitespace-pre-line bg-amber-50 text-xs text-amber-900 ${className}`}>
      <b className="font-semibold">Agent notu: </b>
      {note}
    </p>
  );
}
