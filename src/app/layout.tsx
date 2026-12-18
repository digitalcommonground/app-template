import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Digital Common Ground App",
  description: "Template app: passkeys, governed AI chat, knowledge base, tools and agent MCP.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/">Digital Common Ground App</Link>
          <nav aria-label="Main">
            <Link href="/login">Sign in</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>Free and open template. No ads, no trackers.</footer>
      </body>
    </html>
  );
}
