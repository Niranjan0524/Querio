import { AuthForm } from "@/features/account/auth-form";
import { privatePageMetadata } from "@/lib/site-metadata";

export const metadata = { ...privatePageMetadata, title: "Create an account" };

export default function RegisterPage() { return <AuthForm mode="register" />; }
