import type { Metadata } from "next";
import "./studioloop.css";
import "./shell.css";

export const metadata: Metadata = {
  title: "StudioLoop",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
