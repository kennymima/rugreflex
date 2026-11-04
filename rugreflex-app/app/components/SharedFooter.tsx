import Link from "next/link";

export default function SharedFooter() {
  const telegramUrl = process.env.NEXT_PUBLIC_TELEGRAM_URL;
  const contactEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

  return (
    <footer className="border-t border-white/[0.07] bg-[#100308] text-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 sm:px-6">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-sm font-black text-[#64122b]">
              R
            </div>
            <div>
              <p className="text-sm font-black tracking-[0.08em]">RUGREFLEX</p>
              <p className="mt-1 text-[9px] uppercase tracking-[0.18em] text-white/25">
                Solana Token Risk Intelligence
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap gap-x-6 gap-y-3 text-[10px] text-white/45">
            <Link href="/announcements" className="transition hover:text-white">
              Announcements
            </Link>
            {telegramUrl ? (
              <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className="transition hover:text-white">
                Telegram
              </a>
            ) : (
              <span className="text-white/25">Telegram — Coming Soon</span>
            )}
            {contactEmail ? (
              <a href={`mailto:${contactEmail}`} className="transition hover:text-white">
                Contact Us
              </a>
            ) : (
              <span className="text-white/25">Contact Us — Coming Soon</span>
            )}
          </nav>
        </div>

        <div className="border-t border-white/[0.05] pt-5">
          <p className="text-[10px] leading-5 text-white/20">
            Built for informed decisions. Observed risk analysis — not financial advice.
            RugReflex does not guarantee token safety, performance or outcomes.
          </p>
        </div>
      </div>
    </footer>
  );
}
