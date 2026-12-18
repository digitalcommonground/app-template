import type { Metadata } from "next";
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
          <a href="/">Digital Common Ground App</a>
          <nav aria-label="Main">
            <a href="/login">Sign in</a>
          </nav>
        </header>
        <main>{children}</main>
        <footer>Free and open template. No ads, no trackers.</footer>
      </body>
    </html>
  );
}
