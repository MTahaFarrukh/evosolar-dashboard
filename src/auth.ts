import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-ip";

class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
});

const DUMMY_PASSWORD_HASH =
  "$2b$12$zTUq9EfgJEODB3gPN9zhjObdPhVqhiWUu7MBThZ2vWy1P1QTCyBhy";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;
        const rateKey = `${getClientIp(request.headers)}:${email}`;

        if (checkLoginRateLimit(rateKey).blocked) {
          throw new RateLimitedError();
        }

        const user = await prisma.user.findUnique({ where: { email } });
        const passwordMatches = await bcrypt.compare(
          password,
          user?.passwordHash ?? DUMMY_PASSWORD_HASH,
        );

        if (
          !user ||
          !passwordMatches ||
          (user.role === "CLIENT" && !user.clientId)
        ) {
          recordLoginFailure(rateKey);
          return null;
        }

        clearLoginFailures(rateKey);

        return {
          id: user.id,
          email: user.email,
          name: user.email,
          role: user.role,
          clientId: user.clientId,
        };
      },
    }),
  ],
});
