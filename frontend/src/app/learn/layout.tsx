import { LearnThemeDefault } from "./learn-theme-default";

export default function LearnLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><LearnThemeDefault />{children}</>;
}
