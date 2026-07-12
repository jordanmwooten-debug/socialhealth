import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListProfiles,
  useActivateProfile,
  useCreateProfile,
  getListProfilesQueryKey,
  getGetProfileQueryKey,
  getListReferencePhotosQueryKey,
  getListGenerationsQueryKey,
  getListSavedLooksQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, ChevronDown, Loader2, Plus, UserCircle2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

/**
 * Every request the API serves is scoped to the account's single "active"
 * profile server-side. Switching here just flips which profile is active,
 * then invalidates every profile-scoped query so the whole app (photos,
 * try-on, looks, history) reflects the newly active profile immediately.
 */
export function ProfileSwitcher() {
  const { data: profiles = [], isLoading } = useListProfiles();
  const activateProfile = useActivateProfile();
  const createProfile = useCreateProfile();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");

  const activeProfile = profiles.find((p) => p.isActive);

  function invalidateProfileScopedQueries() {
    queryClient.invalidateQueries({ queryKey: getListProfilesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListReferencePhotosQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListSavedLooksQueryKey() });
  }

  const handleSwitch = (id: number) => {
    if (id === activeProfile?.id) return;
    activateProfile.mutate(
      { id },
      {
        onSuccess: () => {
          invalidateProfileScopedQueries();
          toast({ title: "Switched profile" });
        },
        onError: () => {
          toast({ title: "Error", description: "Could not switch profiles.", variant: "destructive" });
        },
      },
    );
  };

  const trimmedNewName = newProfileName.trim();
  const isDuplicateName = profiles.some(
    (p) => p.name.trim().toLowerCase() === trimmedNewName.toLowerCase(),
  );

  const handleCreate = () => {
    if (!trimmedNewName || isDuplicateName) return;

    createProfile.mutate(
      { data: { name: trimmedNewName } },
      {
        onSuccess: () => {
          invalidateProfileScopedQueries();
          setIsCreateOpen(false);
          setNewProfileName("");
          toast({ title: "Profile created" });
        },
        onError: (err: any) => {
          const serverMessage: string | undefined = err?.data?.error;
          toast({
            title: err?.status === 409 ? "Name already used" : "Error",
            description: serverMessage || "Could not create profile.",
            variant: "destructive",
          });
        },
      },
    );
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="rounded-none border-border/80 h-9 gap-2 max-w-[160px]">
            <UserCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{isLoading ? "..." : activeProfile?.name ?? "Profile"}</span>
            <ChevronDown className="w-3 h-3 shrink-0 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 rounded-none">
          <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">
            Your Profiles
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {profiles.map((profile) => (
            <DropdownMenuItem
              key={profile.id}
              className="flex items-center justify-between gap-2 cursor-pointer"
              onSelect={() => handleSwitch(profile.id)}
            >
              <span className="truncate">{profile.name}</span>
              {profile.isActive && <Check className="w-4 h-4 text-primary shrink-0" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="cursor-pointer" onSelect={() => setIsCreateOpen(true)}>
            <Plus className="w-4 h-4 mr-2" /> New profile
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="rounded-none border-border/80 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">New Profile</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5">
            <Input
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              placeholder="e.g. Mom, Work, Everyday"
              className="rounded-none bg-white"
              autoFocus
            />
            {isDuplicateName && (
              <p className="text-xs text-destructive">You already have a profile named "{trimmedNewName}".</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)} className="rounded-none">
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={createProfile.isPending || !trimmedNewName || isDuplicateName}
              className="rounded-none bg-primary hover:bg-primary/90"
            >
              {createProfile.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
