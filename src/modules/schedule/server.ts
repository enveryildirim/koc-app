import "server-only";
export * from "./internal/validate";
export * from "./internal/teachers";
export * from "./internal/slots";
export * from "./internal/clashes";
export * from "./internal/courses";
export * from "./internal/attendance";
export * from "./internal/catalog-names";
export { prepareClassProgramme, writeClassProgramme } from "./internal/yearTemplate";
