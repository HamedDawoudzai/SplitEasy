import type { DefaultSession } from "next-auth";

// The JWT/session callbacks in lib/auth.ts copy the database user id onto the
// session. These declarations make that field visible to the type checker.
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
  }
}
