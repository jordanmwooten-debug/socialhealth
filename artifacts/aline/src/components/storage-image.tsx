import { useState, useEffect } from "react";
import { useGetStorageObject, getGetStorageObjectQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface StorageImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  objectPath: string;
  fallback?: React.ReactNode;
  onBlobLoaded?: (blob: Blob) => void;
}

export function StorageImage({ objectPath, className, fallback, onBlobLoaded, ...props }: StorageImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  // Stored objectPath values look like "/objects/uploads/<uuid>" (the full
  // entity path returned by the upload flow), but the GET /storage/objects/*
  // route already prepends "/objects/" itself and expects only the part
  // after that (e.g. "uploads/<uuid>") as the path param. Strip it here.
  const relativeObjectPath = objectPath.replace(/^\/?objects\//, "");

  const { data: blob, isLoading, isError } = useGetStorageObject(relativeObjectPath, {
    query: {
      queryKey: getGetStorageObjectQueryKey(relativeObjectPath),
      enabled: !!objectPath,
      staleTime: 1000 * 60 * 60, // 1 hour
    }
  });

  useEffect(() => {
    if (blob) {
      const url = URL.createObjectURL(blob);
      setObjectUrl(url);
      onBlobLoaded?.(blob);
      return () => URL.revokeObjectURL(url);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  if (isLoading) {
    return <Skeleton className={cn("w-full h-full", className)} />;
  }

  if (isError || !objectUrl) {
    if (fallback) return <>{fallback}</>;
    return (
      <div className={cn("w-full h-full bg-muted flex items-center justify-center text-muted-foreground text-xs", className)}>
        Unavailable
      </div>
    );
  }

  return <img src={objectUrl} className={className} {...props} />;
}
