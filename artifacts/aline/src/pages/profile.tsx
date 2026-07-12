import { useState, useRef } from "react";
import { 
  useGetProfile, 
  useUpdateProfile, 
  useListReferencePhotos,
  useCreateReferencePhoto,
  useDeleteReferencePhoto,
  useRequestUploadUrl,
  useListProfiles,
  useCreateProfile,
  useUpdateProfileById,
  useDeleteProfileById,
  useActivateProfile,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetProfileQueryKey,
  getListReferencePhotosQueryKey,
  getListProfilesQueryKey,
  getListGenerationsQueryKey,
  getListSavedLooksQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StorageImage } from "@/components/storage-image";
import { Plus, X, UploadCloud, Loader2, Camera, Check, Pencil, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

function invalidateProfileScopedQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: getListProfilesQueryKey() });
  queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey() });
  queryClient.invalidateQueries({ queryKey: getListReferencePhotosQueryKey() });
  queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
  queryClient.invalidateQueries({ queryKey: getListSavedLooksQueryKey() });
}

function ProfilesManager() {
  const { data: profiles = [], isLoading } = useListProfiles();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createProfile = useCreateProfile();
  const updateProfileById = useUpdateProfileById();
  const deleteProfileById = useDeleteProfileById();
  const activateProfile = useActivateProfile();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const afterMutation = (message: string) => {
    invalidateProfileScopedQueries(queryClient);
    toast({ title: message });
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
          afterMutation("Profile created");
          setIsCreateOpen(false);
          setNewProfileName("");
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

  const startRename = (id: number, currentName: string) => {
    setRenamingId(id);
    setRenameValue(currentName);
  };

  const trimmedRenameValue = renameValue.trim();
  const isDuplicateRename = profiles.some(
    (p) => p.id !== renamingId && p.name.trim().toLowerCase() === trimmedRenameValue.toLowerCase(),
  );

  const handleRename = () => {
    if (renamingId === null || !trimmedRenameValue || isDuplicateRename) return;
    updateProfileById.mutate(
      { id: renamingId, data: { name: trimmedRenameValue } },
      {
        onSuccess: () => {
          afterMutation("Profile renamed");
          setRenamingId(null);
        },
        onError: (err: any) => {
          const serverMessage: string | undefined = err?.data?.error;
          toast({
            title: err?.status === 409 ? "Name already used" : "Error",
            description: serverMessage || "Could not rename profile.",
            variant: "destructive",
          });
        },
      },
    );
  };

  const handleActivate = (id: number) => {
    activateProfile.mutate(
      { id },
      {
        onSuccess: () => afterMutation("Switched profile"),
        onError: () => toast({ title: "Error", description: "Could not switch profiles.", variant: "destructive" }),
      },
    );
  };

  const handleDelete = () => {
    if (deletingId === null) return;
    deleteProfileById.mutate(
      { id: deletingId },
      {
        onSuccess: () => {
          afterMutation("Profile deleted");
          setDeletingId(null);
        },
        onError: () => toast({ title: "Error", description: "Could not delete profile.", variant: "destructive" }),
      },
    );
  };

  return (
    <Card className="rounded-none shadow-none border-border/60 bg-white/50 backdrop-blur-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="font-serif text-2xl font-normal">Profiles</CardTitle>
          <CardDescription className="font-light">Manage who this account tries garments on for.</CardDescription>
        </div>
        <Button size="sm" variant="outline" className="rounded-none border-border/80" onClick={() => setIsCreateOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> New
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading ? (
          <div className="h-10 bg-muted animate-pulse" />
        ) : (
          profiles.map((p) => (
            <div
              key={p.id}
              className={`flex items-center justify-between gap-3 px-4 py-3 border ${p.isActive ? "border-primary bg-primary/5" : "border-border/50 bg-white"}`}
            >
              {renamingId === p.id ? (
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <Input
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      className="rounded-none h-9 bg-white"
                      autoFocus
                      onKeyDown={(e) => e.key === "Enter" && handleRename()}
                    />
                    <Button
                      size="sm"
                      className="rounded-none h-9"
                      onClick={handleRename}
                      disabled={updateProfileById.isPending || !trimmedRenameValue || isDuplicateRename}
                    >
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" className="rounded-none h-9" onClick={() => setRenamingId(null)}>
                      Cancel
                    </Button>
                  </div>
                  {isDuplicateRename && (
                    <p className="text-xs text-destructive">You already have a profile named "{trimmedRenameValue}".</p>
                  )}
                </div>
              ) : (
                <>
                  <button
                    className="flex items-center gap-2 flex-1 text-left"
                    onClick={() => !p.isActive && handleActivate(p.id)}
                  >
                    {p.isActive ? <Check className="w-4 h-4 text-primary shrink-0" /> : <span className="w-4 shrink-0" />}
                    <span className="font-medium">{p.name}</span>
                    {p.isActive && <span className="text-[10px] uppercase tracking-wider text-primary">Active</span>}
                  </button>
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => startRename(p.id, p.name)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setDeletingId(p.id)}
                      disabled={profiles.length <= 1}
                      title={profiles.length <= 1 ? "You need at least one profile" : "Delete profile"}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </CardContent>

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

      <Dialog open={deletingId !== null} onOpenChange={(open) => !open && setDeletingId(null)}>
        <DialogContent className="rounded-none border-border/80 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Delete this profile?</DialogTitle>
            <p className="text-sm text-muted-foreground font-light pt-2">
              This permanently deletes its measurements, reference photos, and generation history. This cannot be undone.
            </p>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingId(null)} className="rounded-none">
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleteProfileById.isPending} className="rounded-none">
              {deleteProfileById.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export default function Profile() {
  const { data: profile, isLoading: isProfileLoading } = useGetProfile();
  const { data: photos = [], isLoading: isPhotosLoading } = useListReferencePhotos();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const updateProfile = useUpdateProfile();
  const requestUploadUrl = useRequestUploadUrl();
  const createPhoto = useCreateReferencePhoto();
  const deletePhoto = useDeleteReferencePhoto();

  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleProfileUpdate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const updates = {
      firstName: formData.get("firstName") as string || null,
      height: formData.get("height") as string || null,
      bust: formData.get("bust") as string || null,
      waist: formData.get("waist") as string || null,
      hips: formData.get("hips") as string || null,
      dressSize: formData.get("dressSize") as string || null,
      topSize: formData.get("topSize") as string || null,
      bottomSize: formData.get("bottomSize") as string || null,
    };

    updateProfile.mutate({ data: updates }, {
      onSuccess: (data) => {
        queryClient.setQueryData(getGetProfileQueryKey(), data);
        toast({ title: "Profile updated", description: "Your measurements have been saved." });
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to update profile.", variant: "destructive" });
      }
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      // 1. Get presigned URL
      const { uploadURL, objectPath } = await requestUploadUrl.mutateAsync({
        data: {
          name: file.name,
          size: file.size,
          contentType: file.type,
        }
      });

      // 2. Upload to GCS
      const uploadRes = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!uploadRes.ok) throw new Error("Failed to upload file");

      // 3. Create reference photo record
      // We will default label to "front", user can't edit in MVP or we can just provide a generic label
      await createPhoto.mutateAsync({
        data: {
          objectPath,
          label: "front"
        }
      });

      queryClient.invalidateQueries({ queryKey: getListReferencePhotosQueryKey() });
      toast({ title: "Photo uploaded", description: "Reference photo added successfully." });
    } catch (err: any) {
      console.error(err);
      const serverMessage: string | undefined = err?.data?.error;
      toast({
        title: "Upload failed",
        description: serverMessage || "There was a problem uploading your photo.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeletePhoto = (id: number) => {
    deletePhoto.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListReferencePhotosQueryKey() });
        toast({ title: "Photo deleted", description: "Reference photo removed." });
      }
    });
  };

  if (isProfileLoading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary/50" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 md:px-8 py-12 max-w-6xl animate-in fade-in duration-500">
      <div className="mb-12">
        <h1 className="text-4xl font-serif text-primary mb-3">Your Profile</h1>
        <p className="text-muted-foreground font-light max-w-2xl">
          Provide your measurements and reference photos to help Aline generate the most accurate try-on previews. All details are optional.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        
        {/* Measurements Form */}
        <div className="lg:col-span-5 space-y-8">
          <ProfilesManager />

          <Card className="rounded-none shadow-none border-border/60 bg-white/50 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="font-serif text-2xl font-normal">Measurements</CardTitle>
              <CardDescription className="font-light">Used to refine the garment's fit.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProfileUpdate} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="firstName" className="text-xs uppercase tracking-wider text-muted-foreground">First Name</Label>
                  <Input id="firstName" name="firstName" defaultValue={profile?.firstName || ""} className="rounded-none border-border/50 focus-visible:ring-primary/20 bg-white" placeholder="e.g. Jane" />
                </div>
                
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="height" className="text-xs uppercase tracking-wider text-muted-foreground">Height</Label>
                    <Input id="height" name="height" defaultValue={profile?.height || ""} className="rounded-none border-border/50 bg-white" placeholder="5'7&quot;" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dressSize" className="text-xs uppercase tracking-wider text-muted-foreground">Dress Size</Label>
                    <Input id="dressSize" name="dressSize" defaultValue={profile?.dressSize || ""} className="rounded-none border-border/50 bg-white" placeholder="US 4 / UK 8" />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="bust" className="text-xs uppercase tracking-wider text-muted-foreground">Bust</Label>
                    <Input id="bust" name="bust" defaultValue={profile?.bust || ""} className="rounded-none border-border/50 bg-white" placeholder="34&quot;" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="waist" className="text-xs uppercase tracking-wider text-muted-foreground">Waist</Label>
                    <Input id="waist" name="waist" defaultValue={profile?.waist || ""} className="rounded-none border-border/50 bg-white" placeholder="26&quot;" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="hips" className="text-xs uppercase tracking-wider text-muted-foreground">Hips</Label>
                    <Input id="hips" name="hips" defaultValue={profile?.hips || ""} className="rounded-none border-border/50 bg-white" placeholder="37&quot;" />
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="topSize" className="text-xs uppercase tracking-wider text-muted-foreground">Top Size</Label>
                    <Input id="topSize" name="topSize" defaultValue={profile?.topSize || ""} className="rounded-none border-border/50 bg-white" placeholder="S" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="bottomSize" className="text-xs uppercase tracking-wider text-muted-foreground">Bottom Size</Label>
                    <Input id="bottomSize" name="bottomSize" defaultValue={profile?.bottomSize || ""} className="rounded-none border-border/50 bg-white" placeholder="M" />
                  </div>
                </div>

                <Button type="submit" className="w-full rounded-none bg-primary hover:bg-primary/90 h-12" disabled={updateProfile.isPending}>
                  {updateProfile.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Details"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Reference Photos */}
        <div className="lg:col-span-7 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-2xl font-normal text-primary">Reference Photos</h2>
              <p className="text-sm text-muted-foreground font-light mt-1">Clear, well-lit photos in form-fitting clothes work best.</p>
            </div>
            <div>
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload} />
              <Button onClick={() => fileInputRef.current?.click()} disabled={isUploading} variant="outline" className="rounded-none border-border/80 h-10 px-6">
                {isUploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <UploadCloud className="w-4 h-4 mr-2" />}
                Upload Photo
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {isPhotosLoading ? (
              Array(3).fill(0).map((_, i) => (
                <div key={i} className="aspect-[3/4] bg-muted animate-pulse rounded-sm" />
              ))
            ) : photos.length === 0 ? (
              <div className="col-span-full aspect-[3/1] border border-dashed border-border/60 bg-white/30 flex flex-col items-center justify-center text-muted-foreground">
                <Camera className="w-8 h-8 mb-3 opacity-20" />
                <p className="font-light text-sm">No reference photos uploaded yet.</p>
              </div>
            ) : (
              photos.map((photo) => (
                <div key={photo.id} className="group relative aspect-[3/4] bg-muted overflow-hidden border border-border/50">
                  <StorageImage 
                    objectPath={photo.objectPath} 
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" 
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-start justify-end p-2">
                    <Button 
                      variant="destructive" 
                      size="icon" 
                      className="h-8 w-8 rounded-full opacity-90 hover:opacity-100 shadow-md"
                      onClick={() => handleDeletePhoto(photo.id)}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  <div className="absolute bottom-2 left-2 px-2 py-1 bg-black/60 backdrop-blur-md text-white text-[10px] uppercase tracking-wider rounded-sm">
                    {photo.label}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
