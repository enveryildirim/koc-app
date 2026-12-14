import { MARKERS, MARKER_SIZE, ORIENT_MARK, ORIENT_SIZE, PAGE_H, PAGE_W } from "@/shared/omr/layout";
import { qrMatrix } from "@/shared/omr/qr";
import { scanColumns, scanRowY, SCAN_HEADER_H, SCAN_QR, SCAN_ROW_H, SCAN_TABLE_W, SCAN_TABLE_X, SCAN_TABLE_Y, type AssessmentScanPage } from "../scan-layout";

type Props = {
  title: string;
  institution: string;
  context: string;
  pages: AssessmentScanPage[];
  criteria: { name: string; max: number }[];
};

function FitText({ value, max, x, y }: { value: string; max: number; x: number; y: number }) {
  const parts = Array.from(value);
  return <text x={x} y={y}>{parts.length > max ? `${parts.slice(0, max - 1).join("")}…` : value}</text>;
}

export default function AssessmentScanPrint({ title, institution, context, pages, criteria }: Props) {
  const { number, name, absent, scores } = scanColumns(criteria);
  return pages.map((page, index) => {
    const qr = qrMatrix(page.code);
    const qrPath = qr.data.map((on, i) => on ? `M${i % qr.size + 4},${Math.floor(i / qr.size) + 4}h1v1h-1z` : "").join("");
    const header = [number, name, absent, ...scores];
    const bottom = scanRowY(page.students.length);
    return (
      <section key={page.code} className="paper mx-auto mb-5 w-full max-w-[210mm] bg-white ring-1 ring-rule print:mb-0 print:w-[210mm] print:break-inside-avoid print:break-after-page print:last:break-after-auto print:ring-0">
        <svg viewBox={`0 0 ${PAGE_W} ${PAGE_H}`} className="block h-auto w-full font-sans text-black" role="img" aria-label={`Okutulabilir puan cetveli ${index + 1} / ${pages.length}`}>
          <rect width={PAGE_W} height={PAGE_H} fill="white" />
          <g fill="#000">
            {MARKERS.map(([x, y]) => <rect key={`${x}:${y}`} x={x - MARKER_SIZE / 2} y={y - MARKER_SIZE / 2} width={MARKER_SIZE} height={MARKER_SIZE} />)}
            <rect x={ORIENT_MARK[0] - ORIENT_SIZE / 2} y={ORIENT_MARK[1] - ORIENT_SIZE / 2} width={ORIENT_SIZE} height={ORIENT_SIZE} />
            <g fontSize="3.5"><FitText value={institution} max={50} x={20} y={21} /></g>
            <g fontSize="5.2" fontWeight="bold"><FitText value={title} max={44} x={20} y={29} /></g>
            <g fontSize="3.4"><FitText value={context} max={62} x={20} y={36} /></g>
            <text x="20" y="44" fontSize="3.1">Her kutuya bir rakam yazın. Gelmeyen öğrenci için G kutusunu doldurun.</text>
            <text x="190" y="283" textAnchor="end" fontSize="3.4">{index + 1} / {pages.length}</text>
            <svg x={SCAN_QR.x} y={SCAN_QR.y} width={SCAN_QR.size} height={SCAN_QR.size} viewBox={`0 0 ${qr.size + 8} ${qr.size + 8}`} shapeRendering="crispEdges">
              <rect width="100%" height="100%" fill="white" />
              <path d={qrPath} />
            </svg>
          </g>
          <g fill="none" stroke="#555" strokeWidth="0.25">
            <rect x={SCAN_TABLE_X} y={SCAN_TABLE_Y} width={SCAN_TABLE_W} height={bottom - SCAN_TABLE_Y} />
            {header.slice(1).map((col) => <path key={col.x} d={`M${col.x},${SCAN_TABLE_Y}V${bottom}`} />)}
            {page.students.map((student, row) => <path key={student.id} d={`M${SCAN_TABLE_X},${scanRowY(row)}h${SCAN_TABLE_W}`} />)}
            {scores.flatMap((col) => Array.from({ length: col.digits - 1 }, (_, i) => {
              const x = col.x + (i + 1) * col.width / col.digits;
              return <path key={`${col.x}:${i}`} d={`M${x},${scanRowY(0)}V${bottom}`} stroke="#aaa" strokeDasharray="0.7 0.9" />;
            }))}
          </g>
          <g fill="#000" fontSize="3.15" fontWeight="bold">
            {header.map((col) => <FitText key={col.x} value={col.title} max={Math.max(3, Math.floor(col.width / 1.7))} x={col.x + 1.4} y={SCAN_TABLE_Y + 6} />)}
            {scores.map((col) => <text key={col.x} x={col.x + 1.4} y={SCAN_TABLE_Y + SCAN_HEADER_H - 3} fontWeight="normal">/{col.max}</text>)}
          </g>
          {page.students.map((student, row) => {
            const y = scanRowY(row);
            return <g key={student.id} fontSize="3.3" fill="#000">
              <text x={number.x + 1.4} y={y + 5.8} textLength={student.no.length > 5 ? number.width - 2.8 : undefined} lengthAdjust="spacingAndGlyphs">{student.no}</text>
              <FitText value={student.name} max={23} x={name.x + 1.4} y={y + 5.8} />
              <rect x={absent.x + (absent.width - 4.4) / 2} y={y + (SCAN_ROW_H - 4.4) / 2} width="4.4" height="4.4" fill="none" stroke="#555" strokeWidth="0.3" />
            </g>;
          })}
        </svg>
      </section>
    );
  });
}
