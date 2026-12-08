import { Composition, Folder, staticFile } from "remotion";
import { HowTo, howToDuration, type HowToProps } from "./howto/HowTo";
import { HOWTOS } from "./howto/specs";
import type { Shots } from "./shots";
import { Tanitim, tanitimDuration, type TanitimProps } from "./Tanitim";
import { FPS, HEIGHT, WIDTH } from "./theme";

/** Görüntüler ve hedef kutuları çekim betikleriyle üretilir (depoda tutulmaz). */
async function loadShots(file: string, script: string) {
  const res = await fetch(staticFile(file));
  if (!res.ok) throw new Error(`public/${file} yok. Önce: npm run ${script} (README).`);
  return (await res.json()) as Shots;
}

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Tanitim"
      component={Tanitim}
      width={WIDTH}
      height={HEIGHT}
      fps={FPS}
      durationInFrames={tanitimDuration()}
      defaultProps={{ shots: null } as TanitimProps}
      calculateMetadata={async ({ props }) => ({ props: { ...props, shots: await loadShots("shots/shots.json", "capture") } })}
    />
    <Folder name="NasilYapilir">
      {HOWTOS.map((spec) => (
        <Composition
          key={spec.id}
          id={spec.id}
          component={HowTo}
          width={WIDTH}
          height={HEIGHT}
          fps={FPS}
          durationInFrames={howToDuration(spec)}
          defaultProps={{ spec, shots: null } as HowToProps}
          calculateMetadata={async ({ props }) => ({ props: { ...props, shots: await loadShots("howto/howto.json", "capture:howto") } })}
        />
      ))}
    </Folder>
  </>
);
