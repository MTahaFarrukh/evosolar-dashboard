"use client";

import { useActionState, useState } from "react";
import { loginAction, type LoginState } from "./actions";

const initialState: LoginState = { error: null };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, initialState);
  const [visible, setVisible] = useState(false);

  return (
    <form action={formAction} className="portal-form">
      <label htmlFor="email">Email address</label>
      <input id="email" name="email" type="email" required autoComplete="email"
        autoFocus placeholder="you@company.com" />
      <label htmlFor="password">Password</label>
      <div className="password-field">
        <input id="password" name="password" type={visible ? "text" : "password"}
          required autoComplete="current-password" placeholder="Enter your password" />
        <button type="button" aria-controls="password" onClick={() => setVisible(!visible)}>
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {state.error && <p role="alert">{state.error}</p>}
      <button type="submit" className="primary" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
