import { readKey, writeKey } from "@/lib/storage/localStore";
import { ApiError } from "../errors";
import { validateNotificationPrefs, validatePicture, validatePreferences, validatePrivacy, validateProfile } from "@/lib/validation";

/**
 * Mock account data: profile (M2-FE-1/2/5), settings (M2-FE-3/4/6), notifications
 * (M9-FE-3/6) and activity history (M2-FE-7). Everything is stored per user in
 * localStorage; the real API enforces ownership on the server (Phase 5).
 */
export const GRANTS_KEY = "tutorial-com:mock-roles"; // per-user overrides: roles, tutorId, name
const EMPTY_LIST = Object.freeze([]);
const EMPTY_OBJECT = Object.freeze({});
const NO_PROFILE = Object.freeze({ headline: "", bio: "", picture: null });

export const DEFAULT_SETTINGS = Object.freeze({
  preferences: Object.freeze({ language: "en", categories: Object.freeze([]) }),
  privacy: Object.freeze({ profileVisible: true, showLearning: false }),
  notifications: Object.freeze({ content: true, account: true, course: true, email: true }),
});

const profileKey = (userId) => `tutorial-com:profile:${userId}`;
const settingsKey = (userId) => `tutorial-com:settings:${userId}`;
const notificationsKey = (userId) => `tutorial-com:notifications:${userId}`;
const activityKey = (userId) => `tutorial-com:activity:${userId}`;
const languageKey = (userId) => `tutorial-com:pref-language:${userId}`;

export function createAccountApi({ findUser, categoryIds, enrolledCount }) {
  const merged = new Map(); // settings snapshot cache: stable reference per stored value
  const getSettings = (userId) => {
    const stored = readKey(settingsKey(userId), EMPTY_OBJECT);
    const language = readKey(languageKey(userId), DEFAULT_SETTINGS.preferences.language);
    const hit = merged.get(userId);
    if (hit && hit.stored === stored && hit.language === language) return hit.value;
    const value = {
      preferences: { ...DEFAULT_SETTINGS.preferences, ...stored.preferences, language },
      privacy: { ...DEFAULT_SETTINGS.privacy, ...stored.privacy },
      notifications: { ...DEFAULT_SETTINGS.notifications, ...stored.notifications },
    };
    merged.set(userId, { stored, language, value });
    return value;
  };

  const activity = {
    key: activityKey,
    list: (userId) => readKey(activityKey(userId), EMPTY_LIST),
    /** Records an event for the user's own history. Only events the app itself performs are recorded. */
    record(userId, text) {
      if (!userId) return;
      const entry = { id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, text, at: new Date().toISOString() };
      writeKey(activityKey(userId), [entry, ...readKey(activityKey(userId), EMPTY_LIST)].slice(0, 100));
    },
  };

  const profiles = {
    key: profileKey,
    get: (userId) => readKey(profileKey(userId), NO_PROFILE),
    /** Saves name, headline and bio. Invalid values are rejected and nothing changes (M2-FE-1/2). */
    async update(userId, input) {
      await new Promise((r) => setTimeout(r, 200));
      const errors = validateProfile(input);
      if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields.", errors);
      const current = profiles.get(userId);
      writeKey(profileKey(userId), { ...current, headline: input.headline.trim(), bio: input.bio.trim() });
      writeKey(GRANTS_KEY, { ...readKey(GRANTS_KEY, EMPTY_OBJECT), [userId]: { ...readKey(GRANTS_KEY, EMPTY_OBJECT)[userId], name: input.name.trim() } });
      activity.record(userId, "Updated profile");
    },
    /** Stores the picture (mock: a data URL in this browser; real file storage is TBD-04). */
    async setPicture(userId, file, dataUrl) {
      await new Promise((r) => setTimeout(r, 200));
      const errors = validatePicture(file);
      if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", errors.picture, errors);
      const previous = profiles.get(userId);
      try {
        writeKey(profileKey(userId), { ...previous, picture: dataUrl });
      } catch {
        writeKey(profileKey(userId), previous); // storage failure keeps the previous picture
        throw new ApiError("STORAGE_FAILED", "The picture could not be saved. Your previous picture is unchanged.");
      }
      activity.record(userId, "Changed profile picture");
    },
    async removePicture(userId) {
      await new Promise((r) => setTimeout(r, 100));
      writeKey(profileKey(userId), { ...profiles.get(userId), picture: null });
      activity.record(userId, "Removed profile picture");
    },
    /** What another user may see; the owner always sees everything. Respects the privacy settings (M2-FE-6). */
    getPublic(viewerId, userId) {
      const user = findUser(userId);
      if (!user) throw new ApiError("NOT_FOUND", "Profile not found.");
      const profile = profiles.get(userId);
      const privacy = getSettings(userId).privacy;
      if (viewerId !== userId && !privacy.profileVisible) throw new ApiError("FORBIDDEN", "This profile is private.");
      const learning = viewerId === userId || privacy.showLearning ? { enrolledCourses: enrolledCount(userId) } : null;
      return { id: userId, name: user.name, headline: profile.headline, bio: profile.bio, picture: profile.picture, learning };
    },
  };

  const settings = {
    key: settingsKey,
    get: getSettings,
    /** Saves one section. Unsupported values are rejected and the previous settings stay (M2-FE-3/4/6, M9-FE-6). */
    async save(userId, section, values) {
      await new Promise((r) => setTimeout(r, 200));
      const validators = {
        preferences: (v) => validatePreferences(v, categoryIds()),
        privacy: validatePrivacy,
        notifications: validateNotificationPrefs,
      };
      if (!validators[section]) throw new ApiError("VALIDATION_ERROR", "Unknown settings section.");
      const errors = validators[section](values);
      if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", Object.values(errors)[0], errors);
      const stored = readKey(settingsKey(userId), EMPTY_OBJECT);
      if (section === "preferences") {
        writeKey(languageKey(userId), values.language);
        writeKey(settingsKey(userId), { ...stored, preferences: { categories: values.categories } });
      } else {
        writeKey(settingsKey(userId), { ...stored, [section]: { ...values } });
      }
      activity.record(userId, { preferences: "Updated content preferences", privacy: "Updated privacy settings", notifications: "Updated notification preferences" }[section]);
    },
  };

  const notifications = {
    key: notificationsKey,
    list: (userId) => readKey(notificationsKey(userId), EMPTY_LIST),
    /** Adds a notification for exactly one user, unless they turned that category off (M9-FE-6). */
    push(userId, { category, title, body, href }) {
      if (!userId || getSettings(userId).notifications[category] === false) return;
      const item = { id: `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, category, title, body: body ?? "", href: href ?? null, createdAt: new Date().toISOString(), readAt: null };
      writeKey(notificationsKey(userId), [item, ...notifications.list(userId)].slice(0, 100));
    },
    markRead(userId, id) {
      const list = notifications.list(userId);
      if (!list.some((n) => n.id === id && !n.readAt)) return;
      writeKey(notificationsKey(userId), list.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
    },
    markAllRead(userId) {
      const list = notifications.list(userId);
      if (!list.some((n) => !n.readAt)) return;
      const now = new Date().toISOString();
      writeKey(notificationsKey(userId), list.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    },
  };

  return { profiles, settings, notifications, activity };
}
