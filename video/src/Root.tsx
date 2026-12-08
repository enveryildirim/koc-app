import { Composition, staticFile } from "remotion";
import type { Shots } from "./shots";
import { Tanitim, tanitimDuration, type TanitimProps } from "./Tanitim";
import { FPS, HEIGHT, WIDTH } from "./theme";

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Tanitim"
    component={Tanitim}
    width={WIDTH}
    height={HEIGHT}
    fps={FPS}
    durationInFrames={tanitimDuration()}
    defaultProps={{ shots: null } as TanitimProps}
    calculateMetadata={async ({ props }) => {
      // Görüntüler ve hedef kutuları capture/capture.mjs ile üretilir (depoda tutulmaz)
      const res = await fetch(staticFile("shots/shots.json"));
      if (!res.ok) throw new Error("public/shots/shots.json yok. Önce: npm run capture (README).");
      return { props: { ...props, shots: (await res.json()) as Shots } };
    }}
  />
);
