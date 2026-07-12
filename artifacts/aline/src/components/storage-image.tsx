import { useState, useEffect } from "react";
import { useGetStorageObject } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface StorageImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  objectPath: string;
  fallback?: React.ReactNode;
}

export function StorageImage({ objectPath, className, fallback, ...props }: StorageImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  
  const { data: blob, isLoading, isError } = useGetStorageObject(objectPath, {
    query: {
      enabled: !!objectPath,
      staleTime: 1000 * 60 * 60, // 1 hour
    }
  });

  useEffect(() => {
    if (blob) {
      const url = URL.createObjectURL(blob);
      setObjectUrl(url);
      return () => URL.revokeObjectURL(url);
    }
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
