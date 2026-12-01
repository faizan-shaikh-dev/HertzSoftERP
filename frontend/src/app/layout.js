import "./globals.css";

import { AuthProvider } from "@/context/AuthContext";
import { SidebarProvider } from "@/context/SidebarContext";
import ToastProvider from "@/components/ToastProvider";

export const metadata = {
  title: "Hertzsoft ERP — Operations & Management",
  description: "Centralized ERP and Operations System for Hertzsoft Technologies",
  icons: {
    icon: "/logo.svg",
    shortcut: "/logo.svg",
    apple: "/logo.svg",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link 
          href="https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,100;0,300;0,400;0,700;0,900;1,100;1,300;1,400;1,700;1,900&display=swap" 
          rel="stylesheet" 
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#F4F8FC] text-[#19324D]">
        <AuthProvider>
          <SidebarProvider>
            {children}
            <ToastProvider />
          </SidebarProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
