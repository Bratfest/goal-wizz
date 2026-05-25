export const metadata = {
  title: "GoalWizz API",
  description: "Astrology-based sports event prediction platform",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
