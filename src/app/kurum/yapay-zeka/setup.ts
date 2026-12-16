import { mcpConnection } from "@/shared/mcp";

/** Bağlantının gideceği birim: izin ekranında seçilir, prompt ve adımlar onu adıyla anar. */
export type SetupUnit = { name: string; group: string; type: string };

const unitLine = (unit: SetupUnit) => `${unit.group} › ${unit.name} (${unit.type})`;

export function setupPrompt(endpoint: string, unit: SetupUnit) {
  const { id, name } = mcpConnection(unit.name);
  return [
    `Kullandığım yapay zekâ istemcisine "${name}" adlı MCP bağlantısını kur. Bu bağlantı yalnızca ${unitLine(unit)} biriminin soru havuzuyla çalışır.`,
    `Sunucu adresi: ${endpoint}`,
    "Bağlantı türü: Streamable HTTP. Kimlik doğrulama: OAuth 2.1 (otomatik istemci kaydı ve PKCE).",
    `Kullandığım istemciyi belirle. Ayarları düzenleyebiliyorsan mevcut bağlantıları koruyarak ${id} kimliğiyle ekle veya güncelle; başka birimlerin "Ders Takip" bağlantılarına dokunma. Yalnızca benim açabildiğim bir ayar ekranı varsa o ekrana nasıl ulaşacağımı ve hangi alanlara ne yazacağımı anlat.`,
    `Tarayıcıda Ders Takip izin ekranı açıldığında kurum yöneticisi hesabımla ${unit.name} birimini seçip onay vermemi iste. Sohbette benden parola veya erişim belirteci isteme.`,
    `Bağlandığında get_bank_context aracını çağır ve döndürdüğü birimin ${unit.name} olduğunu doğrula. Kurulum sırasında soru ekleme veya değiştirme. İstemciyi yeniden açmam gerekiyorsa belirt.`,
  ].join("\n\n");
}

export function clientGuides(endpoint: string, unit: SetupUnit) {
  const { id, name: label } = mcpConnection(unit.name);
  return [
    {
      name: "Claude",
      surface: "Web ve masaüstü",
      steps: [
        "Customize → Connectors → Add custom connector yolunu açın. Ekip hesabında yöneticiniz Organization settings → Connectors üzerinden ekleyebilir.",
        `MCP adresini yapıştırın. Adı ${label} olarak kontrol edin. Sign-in method altında OAuth → Automatic registration (DCR) seçin.`,
        `Bağlayıcıyı ekleyin, Connect ile açılan Ders Takip ekranında ${unit.name} birimini seçip izin verin.`,
      ],
      docs: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
    },
    {
      name: "Claude Code",
      surface: "Terminal",
      steps: [
        "Aşağıdaki komutu terminalde çalıştırın.",
        `Claude Code içinde /mcp komutunu açın, ${id} bağlantısını seçin ve tarayıcıda ${unit.name} birimine izin verin.`,
      ],
      code: `claude mcp add --transport http ${id} --scope user "${endpoint}"`,
      docs: "https://code.claude.com/docs/en/mcp",
    },
    {
      name: "Codex",
      surface: "Terminal ve IDE",
      steps: [
        `Aşağıdaki komutları terminalde çalıştırın ve tarayıcıda ${unit.name} birimine izin verin.`,
        "Ayarların yüklenmesi için yeni bir Codex oturumu açın. Oturumda /mcp ile bağlantıyı kontrol edin.",
      ],
      code: `codex mcp add ${id} --url "${endpoint}"\ncodex mcp login ${id}`,
      docs: "https://learn.chatgpt.com/docs/extend/mcp?surface=cli",
    },
    {
      name: "ChatGPT",
      surface: "Özel MCP eklentisi",
      steps: [
        "ChatGPT’de Plugins → + → Add custom MCP server yolunu açın. Bu seçenek çalışma alanınızın izinlerine bağlıdır.",
        `Adı ${label} olarak girin. Server URL alanına MCP adresini yapıştırın. Authentication altında OAuth seçin ve otomatik istemci kaydı (DCR) kullanın.`,
        `Eklentiyi oluşturup yükleyin, Ders Takip ekranında ${unit.name} birimini seçip izin verin. Ardından sohbette @ ile eklentiyi seçin.`,
      ],
      docs: "https://developers.openai.com/api/docs/guides/custom-mcp-server",
    },
    {
      name: "Google Antigravity",
      surface: "Masaüstü, IDE ve CLI",
      steps: [
        "IDE’de MCP Servers → Manage MCP Servers → View raw config yolunu açın. Masaüstünde Customizations → Installed → MCP Servers bölümünde ayar dosyasının yolunu kopyalayabilirsiniz.",
        "Aşağıdaki girdiyi mcp_config.json dosyanızın mcpServers bölümüne ekleyin. CLI’da /mcp panelinden de bağlantıyı yönetebilirsiniz.",
        `Bağlantıyı yenileyin ve Authenticate ile tarayıcıda ${unit.name} birimine izin verin.`,
      ],
      code: JSON.stringify({ mcpServers: { [id]: { serverUrl: endpoint } } }, null, 2),
      docs: "https://antigravity.google/docs/mcp/",
    },
    {
      name: "Gemini",
      surface: "Web ve Gemini CLI",
      steps: [
        `Gemini web’de Settings → Connected Apps → Add a custom app yolunu açıp MCP adresini yapıştırın. Next ile ilerleyip Ders Takip ekranında ${unit.name} birimini seçip izin verin.`,
        "Google’ın web’de özel uygulama özelliği ABD’deki uygun kişisel hesaplarla sınırlı. Bu seçenek hesabınızda yoksa Antigravity ile bir Gemini modeli kullanabilirsiniz.",
        `Gemini CLI kullanıyorsanız aşağıdaki girdiyi settings.json dosyanızın mcpServers bölümüne ekleyin. /mcp auth ${id} ile izin ekranını açın.`,
      ],
      code: JSON.stringify({ mcpServers: { [id]: { httpUrl: endpoint } } }, null, 2),
      docs: "https://support.google.com/gemini/answer/17209137",
      cliDocs: "https://geminicli.com/docs/tools/mcp-server/",
    },
  ];
}
