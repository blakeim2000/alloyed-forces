import "./globals.css";
import "./morpheus.css";
import { AppShell } from "@/components/AppShell";

export const metadata = { title: "Morpheus · Synchronise with Reality", description: "Robot digital twins & failure diagnosis" };

const FONTS = "https://fonts.googleapis.com/css2?family=Unbounded:wght@300;500;600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={FONTS} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
