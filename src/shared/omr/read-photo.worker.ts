import { readPhoto, type PhotoReaderReply } from "./read-photo";
import type { FormSpec } from "./layout";

self.onmessage = ({ data }: MessageEvent<{ image: ImageData; spec: FormSpec }>) => {
  let reply: PhotoReaderReply;
  try {
    reply = { scan: readPhoto(data.image, data.spec) };
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : "Form okunamadı." };
  }
  self.postMessage(reply);
};
