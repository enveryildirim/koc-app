import Link from "next/link";
import { lookupInvite } from "@/modules/identity/server";
import InviteForm from "@/modules/identity/ui/InviteForm";

export const dynamic = "force-dynamic";

/** Davet bağlantısı (etüt mesulü hesabı) ya da platform yöneticisinin şifre bağlantısı: şifre belirlenir, oturum açılır. Tek kullanımlık, 7 gün geçerli. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await lookupInvite(token);
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="card p-8">
        {invite ? (
          <>
            <h1 className="text-2xl font-bold">{invite.reset ? "Yeni şifre belirleyin" : "Hoş geldiniz"}</h1>
            <p className="mt-2 text-sm text-lead">
              {invite.name}, {invite.institution && <><b className="text-graphite">{invite.institution}</b> kurum paneline </>}
              <b className="text-graphite">{invite.email}</b> ile gireceksiniz. {invite.reset ? "Yeni şifrenizi belirleyin; eski şifreniz geçersiz olur." : "Şifrenizi belirleyin; sonraki girişlerde e-posta ve bu şifreyi kullanın."}
            </p>
            <InviteForm token={token} email={invite.email} reset={invite.reset} />
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">Bağlantı geçersiz</h1>
            <p className="mt-2 text-sm text-lead">
              Bu bağlantı kullanılmış, yenilenmiş ya da süresi dolmuş. Bağlantıyı veren yöneticiden yenisini isteyin.
              Şifrenizi daha önce belirlediyseniz giriş yapabilirsiniz.
            </p>
            <Link href="/giris" className="btn-primary mt-6 w-full">Giriş yap</Link>
          </>
        )}
      </div>
    </div>
  );
}
