import { AuthForm } from "@/features/account/auth-form";
import { privatePageMetadata } from "@/lib/site-metadata";

export const metadata = { ...privatePageMetadata, title: "Sign in" };

export default function LoginPage() { return <AuthForm mode="login" />; }
