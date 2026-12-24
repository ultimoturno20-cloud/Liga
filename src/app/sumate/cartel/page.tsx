import type { Metadata } from "next";
import { Poster } from "./Poster";

export const metadata: Metadata = { title: "Cartel con QR", robots: { index: false } };

export default function CartelPage() {
  return <Poster />;
}
