import { Toaster as SonnerToaster, type ToasterProps } from "sonner";

export function Toaster(props: ToasterProps) {
  return (
    <SonnerToaster
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            "bg-surface text-ink-primary border border-border rounded-card shadow-overlay font-sans text-sm",
          description: "text-ink-secondary text-xs",
          actionButton: "bg-brand text-white rounded-control",
          cancelButton: "bg-surface-subtle text-ink-secondary rounded-control",
        },
      }}
      {...props}
    />
  );
}
