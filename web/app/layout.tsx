import "./theme.css";
import "./access.css";
import "./app.css";

export const metadata = {
  title: "Make My Marriage",
  icons: { icon: "/assets/mark.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
