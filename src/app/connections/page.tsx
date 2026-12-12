import { Suspense } from "react";
import { ConnectionsScreen } from "@/components/ConnectionsScreen";

export default function Page() {
  return (
    <Suspense fallback={<div className="page" />}>
      <ConnectionsScreen />
    </Suspense>
  );
}
