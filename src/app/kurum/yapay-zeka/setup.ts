import { MCP_ID, MCP_NAME } from "@/shared/mcp";

export function setupPrompt(endpoint: string) {
  return [
    `Kullandığım yapay zekâ istemcisine ${MCP_NAME} adlı MCP bağlantısını kur.`,
    `Sunucu adresi: ${endpoint}`,
    "Bağlantı türü: Streamable HTTP. Kimlik doğrulama: OAuth 2.1 (otomatik istemci kaydı ve PKCE).",
    `Kullandığım istemciyi belirle. Ayarları düzenleyebiliyorsan mevcut bağlantıları koruyarak ${MCP_ID} kimliğiyle ekle veya güncelle. Yalnızca benim açabildiğim bir ayar ekranı varsa o ekrana nasıl ulaşacağımı ve hangi alanlara ne yazacağımı anlat.`,
    "Tarayıcıda Ders Takip izin ekranı açıldığında kurum yöneticisi hesabımla onay vermemi iste. Sohbette benden parola, API anahtarı veya erişim belirteci isteme.",
    "Bağlandığında MCP araçları listesinde get_bank_context aracını gördüğünü doğrula. Kurulum sırasında soru ekleme veya değiştirme. İstemciyi yeniden açmam gerekiyorsa belirt.",
  ].join("\n\n");
}

export function clientGuides(endpoint: string) {
  return [
    {
      name: "Claude",
      surface: "Web ve masaüstü",
      steps: [
        "Customize → Connectors → Add custom connector yolunu açın. Ekip hesabında yöneticiniz Organization settings → Connectors üzerinden ekleyebilir.",
        `MCP adresini yapıştırın. Adı ${MCP_NAME} olarak kontrol edin. Sign-in method altında OAuth → Automatic registration (DCR) seçin.`,
        "Bağlayıcıyı ekleyin, Connect ile açılan Ders Takip ekranında izin verin.",
      ],
      docs: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
    },
    {
      name: "Claude Code",
      surface: "Terminal",
      steps: [
        "Aşağıdaki komutu terminalde çalıştırın.",
        `Claude Code içinde /mcp komutunu açın, ${MCP_ID} bağlantısını seçin ve tarayıcıda izin verin.`,
      ],
      code: `claude mcp add --transport http ${MCP_ID} --scope user "${endpoint}"`,
      docs: "https://code.claude.com/docs/en/mcp",
    },
    {
      name: "Codex",
      surface: "Terminal ve IDE",
      steps: [
        "Aşağıdaki komutları terminalde çalıştırın ve tarayıcıda izin verin.",
        "Ayarların yüklenmesi için yeni bir Codex oturumu açın. Oturumda /mcp ile bağlantıyı kontrol edin.",
      ],
      code: `codex mcp add ${MCP_ID} --url "${endpoint}"\ncodex mcp login ${MCP_ID}`,
      docs: "https://learn.chatgpt.com/docs/extend/mcp?surface=cli",
    },
    {
      name: "ChatGPT",
      surface: "Özel MCP eklentisi",
      steps: [
        "ChatGPT’de Plugins → + → Add custom MCP server yolunu açın. Bu seçenek çalışma alanınızın izinlerine bağlıdır.",
        `Adı ${MCP_NAME} olarak girin. Server URL alanına MCP adresini yapıştırın. Authentication altında OAuth seçin ve otomatik istemci kaydı (DCR) kullanın.`,
        "Eklentiyi oluşturup yükleyin, Ders Takip ekranında izin verin. Ardından sohbette @ ile eklentiyi seçin.",
      ],
      docs: "https://developers.openai.com/api/docs/guides/custom-mcp-server",
    },
    {
      name: "Google Antigravity",
      surface: "Masaüstü, IDE ve CLI",
      steps: [
        "IDE’de MCP Servers → Manage MCP Servers → View raw config yolunu açın. Masaüstünde Customizations → Installed → MCP Servers bölümünde ayar dosyasının yolunu kopyalayabilirsiniz.",
        "Aşağıdaki girdiyi mcp_config.json dosyanızın mcpServers bölümüne ekleyin. CLI’da /mcp panelinden de bağlantıyı yönetebilirsiniz.",
        "Bağlantıyı yenileyin ve Authenticate ile tarayıcıda izin verin.",
      ],
      code: JSON.stringify({ mcpServers: { [MCP_ID]: { serverUrl: endpoint } } }, null, 2),
      docs: "https://antigravity.google/docs/mcp/",
    },
    {
      name: "Gemini",
      surface: "Web ve Gemini CLI",
      steps: [
        "Gemini web’de Settings → Connected Apps → Add a custom app yolunu açıp MCP adresini yapıştırın. Next ile ilerleyip Ders Takip ekranında izin verin.",
        "Google’ın web’de özel uygulama özelliği ABD’deki uygun kişisel hesaplarla sınırlı. Bu seçenek hesabınızda yoksa Antigravity ile bir Gemini modeli kullanabilirsiniz.",
        `Gemini CLI kullanıyorsanız aşağıdaki girdiyi settings.json dosyanızın mcpServers bölümüne ekleyin. /mcp auth ${MCP_ID} ile izin ekranını açın.`,
      ],
      code: JSON.stringify({ mcpServers: { [MCP_ID]: { httpUrl: endpoint } } }, null, 2),
      docs: "https://support.google.com/gemini/answer/17209137",
      cliDocs: "https://geminicli.com/docs/tools/mcp-server/",
    },
  ];
}
