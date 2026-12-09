"use client";

import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { PICTURE_MAX_BYTES, PICTURE_TYPES, validatePicture } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { Alert, Avatar, Card } from "@/components/ui/display";

const NO_PROFILE = { headline: "", bio: "", picture: null };

export function EditProfileForm() {
  const { user } = useSession();
  const profile = useStoredValue(api.profiles.key(user.id), NO_PROFILE);
  // Seeded once from the saved profile; later saves do not reset what the user is typing.
  const [values, setValues] = useState({ name: user.name, headline: profile.headline ?? "", bio: profile.bio ?? "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pictureBusy, setPictureBusy] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api.profiles.update(user.id, values);
      setErrors({});
      setMessage({ tone: "success", text: "Profile saved." });
    } catch (e) {
      setErrors(e.details ?? {});
      setMessage({ tone: "danger", text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const choosePicture = async (file) => {
    if (!file) return;
    setMessage(null);
    const problem = validatePicture(file);
    if (problem.picture) return setMessage({ tone: "danger", text: problem.picture });
    setPictureBusy(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("The image could not be read."));
        reader.readAsDataURL(file);
      });
      await api.profiles.setPicture(user.id, { name: file.name, type: file.type, size: file.size }, dataUrl);
      setMessage({ tone: "success", text: "Profile picture updated." });
    } catch (e) {
      setMessage({ tone: "danger", text: e.message });
    } finally {
      setPictureBusy(false);
    }
  };

  const set = (field) => (e) => setValues((v) => ({ ...v, [field]: e.target.value }));

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-headline-sm">Edit profile</h2>
      {message && (
        <Alert tone={message.tone} className="mt-4">
          {message.text}
        </Alert>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Avatar name={values.name || user.name} size="xl" src={profile.picture} />
        <div className="min-w-0 max-w-full">
          <label htmlFor="picture" className="block text-body-md font-medium text-ink">
            Profile picture
          </label>
          <input
            id="picture"
            type="file"
            accept={PICTURE_TYPES.join(",")}
            disabled={pictureBusy}
            onChange={(e) => {
              choosePicture(e.target.files?.[0]);
              e.target.value = "";
            }}
            className="mt-1 block w-full max-w-full text-body-md file:mr-3 file:rounded-control file:border-0 file:bg-primary file:px-3 file:py-1.5 file:font-medium file:text-white"
          />
          <p className="mt-1 text-caption-md text-muted">JPEG, PNG or WebP, up to {PICTURE_MAX_BYTES / 1048576} MB. Mock storage: kept in this browser only.</p>
          {profile.picture && (
            <Button variant="ghost" size="sm" className="mt-1" onClick={() => api.profiles.removePicture(user.id)}>
              Remove picture
            </Button>
          )}
        </div>
      </div>
      <form noValidate onSubmit={save} className="mt-6 flex flex-col gap-4">
        <TextField label="Full name" required autoComplete="name" value={values.name} onChange={set("name")} error={errors.name} />
        <TextField label="Headline" maxLength={100} hint="For example: Software Engineering student" value={values.headline} onChange={set("headline")} error={errors.headline} />
        <TextAreaField label="Bio" maxLength={500} value={values.bio} onChange={set("bio")} error={errors.bio} />
        <Button type="submit" loading={busy} className="self-start">
          Save changes
        </Button>
      </form>
    </Card>
  );
}
