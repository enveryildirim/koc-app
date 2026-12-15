import "server-only";
import { cache } from "react";
import { institutionProfile } from "@/modules/identity/server";
import { profileFor } from "./deneyim";

/** Etkin birimin deneyimi (istek başına bir kez). Sayfalar ve kurum paneli düzeni kullanır. */
export const experienceFor = cache(async (ownerId: string) => {
  const { type, group, capabilities } = await institutionProfile(ownerId);
  return { ...profileFor(type, capabilities), group };
});
