import { redirect } from "next/navigation";
import { MCP_SETTINGS_PATH } from "@/shared/mcp";

export default function Page() {
  redirect(MCP_SETTINGS_PATH);
}
