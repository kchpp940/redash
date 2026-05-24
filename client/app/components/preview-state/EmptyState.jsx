import React from "react";
import BigMessage from "@/components/BigMessage";
import { LIST_STATE_ICONS } from "@/components/preview-state/icons";

export default function EmptyState(props) {
  return (
    <div className="text-center">
      <BigMessage icon={LIST_STATE_ICONS.notFound} message="Sorry, we couldn't find anything." {...props} />
    </div>
  );
}
