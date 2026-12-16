export const MCP_NAME = "Ders Takip";
export const MCP_ID = "ders-takip";
export const MCP_SETTINGS_PATH = "/kurum/yapay-zeka";
export const MCP_CONSENT_PATH = "/mcp/yetki";

const TR: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };

/**
 * İstemcideki bağlantının adı ve kimliği. Bir bağlantı tek birime bağlıdır; aynı kişi birden fazla birimi bağlarsa
 * istemcide ayrı görünsün ve biri ötekinin üzerine yazılmasın diye ikisi de birim adını taşır:
 * "Örnek Kurum Dahili" → { id: "ders-takip-ornek-kurum-dahili", name: "Ders Takip · Örnek Kurum Dahili" }.
 */
export function mcpConnection(unitName: string) {
  const slug = unitName
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (c) => TR[c])
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  const name = unitName.trim();
  return { id: slug ? `${MCP_ID}-${slug}` : MCP_ID, name: name ? `${MCP_NAME} · ${name}` : MCP_NAME };
}
