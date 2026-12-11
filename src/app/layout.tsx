import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "ULTRON | Personal AI", description: "Your personal voice AI assistant" };
export default function RootLayout({children}:{children:React.ReactNode}) {
 return <html lang="en"><body>{children}</body></html>;
}
