import type { Metadata } from "next";
import { ThemeSwitch, Wordmark } from "@/components/layout/portal-controls";
import { LoginForm } from "./login-form";
import "../dashboard/overview.css";
import "./login.css";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="portal sign-in">
      <div className="login-photo" aria-hidden="true" />
      <div className="login-side">
        <header>
          <span className="wordmark"><Wordmark /></span>
          <ThemeSwitch />
        </header>
        <section>
          <h1>Welcome back</h1>
          <p>Sign in to monitor your solar plants.</p>
          <LoginForm />
        </section>
      </div>
    </main>
  );
}
