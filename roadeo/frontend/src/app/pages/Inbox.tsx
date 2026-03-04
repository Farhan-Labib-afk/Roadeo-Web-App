import { RoutePlaceholder } from "./RoutePlaceholder";

export function InboxPage() {
  return (
    <RoutePlaceholder
      section="Shared Utility"
      title="Inbox"
      routePath="/renter/messages, /rentee/messages, /rentee/messages/:threadId, and /rentee/inbox"
      summary="Shared messaging screen used across both user roles for threads, updates, and booking conversations."
      checkpoints={[
        "Show the thread list and active conversation layout.",
        "Support default inbox, direct thread, and role-specific entry points.",
        "Keep navigation stable when the active thread changes by route param.",
      ]}
      links={[
        { label: "Open rentee inbox", to: "/rentee/inbox" },
        { label: "Open rentee thread", to: "/rentee/messages/demo-thread" },
        { label: "Open renter messages", to: "/renter/messages" },
      ]}
    />
  );
}
