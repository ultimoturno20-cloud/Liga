import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { isConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <div className="anim">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="hero-logo" src="/logo-full.jpg" alt="Logo de la liga Ultimo Turno" />
      {isConfigured ? (
        <Suspense>
          <LoginForm />
        </Suspense>
      ) : (
        <div className="login card">
          <h2>Falta configurar Supabase</h2>
          <p className="note">Cargá NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Ver README.</p>
        </div>
      )}
    </div>
  );
}
