import { SquadProvider } from "@/components/squad-provider";
import { AppHeader } from "@/components/app-header";
import { ErrorToast } from "@/components/error-toast";

export default function SquadLayout({ children }: LayoutProps<"/">) {
  return (
    <SquadProvider>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6">{children}</main>
      <ErrorToast />
    </SquadProvider>
  );
}
