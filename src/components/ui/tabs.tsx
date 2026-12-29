import * as T from "@radix-ui/react-tabs";
export const Tabs = T.Root;
export const TabsContent = T.Content;
export const TabsList = (p: T.TabsListProps) => <T.List className="mb-4 inline-flex gap-1 rounded-lg bg-neutral-200 p-1" {...p} />;
export const TabsTrigger = (p: T.TabsTriggerProps) =>
  <T.Trigger className="rounded-md px-4 py-1.5 text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm disabled:opacity-40" {...p} />;
