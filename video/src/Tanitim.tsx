import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Fragment } from "react";
import { ScreenScene } from "./components/ScreenScene";
import { TitleCard } from "./components/TitleCard";
import { SCREEN_SCENES } from "./scenes";
import type { Shots } from "./shots";
import { FADE, FPS } from "./theme";

export type TanitimProps = { shots: Shots | null };

const INTRO = 4.5;
const OUTRO = 6;

/** Toplam süre (kare): sahneler, eksi geçişlerin örtüşmesi. */
export function tanitimDuration() {
  const seconds = INTRO + SCREEN_SCENES.reduce((s, x) => s + x.seconds, 0) + OUTRO;
  return Math.round(seconds * FPS) - (SCREEN_SCENES.length + 1) * FADE;
}

/** Genel tanıtım videosu (~85 sn): açılış, on bir ekran sahnesi, kapanış. Ses yok; anlatım ekran yazısıyla. */
export const Tanitim: React.FC<TanitimProps> = ({ shots }) => {
  if (!shots) throw new Error("Ekran görüntüleri yüklenmedi (public/shots/shots.json). Önce npm run capture.");
  const transition = <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: FADE })} />;
  return (
    <TransitionSeries>
      <TransitionSeries.Sequence name="Açılış" durationInFrames={Math.round(INTRO * FPS)}>
        <TitleCard title="DersTakip" lines={["Kurumunuzun takibi tek ekranda", "Özet, takibat, soru hazırlama, optik okutma ve rapor"]} />
      </TransitionSeries.Sequence>
      {SCREEN_SCENES.map((spec) => (
        <Fragment key={spec.id}>
          {transition}
          <TransitionSeries.Sequence name={spec.who} durationInFrames={Math.round(spec.seconds * FPS)}>
            <ScreenScene spec={spec} shots={shots} />
          </TransitionSeries.Sequence>
        </Fragment>
      ))}
      {transition}
      <TransitionSeries.Sequence name="Kapanış" durationInFrames={Math.round(OUTRO * FPS)}>
        <TitleCard
          title="DersTakip"
          lines={["Veli uygulama indirmez, öğretmen şifre ezberlemez.", "Ayrı optik programı gerekmez."]}
          note="Videodaki kurum, öğretmen ve öğrenci adları örnek veridir."
        />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
};
