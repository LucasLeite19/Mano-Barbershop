import type { Metadata, Viewport } from "next";
import { Cinzel, Inter } from "next/font/google";
import { BARBERSHOP } from "@/config/barbershop";
import "./globals.css";

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-cinzel",
  display: "swap"
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap"
});

export const viewport: Viewport = {
  themeColor: "#0a0a0a"
};

export const metadata: Metadata = {
  title: `${BARBERSHOP.name} — ${BARBERSHOP.city} | ${BARBERSHOP.slogan}`,
  description: `${BARBERSHOP.name} em Esteio (RS) — Rua Caxias, 54, Centro. Avaliação 5.0 no Google (350 avaliações). Escolha seu horário de interesse e verifique disponibilidade direto no WhatsApp.`,
  icons: {
    icon: "/assets/logo.svg"
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: BARBERSHOP.name,
    title: `${BARBERSHOP.name} — ${BARBERSHOP.city} | ${BARBERSHOP.slogan}`,
    description:
      "Nota 5.0 no Google (350 avaliações). Rua Caxias, 54 — Centro, Esteio. Escolha seu horário de interesse ou tire suas dúvidas direto no WhatsApp.",
    url: BARBERSHOP.siteUrl,
    images: [`${BARBERSHOP.siteUrl}/assets/logo.png`]
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BarberShop",
    name: BARBERSHOP.name,
    url: BARBERSHOP.siteUrl,
    telephone: "+55-51-98535-3015",
    address: {
      "@type": "PostalAddress",
      streetAddress: "Rua Caxias, 54 - Centro",
      addressLocality: "Esteio",
      addressRegion: "RS",
      postalCode: "93260-050",
      addressCountry: "BR"
    },
    openingHours: "Mo-Sa 09:00-21:00",
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: String(BARBERSHOP.rating),
      reviewCount: String(BARBERSHOP.reviewCount)
    },
    sameAs: ["https://www.instagram.com/manobarber_oficial"]
  };

  return (
    <html lang="pt-BR" className={`${cinzel.variable} ${inter.variable}`}>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
