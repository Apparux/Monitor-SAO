import { QueryClient } from "@tanstack/react-query";
import { getSnapshotAdmin, onNodeEviction } from "@/services/wsStore";
import { ApiRequestError } from "@/services/api";

function shouldRetry(failureCount: number, error: unknown) {
  if (
    error instanceof ApiRequestError &&
    error.status >= 400 &&
    error.status < 500 &&
    ![408, 425, 429].includes(error.status)
  ) {
    return false;
  }
  return failureCount < 1;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: shouldRetry,
    },
  },
});

onNodeEviction((removed, audienceChanged) => {
  if (audienceChanged && getSnapshotAdmin() === undefined) {
    queryClient.removeQueries({ queryKey: ["records"] });
    void queryClient.resetQueries({ queryKey: ["me"] });
    void queryClient.resetQueries({ queryKey: ["public"] });
    return;
  }
  for (const uuid of removed) {
    queryClient.removeQueries({ queryKey: ["records", "load", uuid] });
    queryClient.removeQueries({ queryKey: ["records", "ping", uuid] });
  }
  if (audienceChanged) {
    void queryClient.invalidateQueries({ queryKey: ["me"] });
    void queryClient.invalidateQueries({ queryKey: ["public"] });
  }
});
